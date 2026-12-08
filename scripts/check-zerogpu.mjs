import assert from "node:assert/strict";
import test from "node:test";
import { randomUUID } from "node:crypto";
import { signTurnToken, verifyTurnToken, getTurnSigningSecret, TURN_TOKEN_TTL_MS } from "../src/lib/conversations/turn-token.ts";
import { handleConversationTurn, handleTurnCompletion, DAILY_CAP_MESSAGE, SERVER_ANSWERS_PER_DAY } from "../src/lib/conversations/handler.ts";
import { answerFromDocuments } from "../src/lib/rag/answer.ts";
import { answerGenerally, GENERAL_SYSTEM_PROMPT } from "../src/lib/ai/general.ts";
import { zerogpuProvider } from "../src/lib/ai/providers/zerogpu.ts";
import { getLlmProvider } from "../src/lib/ai/provider.ts";
import { getAiStatus } from "../src/lib/ai/status.ts";
import { buildRagSources } from "../src/lib/rag/sources.ts";
import { buildEvidenceAnswer } from "../src/lib/rag/evidence.ts";
import { generateOnSpace, spaceOrigin } from "../src/lib/http/space-client.ts";

const SECRET = "test-secret-0123456789-abcdefghijklmnop";
const id = "00000000-0000-4000-8000-000000000001";
const doc = "00000000-0000-4000-8000-000000000002";
const now = new Date().toISOString();
const chunk = { documentId: doc, chunkId: randomUUID(), chunkIndex: 0, originalFilename: "react.pdf", pageNumbers: [2],
  similarity: 0.8, content: "Cedar-47 is the React learning project.", characterCount: 39, startOffset: 0, endOffset: 39, processedAt: now };
const sources = buildRagSources([chunk]);
const docRag = { status: "generated", chatMode: "documents", model: "Qwen/Qwen3-4B-Instruct-2507",
  retrievedChunkCount: 1, contextChunkCount: 1, contextBytes: 120 };
const KEYS = ["LLM_MODE", "LOCAL_RUNTIME", "TURN_SIGNING_SECRET", "HF_TOKEN", "NEXT_PUBLIC_GENERATION_SPACE"];
async function withEnv(values, run) {
  const old = Object.fromEntries(KEYS.map(key => [key, process.env[key]]));
  try {
    for (const key of KEYS) if (values[key] === undefined) delete process.env[key]; else process.env[key] = values[key];
    return await run();
  } finally {
    for (const key of KEYS) if (old[key] === undefined) delete process.env[key]; else process.env[key] = old[key];
  }
}
const ENV = { LLM_MODE: "local", LOCAL_RUNTIME: "zerogpu", TURN_SIGNING_SECRET: SECRET };

// Small offline turn store with the same pending/complete/fail protocol as the database.
function fixture(serverAnswers = 0) {
  const rows = new Map(); let completions = 0;
  const parent = { id, title: "Chat", documentId: null, createdAt: now, updatedAt: now };
  const context = { repository: { search: async () => assert.fail("No direct search") }, conversations: {
    async begin(cid, rid, content, scope) {
      const pair = { user: { id: randomUUID(), conversationId: cid, requestId: rid, turnIndex: rows.size, role: "user",
        content, documentId: scope, status: "pending", sources: [], createdAt: now, startedAt: now }, attempt: randomUUID() };
      rows.set(rid, pair);
      return { conversation: parent, userMessage: pair.user, assistantMessage: null, attemptId: pair.attempt };
    },
    async complete(cid, rid, attempt, reply) {
      const pair = rows.get(rid); assert.equal(pair.attempt, attempt);
      pair.assistant = { ...pair.user, id: randomUUID(), role: "assistant", status: "completed", content: reply.message.content,
        mode: reply.mode, sources: structuredClone(reply.sources), rag: structuredClone(reply.rag) };
      pair.user.status = "completed"; completions++;
      return { conversation: parent, userMessage: pair.user, assistantMessage: pair.assistant };
    },
    async serverAnswersSince(since) { assert.ok(Date.now() - Date.parse(since) >= 86_399_000, "rolling 24 h window"); return serverAnswers; },
    async fail(cid, rid, attempt) { const pair = rows.get(rid); if (pair?.attempt === attempt && pair.user.status === "pending") pair.user.status = "failed"; },
  } };
  return { context, rows, completions: () => completions };
}
const post = (path, body) => new Request(`http://localhost/api/conversations/${id}/messages${path}`, {
  method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify(body) });
async function prepare(f, chatMode = "documents", reply) {
  const rid = randomUUID();
  const response = await handleConversationTurn(post("", { message: "What is Cedar-47?", requestId: rid, chatMode }), f.context, id,
    async () => Response.json(reply ?? { mode: "local", message: { role: "assistant", content: "" }, sources, rag: docRag,
      deferred: { system: "Answer from passages.", user: "{\"question\":\"What is Cedar-47?\"}" } }));
  return { rid, response, body: await response.json() };
}

test("Turn tokens bind the server's decision and reject tampering, other conversations and expiry", () => {
  const payload = { conversationId: id, requestId: randomUUID(), attemptId: randomUUID(), sources, rag: docRag, prompt: { system: "s", user: "u" } };
  const token = signTurnToken(payload, SECRET, 1000);
  assert.deepEqual(verifyTurnToken(token, id, SECRET, 2000), { ...payload, expiresAt: 1000 + TURN_TOKEN_TTL_MS });
  const [body, sig] = token.split(".");
  const forged = Buffer.from(JSON.stringify({ ...payload, sources: [], expiresAt: 1e15 })).toString("base64url");
  for (const bad of [`${forged}.${sig}`, `${body}.${sig.slice(1)}x`, `${body}.${sig}.extra`, "", 42, "x".repeat(20000)])
    assert.throws(() => verifyTurnToken(bad, id, SECRET, 2000), e => e.status === 400);
  assert.throws(() => verifyTurnToken(token, "00000000-0000-4000-8000-000000000009", SECRET, 2000), e => e.status === 400);
  assert.throws(() => verifyTurnToken(token, id, SECRET, 1000 + TURN_TOKEN_TTL_MS + 1), e => e.status === 400);
  assert.throws(() => verifyTurnToken(token, id, "another-secret-0123456789-abcdefghijk", 2000), e => e.status === 400);
  return withEnv({ TURN_SIGNING_SECRET: "too-short" }, () => assert.throws(getTurnSigningSecret, /at least 32/));
});

test("zerogpu defers generation: documents and general return prompts, never call a model", () => withEnv(ENV, async () => {
  assert.equal(getLlmProvider(), zerogpuProvider);
  const docs = await answerFromDocuments({ question: "Cedar?", topK: 5, minSimilarity: 0.3, documentId: null },
    { repository: { search: async () => [chunk] } }, { provider: zerogpuProvider, generateQuery: async () => ({ vector: [] }) });
  assert.equal(docs.content, ""); assert.equal(docs.rag.status, "generated"); assert.equal(docs.sources.length, 1);
  assert.ok(docs.deferred.system.length && docs.deferred.user.includes("Cedar-47"));
  const general = await answerGenerally("Explain photosynthesis.", zerogpuProvider, "general");
  assert.deepEqual(general.deferred, { system: GENERAL_SYSTEM_PROMPT, user: "Explain photosynthesis." });
  assert.deepEqual(general.sources, []);
  const status = await getAiStatus(async () => assert.fail("No Ollama"), async () => assert.fail("No local model"));
  assert.deepEqual([status.available, status.runtime, status.model], [true, "zerogpu", "Qwen3 4B (shared GPU)"]);
}));

test("Prepare leaves the turn pending and returns only the prompt and an opaque token", () => withEnv(ENV, async () => {
  const f = fixture();
  const { rid, response, body } = await prepare(f);
  assert.equal(response.status, 200);
  assert.equal(body.stage, "generate");
  assert.deepEqual(Object.keys(body).sort(), ["prompt", "stage", "token"]);
  assert.equal(f.rows.get(rid).user.status, "pending");
  assert.equal(f.completions(), 0);
}));

test("Completion saves browser text with the server's signed sources", () => withEnv(ENV, async () => {
  const f = fixture();
  const { rid, body } = await prepare(f);
  const done = await handleTurnCompletion(post("/complete", { token: body.token, outcome: "generated", content: "  Cedar-47 is the project.  " }), f.context, id);
  assert.equal(done.status, 200);
  const saved = (await done.json()).assistantMessage;
  assert.equal(saved.content, "Cedar-47 is the project.");
  assert.deepEqual(saved.sources, sources);
  assert.equal(saved.rag.status, "generated");
  assert.equal(f.rows.get(rid).user.status, "completed");
  const extra = await handleTurnCompletion(post("/complete", { token: body.token, outcome: "generated", content: "x", sources: [] }), f.context, id);
  assert.equal(extra.status, 400, "browser cannot supply sources");
}));

test("GPU unavailable: document turns save evidence, general turns fail honestly", () => withEnv(ENV, async () => {
  const f = fixture();
  const docTurn = await prepare(f);
  const evidence = await handleTurnCompletion(post("/complete", { token: docTurn.body.token, outcome: "evidence", content: "ignored" }), f.context, id);
  const saved = (await evidence.json()).assistantMessage;
  assert.equal(saved.rag.status, "evidence"); assert.equal(saved.rag.model, null);
  assert.equal(saved.content, buildEvidenceAnswer(sources), "content is server-built, not the client's");
  const generalRag = { ...docRag, status: "general", chatMode: "general", retrievedChunkCount: 0, contextChunkCount: 0, contextBytes: 0 };
  const generalTurn = await prepare(f, "general", { mode: "local", message: { role: "assistant", content: "" }, sources: [],
    rag: generalRag, deferred: { system: GENERAL_SYSTEM_PROMPT, user: "What is Cedar-47?" } });
  const failed = await handleTurnCompletion(post("/complete", { token: generalTurn.body.token, outcome: "evidence" }), f.context, id);
  assert.equal(failed.status, 503);
  assert.match((await failed.json()).error, /free GPU is busy/);
  assert.equal(f.rows.get(generalTurn.rid).user.status, "failed");
}));

test("Invalid completions are rejected and mark the attempt failed", () => withEnv(ENV, async () => {
  for (const content of ["", "   ", "<think>hidden</think>Answer", "x".repeat(12001)]) {
    const f = fixture();
    const { rid, body } = await prepare(f);
    const response = await handleTurnCompletion(post("/complete", { token: body.token, outcome: "generated", content }), f.context, id);
    assert.equal(response.status, 422);
    assert.equal(f.rows.get(rid).user.status, "failed");
  }
  const f = fixture();
  assert.equal((await handleTurnCompletion(post("/complete", { token: "bad.token", outcome: "generated", content: "x" }), f.context, id)).status, 400);
  assert.equal((await handleTurnCompletion(post("/complete", { token: "x" }), null, id)).status, 401);
}));

test("Space client maps names to hf.space hosts and parses the answer stream", async () => {
  assert.equal(spaceOrigin("Deadpool1999/groundwork-llm"), "https://deadpool1999-groundwork-llm.hf.space");
  assert.equal(spaceOrigin("My_Org/app.v2"), "https://my-org-app-v2.hf.space");
  assert.throws(() => spaceOrigin("https://evil.test/x"));
  const original = globalThis.fetch;
  const sse = (...parts) => new Response(new ReadableStream({ start(c) { for (const p of parts) c.enqueue(new TextEncoder().encode(p)); c.close(); } }));
  try {
    const calls = [];
    globalThis.fetch = async (url, init) => {
      calls.push([String(url), init?.method ?? "GET"]);
      if (init?.method === "POST") {
        assert.deepEqual(JSON.parse(init.body), { data: ["sys", "usr"] });
        return Response.json({ event_id: "abc" });
      }
      return sse("event: generating\ndata: [\"Cedar\"]\n\nevent: gener", "ating\ndata: [\"Cedar-47 is\"]\n\n", "event: complete\ndata: [\"Cedar-47 is the project.\"]\n\n");
    };
    const pieces = [];
    const text = await generateOnSpace("Deadpool1999/groundwork-llm", { system: "sys", user: "usr" }, d => pieces.push(d), AbortSignal.timeout(5000));
    assert.equal(text, "Cedar-47 is the project.");
    assert.deepEqual(pieces, ["Cedar", "-47 is", " the project."]);
    assert.deepEqual(calls.map(c => c[1]), ["POST", "GET"]);
    assert.match(calls[1][0], /\/gradio_api\/call\/generate\/abc$/);
    globalThis.fetch = async (url, init) => init?.method === "POST" ? Response.json({ event_id: "e" }) : sse("event: error\ndata: null\n\n");
    await assert.rejects(generateOnSpace("a/b", { system: "s", user: "u" }, () => {}, AbortSignal.timeout(5000)), /busy or out of quota/);
    globalThis.fetch = async (url, init) => init?.method === "POST" ? Response.json({ event_id: "e" }) : sse("event: generating\ndata: [\"partial\"]\n\n");
    await assert.rejects(generateOnSpace("a/b", { system: "s", user: "u" }, () => {}, AbortSignal.timeout(5000)), /ended before completing/);
  } finally { globalThis.fetch = original; }
});

test("Server fallback generates with the owner's token, streams, and degrades to evidence", () => withEnv({ ...ENV, HF_TOKEN: "hf_test_owner", NEXT_PUBLIC_GENERATION_SPACE: "Deadpool1999/groundwork-llm" }, async () => {
  const original = globalThis.fetch;
  const sse = text => new Response(new ReadableStream({ start(c) { c.enqueue(new TextEncoder().encode(text)); c.close(); } }));
  const calls = [];
  try {
    globalThis.fetch = async (url, init) => {
      calls.push({ url: String(url), auth: init?.headers?.Authorization, body: init?.body });
      return init?.method === "POST" ? Response.json({ event_id: "srv" })
        : sse('event: generating\ndata: ["Cedar"]\n\nevent: complete\ndata: ["Cedar-47 is the project."]\n\n');
    };
    const f = fixture();
    const { rid, body } = await prepare(f);
    const streamed = await handleTurnCompletion(new Request(`http://localhost/api/conversations/${id}/messages/complete`, {
      method: "POST", headers: { "Content-Type": "application/json", Accept: "application/x-ndjson" },
      body: JSON.stringify({ token: body.token, outcome: "server", content: "" }) }), f.context, id);
    const events = (await streamed.text()).trim().split("\n").map(line => JSON.parse(line));
    assert.deepEqual(events.slice(0, 2).map(e => e.text), ["Cedar", "-47 is the project."]);
    assert.equal(events.at(-1).data.assistantMessage.content, "Cedar-47 is the project.");
    assert.deepEqual(events.at(-1).data.assistantMessage.sources, sources);
    assert.equal(f.rows.get(rid).user.status, "completed");
    assert.ok(calls.every(c => c.auth === "Bearer hf_test_owner"), "owner token on both Space calls");
    assert.deepEqual(JSON.parse(calls[0].body).data, ["Answer from passages.", "{\"question\":\"What is Cedar-47?\"}"], "prompt comes from the signed token");

    globalThis.fetch = async (url, init) => init?.method === "POST" ? Response.json({ event_id: "x" })
      : sse('event: error\ndata: {"error":"You have exceeded your ZeroGPU quota"}\n\n');
    const g = fixture();
    const second = await prepare(g);
    const fallback = await handleTurnCompletion(post("/complete", { token: second.body.token, outcome: "server" }), g.context, id);
    assert.equal((await fallback.json()).assistantMessage.rag.status, "evidence");
  } finally { globalThis.fetch = original; }
}));

test("Server fallback without an owner token never calls the Space", () => withEnv(ENV, async () => {
  const original = globalThis.fetch;
  try {
    globalThis.fetch = async () => assert.fail("No Space call without HF_TOKEN");
    const f = fixture();
    const { body } = await prepare(f);
    const response = await handleTurnCompletion(post("/complete", { token: body.token, outcome: "server" }), f.context, id);
    assert.equal((await response.json()).assistantMessage.rag.status, "evidence");
  } finally { globalThis.fetch = original; }
}));

test("Server answers are marked and capped per user per day", () => withEnv({ ...ENV, HF_TOKEN: "hf_test_owner", NEXT_PUBLIC_GENERATION_SPACE: "owner/space" }, async () => {
  const original = globalThis.fetch;
  const sse = text => new Response(new ReadableStream({ start(c) { c.enqueue(new TextEncoder().encode(text)); c.close(); } }));
  try {
    globalThis.fetch = async (url, init) => init?.method === "POST" ? Response.json({ event_id: "srv" })
      : sse('event: complete\ndata: ["Cedar-47 is the project."]\n\n');
    const under = fixture(SERVER_ANSWERS_PER_DAY - 1);
    const turn = await prepare(under);
    const saved = await (await handleTurnCompletion(post("/complete", { token: turn.body.token, outcome: "server" }), under.context, id)).json();
    assert.equal(saved.assistantMessage.rag.via, "server", "owner-quota answers are counted");

    globalThis.fetch = async () => assert.fail("No Space call once the daily cap is reached");
    const capped = fixture(SERVER_ANSWERS_PER_DAY);
    const doc = await prepare(capped);
    const evidence = await (await handleTurnCompletion(post("/complete", { token: doc.body.token, outcome: "server" }), capped.context, id)).json();
    assert.equal(evidence.assistantMessage.rag.status, "evidence");
    const general = await prepare(capped, "general", { mode: "local", message: { role: "assistant", content: "" }, sources: [],
      rag: { ...docRag, status: "general", chatMode: "general", retrievedChunkCount: 0, contextChunkCount: 0, contextBytes: 0 },
      deferred: { system: "General.", user: "Hi" } });
    const refused = await handleTurnCompletion(post("/complete", { token: general.body.token, outcome: "server" }), capped.context, id);
    assert.equal(refused.status, 503);
    assert.equal((await refused.json()).error, DAILY_CAP_MESSAGE);
    assert.equal(capped.rows.get(general.rid).user.status, "failed");
  } finally { globalThis.fetch = original; }
}));
