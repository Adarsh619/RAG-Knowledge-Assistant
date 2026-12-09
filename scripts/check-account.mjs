import assert from "node:assert/strict";
import test from "node:test";
import { handleDeleteAccount } from "../src/lib/account/delete-handler.ts";

const user = "11111111-1111-4111-8111-111111111111";
const post = (body, origin = "http://localhost") => new Request("http://localhost/api/account/delete", {
  method: "POST", headers: { "Content-Type": "application/json", Origin: origin }, body: JSON.stringify(body) });

function fixture({ files = 0, rpcError = null } = {}) {
  let stored = Array.from({ length: files }, (_, i) => `doc-${i}.pdf`);
  const calls = []; const marked = new Set();
  const context = {
    userId: user,
    storage: { from: bucket => ({
      async list(path, { limit }) { assert.equal(bucket, "documents"); assert.equal(path, user); return { data: stored.slice(0, limit).map(name => ({ name })), error: null }; },
      async remove(paths) { calls.push(["remove", paths.length]); assert.ok(paths.every(p => p.startsWith(`${user}/`)), "only the user's own folder");
        const removed = stored.filter(name => paths.includes(`${user}/${name}`) && marked.has(name));
        stored = stored.filter(name => !removed.includes(name)); return { data: removed.map(name => ({ name })), error: null }; },
    }) },
    async deleteAccount() { calls.push(["rpc", stored.length]);
      if (rpcError) return { error: rpcError };
      return { error: stored.length ? { code: "P0001", message: "Delete stored files first" } : null }; },
    async signOut() { calls.push(["signOut"]); },
    async beginDocumentDeletion(name) { marked.add(name); return { error: null }; },
  };
  return { context, calls, left: () => stored.length };
}

test("Account deletion removes every PDF, then the account, then signs out", async () => {
  const f = fixture({ files: 230 });
  const response = await handleDeleteAccount(post({ confirm: "DELETE" }), f.context);
  assert.equal(response.status, 200);
  assert.deepEqual(await response.json(), { deleted: true });
  assert.equal(f.left(), 0);
  assert.deepEqual(f.calls.slice(-2), [["rpc", 0], ["signOut"]], "files are gone before the account RPC runs");
});

test("Account deletion requires sign-in, same origin and typed confirmation", async () => {
  assert.equal((await handleDeleteAccount(post({ confirm: "DELETE" }), null)).status, 401);
  const f = fixture({ files: 2 });
  assert.equal((await handleDeleteAccount(post({ confirm: "DELETE" }, "https://evil.example"), f.context)).status, 403);
  for (const body of [{}, { confirm: "delete" }, { confirm: "DELETE", userId: "x" }])
    assert.equal((await handleDeleteAccount(post(body), f.context)).status, 400);
  assert.equal(f.calls.length, 0, "nothing is deleted without a valid request");
});

test("A missing or failing account function keeps every file and reports 503", async () => {
  const f = fixture({ files: 3, rpcError: { code: "PGRST202", message: "function not found" } });
  const response = await handleDeleteAccount(post({ confirm: "DELETE" }), f.context);
  assert.equal(response.status, 503);
  assert.equal(f.left(), 3, "no file is removed when the account step cannot run");
  assert.ok(!f.calls.some(([name]) => name === "signOut"));
});

test("An account with no files is deleted in one step", async () => {
  const f = fixture();
  assert.equal((await handleDeleteAccount(post({ confirm: "DELETE" }), f.context)).status, 200);
  assert.deepEqual(f.calls, [["rpc", 0], ["signOut"]]);
});

test("Files that Storage refuses to remove stop the loop with 503 instead of spinning", async () => {
  const f = fixture({ files: 2 });
  f.context.beginDocumentDeletion = async () => ({ error: null }); // never marks, so RLS-like refusal
  const response = await handleDeleteAccount(post({ confirm: "DELETE" }), f.context);
  assert.equal(response.status, 503);
  assert.equal(f.left(), 2);
});
