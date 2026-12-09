import assert from "node:assert/strict";
import test from "node:test";
import { createTextPdf } from "./pdf-fixtures.mjs";
import { handleIngestDocument } from "../src/lib/knowledge/document-handler.ts";
import { INGEST_BATCH_SIZE } from "../src/lib/knowledge/repository.ts";
import { createChunkEmbedder } from "../src/lib/embeddings/embed-chunks.ts";

// About 400 passages: forces three batches of INGEST_BATCH_SIZE.
const pdf = createTextPdf(Array.from({ length: 210 }, (_, p) =>
  Array.from({ length: 45 }, (_, l) => `Page ${p + 1} line ${l + 1} of the batching book.`).join("\n")));
const id = "11111111-1111-4111-8111-111111111111--book.pdf";
const owner = "22222222-2222-4222-8222-222222222222";
const model = async texts => {
  const data = new Float32Array(texts.length * 384);
  texts.forEach((_, i) => { data[i * 384] = 1; });
  return { dims: [texts.length, 384], data };
};
model.countTokens = () => 32;
const embedder = createChunkEmbedder(async () => model);

function fixture({ staged: initial = [] } = {}) {
  let staged = [...initial], done = null, finishCalls = 0, batches = [];
  const embed = async chunks => { batches.push(chunks.map(c => c.chunkIndex)); return embedder.embedChunks(chunks); };
  const repository = {
    async get() { return done; },
    async persist() { assert.fail("large PDFs use staging"); },
    async stagedCount(source) { return staged.length && staged[0].total === source.chunking.chunks.length ? staged.length : 0; },
    async stage(source, result) {
      const total = source.chunking.chunks.length;
      if (staged.length && staged[0].total !== total) staged = [];
      for (const c of result.chunks) if (!staged.some(s => s.index === c.chunkIndex)) staged.push({ index: c.chunkIndex, total });
      return staged.length;
    },
    async finish(source, reingest) {
      finishCalls++;
      const total = source.chunking.chunks.length;
      assert.equal(staged.length, total, "finish only when every passage is staged");
      assert.deepEqual(staged.map(s => s.index).sort((a, b) => a - b), [...Array(total).keys()]);
      assert.equal(reingest, false);
      staged = [];
      done = { id: "doc", originalFilename: "book.pdf", chunkCount: total, embeddingDimension: 384, status: "ready" };
      return done;
    },
    async clearStaging() {},
  };
  const context = { userId: owner, repository, storage: { from: () => ({
    download: async path => { assert.equal(path, `${owner}/${id}`); return { data: new Blob([pdf]), error: null }; },
  }) } };
  const call = () => handleIngestDocument(new Request("http://localhost/api/documents/ingest", {
    method: "POST", headers: { "Content-Type": "application/json", Origin: "http://localhost" }, body: JSON.stringify({ id }) }), context, embed);
  return { call, batches, staged: () => staged, finishes: () => finishCalls };
}

test("Large PDFs are processed in batches until done, then finished once", async () => {
  const f = fixture();
  const steps = [];
  for (;;) {
    const res = await f.call();
    assert.equal(res.status, 200);
    const body = await res.json();
    steps.push(body);
    if (body.done) break;
    assert.ok(steps.length < 20, "terminates");
  }
  const total = steps[0].total;
  assert.ok(total > 2 * INGEST_BATCH_SIZE, `fixture has ${total} passages`);
  assert.deepEqual(steps.slice(0, -1).map(s => s.processed), steps.slice(0, -1).map((_, i) => Math.min((i + 1) * INGEST_BATCH_SIZE, total)));
  assert.ok(f.batches.every(b => b.length <= INGEST_BATCH_SIZE));
  assert.deepEqual(f.batches.flat(), [...Array(total).keys()], "every passage embedded exactly once, in order");
  const last = steps.at(-1);
  assert.equal(last.processed, total);
  assert.equal(last.document.chunkCount, total);
  assert.equal(f.finishes(), 1);
});

test("An interrupted run resumes from the passages already saved", async () => {
  const probe = fixture();
  const total = (await (await probe.call()).json()).total;
  const f = fixture({ staged: Array.from({ length: INGEST_BATCH_SIZE * 2 }, (_, index) => ({ index, total })) });
  const body = await (await f.call()).json();
  assert.equal(f.batches[0][0], INGEST_BATCH_SIZE * 2, "starts after the saved passages");
  assert.equal(body.processed, Math.min(INGEST_BATCH_SIZE * 3, total));
});

test("Staged passages from a different version of the file are not reused", async () => {
  const f = fixture({ staged: Array.from({ length: 50 }, (_, index) => ({ index, total: 9999 })) });
  await f.call();
  assert.equal(f.batches[0][0], 0, "restarts from the first passage");
});
