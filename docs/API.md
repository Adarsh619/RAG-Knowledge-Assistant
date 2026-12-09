# API reference

[Documentation index](README.md) · [Architecture](architecture.md) · [Integrations](INTEGRATIONS.md)

## Base URLs

| Environment | Base URL |
| --- | --- |
| Live | `https://groundwork-rag-sooty.vercel.app` |
| Local | `http://localhost:3000` |
| Generation Space | `https://deadpool1999-groundwork-llm.hf.space` (Gradio API, called by the browser and the server) |

## Authentication and shared rules

- Every route except `/api/health` needs a signed-in Supabase cookie session. Without one, routes answer `401` with `{ "error": "…" }`.
- There are no API keys and no bearer tokens for the app's own API. The browser never sends an owner ID; the server takes it from the session.
- Mutations (`POST`, `DELETE`) must be same-origin. JSON bodies reject unknown fields (`400`).
- Responses are JSON with `Cache-Control: private, no-store` (or `no-store`). Errors are always `{ "error": "<message safe to show>" }`.
- All routes run on the Node.js runtime. `POST /api/documents/ingest` may run for up to 300 s on Vercel.

## Endpoints

### Health and status

| Method and path | Auth | Purpose | Response |
| --- | --- | --- | --- |
| `GET /api/health` | none | UptimeRobot check; one cheap Supabase query keeps the Free project awake | `200 { "ok": true }` or `503 { "ok": false }`. Returns no data |
| `GET /api/ai/status` | session | Which AI runtime is active | `{ mode, available, model, runtime, publicDemo, detail }`. `runtime` is `ollama`, `embedded`, `evidence`, `zerogpu` or `null` |

### Documents

| Method and path | Body | Result |
| --- | --- | --- |
| `GET /api/documents?offset=0` | — | `{ documents, nextOffset }`: the owner's PDFs with ingestion state |
| `POST /api/documents` | `multipart/form-data` with `file` (PDF, real `%PDF` header) | `201`. Kept for small uploads/tests; Vercel rejects bodies over 4.5 MB. **The app uploads in the browser straight to Supabase Storage** (≤ 10 MiB, path `<user id>/<uuid>--<safe name>.pdf`, enforced by Storage RLS and the bucket limit) |
| `DELETE /api/documents` | `{ "id": "<storage name>" }` | `{ message }`. Removes the file, metadata and chunks. Old chat evidence stays |
| `POST /api/documents/ingest` | `{ "id": "<storage name>", "reingest"?: boolean }` | `{ done, processed, total, message, document? }`. ≤ 150 passages: extract → chunk → embed → save in one call (`done: true`). Larger PDFs: each call re-reads the owned PDF, embeds the next 150 passages into staging and returns `done: false`; the browser repeats the call until `done: true`, when all passages replace the document's index in one transaction. Interrupted runs resume. `409` if already ready and `reingest` is not `true`; `422` over the page/text/passage limits |
| `POST /api/documents/extract` | `{ "id" }` | Page text preview (learning inspector) |
| `POST /api/documents/embed` | `{ "id" }` | Chunk + embedding preview (learning inspector; hidden in production UI) |
| `POST /api/documents/search` | `{ "question", "topK"?, "minSimilarity"?, "documentId"? }` | Ranked owned chunks with similarity scores (retrieval inspector) |

Limits: 500 pages, 1,500,000 extracted characters, 2,000 passages, 512 tokens per passage. Text PDFs only (no OCR).

### Account

| Method and path | Body | Result |
| --- | --- | --- |
| `POST /api/account/delete` | `{ "confirm": "DELETE" }` | `{ deleted: true }` and signed out. Calls `delete_my_account()` first; if PDFs remain it removes the user's Storage folder, then deletes the account (all rows cascade). If the database function is missing or fails, nothing is removed (`503`) |

### Conversations

| Method and path | Body | Result |
| --- | --- | --- |
| `GET /api/conversations?offset=0` | — | `{ conversations, nextOffset }`, 20 per page, newest first |
| `POST /api/conversations` | `{ "documentId"?: string }` | `201 { conversation }` |
| `GET /api/conversations/{id}?offset=0` | — | Conversation plus up to 50 messages per page |
| `DELETE /api/conversations/{id}` | — | `{ deleted: true }` (messages cascade) |
| `POST /api/conversations/{id}/messages` | `{ "message", "requestId", "documentId"?, "chatMode"? }` | See "Sending a message" |
| `POST /api/conversations/{id}/messages/complete` | `{ "token", "outcome", "content"? }` (≤ 64 KiB) | Saves the answer of a prepared turn (ZeroGPU only) |
| `POST /api/chat` | `{ "message", "documentId"?, "chatMode"? }` | Unsaved one-off answer (mock/local providers) |

`chatMode` is `documents`, `general` or `auto`. `requestId` is a UUID made by the browser; repeating it returns the already saved turn instead of a duplicate.

## Sending a message

**Ollama, embedded, evidence and mock runtimes** answer in one request:

```json
{ "conversation": {}, "userMessage": {}, "assistantMessage": {} }
```

**ZeroGPU runtime** (live) uses two steps so the visitor's browser can use its own free GPU quota:

1. `POST …/messages` saves the question as *pending*, runs retrieval and answers:
   ```json
   { "stage": "generate", "prompt": { "system": "…", "user": "…" }, "token": "<HMAC-signed turn>" }
   ```
   If retrieval finds nothing usable in Documents mode, the normal saved-answer response comes back instead (no generation).
2. The browser sends `prompt` to the Space (see below), then calls `…/messages/complete` with one `outcome`:

| `outcome` | Meaning | Server action |
| --- | --- | --- |
| `generated` | Browser got an answer (`content` ≤ 12,000 chars, no `<think>` tags) | Saves it with the sources from the signed token |
| `server` | Browser's guest quota failed | Under the daily cap: server calls the Space with `HF_TOKEN` (owner's quota), streams and saves the answer with `rag.via = "server"` |
| `evidence` / `failed` | No answer possible | Documents: saves an Evidence answer (exact passages). General: `503` "try later" and the turn is marked failed |

The token expires after 6 minutes and is signed with `TURN_SIGNING_SECRET`; the browser cannot change sources, IDs or the prompt.

## Streaming (NDJSON)

Send `Accept: application/x-ndjson` on `…/messages` (Ollama/embedded) or `…/complete` with `outcome: "server"`. The body is one JSON event per line:

```text
{"type":"delta","text":"Photo"}
{"type":"delta","text":"synthesis is…"}
{"type":"done","data":{ "conversation": {…}, "userMessage": {…}, "assistantMessage": {…} }}
```

On failure after streaming starts: `{"type":"error","status":503,"error":"…"}`. Errors before generation starts are ordinary JSON with their HTTP status.

## Generation Space API (Gradio)

```text
POST https://deadpool1999-groundwork-llm.hf.space/gradio_api/call/generate
     body: { "data": ["<system prompt>", "<user prompt>"] }          → { "event_id": "…" }
GET  https://deadpool1999-groundwork-llm.hf.space/gradio_api/call/generate/<event_id>
     → Server-Sent Events: "generating" (partial text), "complete", or "error"
```

Optional `Authorization: Bearer <HF token>` charges that account's ZeroGPU quota instead of the anonymous visitor's. Inputs over 9,000 characters are rejected; output is capped at 384 new tokens.

## Status codes

| Code | When |
| --- | --- |
| `400` | Bad JSON, unknown fields, invalid IDs or limits |
| `401` | Not signed in |
| `403` | Cross-origin mutation |
| `404` | Not found or not yours (same answer on purpose) |
| `409` | Turn already pending/finished, or document already ingested |
| `413` | Body or file too large |
| `415` | Wrong content type (not JSON, not a PDF) |
| `422` | Unreadable PDF, too many tokens, invalid model output |
| `500` | Unexpected server error (message is generic) |
| `502` / `504` | AI runtime returned a bad answer / timed out |
| `503` | AI/GPU unavailable, embeddings busy, health check failed |

## Rate limits

Generation is bounded by ZeroGPU quotas (guest ~3 runs/day per IP; owner token 5 GPU-min/day). Each user gets at most **10 owner-quota answers per rolling 24 h** (`SERVER_ANSWERS_PER_DAY`); after that `outcome: "server"` skips the Space and returns an Evidence answer (Documents) or `503` with the daily-cap message (General). The Space runs 2 generations at once and queues the rest in order; the chat shows how long an answer has waited (the public API gives no queue position). See [limitations](limitations.md).

## Configuration

Environment variables are listed in [configuration](configuration.md).
