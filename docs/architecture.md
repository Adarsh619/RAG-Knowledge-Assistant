# Architecture

[Documentation index](README.md) · [Pipeline walkthrough](pipelines.md)

The browser renders the UI and handles email/password entry directly with Supabase Auth. Cookie sessions are refreshed by Next.js middleware. Protected layouts and server API handlers verify authentication; authenticated Supabase clients preserve database/Storage RLS.

## Live deployment (December 2026)

```mermaid
flowchart TD
  B[Browser: any device] -->|pages, API, cookies| V[Vercel Hobby: Next.js]
  V <--> S[Supabase Free: Auth, private Storage, Postgres + pgvector, RLS]
  V -->|MiniLM embeddings in the function| V
  V -->|1. prompt + HMAC-signed turn token| B
  B -->|2. guest call, visitor quota| G[HF ZeroGPU Space: Qwen3-4B-Instruct-2507]
  B -->|3. answer text + token, or outcome=server| V
  V -->|3b. fallback with HF_TOKEN, owner quota| G
  V -->|4. save answer + signed sources| S
```

| Where | Runs | Data |
| --- | --- | --- |
| Browser | UI, calls the Space anonymously with the prepared prompt | Own documents/chats; the prompt for one turn |
| Vercel function | Auth checks, upload, PDF parsing, chunking, MiniLM embeddings, retrieval, prompt assembly, token signing/verification, server fallback call, saving | Temporary PDFs/chunks/prompt; secrets `TURN_SIGNING_SECRET`, `HF_TOKEN` |
| HF ZeroGPU Space | `generate(system, user)`: Qwen3 4B, ≤ 384 new tokens, `duration=15` | One prompt at a time, not stored by the app |
| Supabase | Accounts, PDFs, chunks/vectors, conversations, evidence | Persistent, owner-isolated |

### Runtimes (`LOCAL_RUNTIME`)

| Runtime | Generation | Used for |
| --- | --- | --- |
| `zerogpu` | HF ZeroGPU Space: browser first, then server with `HF_TOKEN`, then Evidence | Live site |
| `ollama` | Local Ollama `qwen3:4b-instruct` on loopback | Local development (default) |
| `embedded` | Qwen3 0.6B/1.7B ONNX inside Next.js | Self-hosting (Dockerfile) |
| `evidence` | None: exact passages only | Testing fallbacks, zero-GPU hosting |

### Why the browser calls the GPU

ZeroGPU quotas are per caller. If only the server called the Space, every visitor would share the owner's 5 GPU-minutes. The browser calls first with the visitor's own anonymous quota (~3 runs/day per IP). The server keeps control of provenance: the prepared turn (conversation, request/attempt IDs, sources, RAG summary, prompt) is HMAC-signed and expires after 6 minutes; `/messages/complete` only accepts answer text for a valid token and saves the **signed** sources. If the browser call fails, the server retries with the owner's token, then falls back to an Evidence answer (Documents) or a 503 (General). See [API](API.md) for the exact protocol.

### Design decisions

- **Hand-written RAG, no framework:** every step is visible and testable for learning.
- **Exact vector search:** no index needed at this size; results are deterministic.
- **Server-side embeddings:** the browser never supplies vectors; MiniLM is traced into the Vercel bundle (`next.config.ts`).
- **Evidence fallback over errors:** a quota or GPU failure still returns useful, cited passages.
- **Pinned models:** MiniLM, Qwen and the Ollama digest are pinned; nothing downloads at runtime.

The sections below describe the pipeline in detail. Diagrams that say "local Ollama" show the `ollama` runtime; the steps are the same for the other runtimes.

## Boundaries

```mermaid
flowchart TD
  U[Browser] --> N[Next.js on local machine]
  N <--> A[Supabase Auth]
  N <--> B[Private Supabase PDF Storage]
  B --> P[Local PDF extraction]
  P --> K[Page-aware chunking]
  K --> E[Local MiniLM embeddings]
  E --> D[Supabase PostgreSQL and pgvector with owner RLS]
  N --> Q[Local query embedding]
  Q --> D
  D --> R[Owned retrieval results]
  R --> C[Bounded grounded context]
  C --> O[Localhost Ollama]
  O --> V[Answer and application-derived citations]
  V --> S[Supabase conversations and messages]
  S --> N
  N --> U
```

This diagram shows the Documents path. General AI and Auto dispatch are described below. Supabase is hosted; PDF processing, embeddings and generative inference execute on the local machine.

| Location | Responsibilities | Data |
| --- | --- | --- |
| Browser | Auth forms, document actions, chat/history and source display | Own returned documents/messages only |
| Local Next.js Node server | Validation, Storage download, PDF parser, chunker, local embeddings, RPC calls, prompt assembly, provider call | Temporary private PDFs/chunks/prompt |
| Local Ollama process | Reviewed Qwen generation through loopback only | Current question + bounded retrieved context |
| Supabase Free backend | Auth, private PDFs, metadata, chunks/vectors, conversations/messages and evidence | Persistent owner-isolated records |

The browser never selects an AI endpoint, supplies an owner ID, posts embeddings or invents assistant citations through the application API. No service-role credential is needed. Public publishable keys are identifiers for client access, not authorization bypasses.

## Ingestion and deletion

The browser validates the PDF extension/MIME/header and 10 MiB size, then uploads straight to Supabase Storage (Vercel functions cap request bodies at 4.5 MB) into `<user UUID>/<random UUID>--<safe basename>.pdf`. Random naming prevents collisions and overwriting; Storage ownership/folder policies provide an independent boundary.

`POST /api/documents/ingest` downloads the owner's private PDF, extracts each physical page, creates deterministic 1,200-character chunks with up to 200-character overlap, and embeds in batches of four. Tokenization refuses inputs above 512 tokens. The pinned CPU/q8 MiniLM produces mean-pooled unit vectors of dimension 384. Its lazy singleton persists across module reloads within a process; it does not cache private document text. Runtime never fetches models remotely.

`persist_document_ingestion` locks/replaces the document's chunks in one transaction. Successful re-ingestion keeps the document ID and replaces chunk IDs. A failed transaction leaves the old ready version intact.

Deletion marks the document unavailable for retrieval, removes the Storage PDF, and deletes metadata with chunk cascade. A partial failure remains as deletion-pending for explicit retry. PostgreSQL and Storage cannot share one transaction; this deliberate state machine is the consistency mechanism. Old chat evidence is an immutable snapshot and survives document deletion.

## Retrieval and generation

The question uses the same MiniLM weights/revision and normalization as stored chunks. The invoker search RPC filters owner, ready state and embedding model/revision/dimension. It calculates `similarity = 1 - (embedding <=> query_embedding)`, orders nearest first and returns bounded top-k results. No approximate vector index is used.

The RAG assembler takes up to five chunks above 0.30, removes duplicate chunk IDs, orders by score and includes only whole passages within 6,000 context bytes / 7,000 total prompt bytes. It preserves source identity internally. Zero usable passages returns an insufficient-context answer with no sources and no generation request.

Ollama inventory is checked before private context is sent. Only the pinned local `qwen3:4b-instruct` manifest, GGUF family/quantization and loopback origin are accepted. Redirects, cloud aliases and model pulls are blocked. Generation uses a 120-second timeout, 8,192-token context and 384-token output limit. A malformed/incomplete response becomes a visible failed turn, not an invented successful answer.

Source identity comes from context chunks, not model text. Excerpts are exact prefixes of stored content, shortened for display. Grouping one document's chunks reduces visual repetition while preserving each passage's page/rank/score information. These are input sources, not automatic claim verification.

## Chat-mode dispatch

`LLM_MODE` selects the server provider; `chatMode` selects behavior within local mode. They are independent. Mock chat performs no embeddings, retrieval or generation; OpenAI is disabled.

```mermaid
flowchart TD
  Q[Authenticated question] --> M{Chat mode}
  M -->|Documents or Auto| E[Local MiniLM query embedding]
  E --> R[Owned ready chunks via pgvector and RLS]
  R --> C{Usable evidence?}
  C -->|Yes| P[Bounded grounded prompt]
  P --> O[Local Ollama]
  O --> A[Answer plus retrieval-derived sources]
  C -->|No, Documents| I[Insufficient information; no generation]
  C -->|No, Auto| G[General local prompt]
  M -->|General AI| G
  G --> L[Local Ollama]
  L --> N[General answer; no document citations]
  A --> S[Persist answer and provenance]
  I --> S
  N --> S
```

Auto falls back only when retrieval succeeds but provides insufficient usable context. An authentication, embedding, retrieval or runtime error remains an error. General AI never performs document retrieval. Scope remains separately validated and owner-checked, including when persisted with a general turn.

The last completed assistant response stores requested mode and provenance in existing `rag` JSON metadata. Reopening a conversation restores that mode and its saved document scope. A local `groundwork.chat-mode` preference supplies the new-chat default; no new preference table is required. Legacy answers default to Documents.

## Conversation persistence

`conversations` owns many `messages`; message RLS checks the parent owner. A request UUID identifies a turn, and an attempt UUID identifies its current generation attempt. Begin/complete RPCs are invoker functions. Short row locks protect turn ordering; no database lock is held during model inference.

The user message is saved pending first. Generation success atomically inserts the assistant answer plus JSON evidence and completes the user turn. Failure marks only the matching pending attempt failed. Completed retries return the saved pair; five-minute leases allow interrupted retries and stale attempts cannot overwrite a newer result.

Citation JSON is simpler than a join table and preserves original evidence even when source chunks are replaced or deleted. It is size bounded and excludes full internal prompts. Titles come from the first question, never an LLM. History pages contain at most 20 conversations/50 messages. Prior messages are not sent to generation; follow-up questions must stand alone.

## Release boundary

Local development uses Ollama on the same computer. The live site uses the `zerogpu` runtime instead because a cloud server cannot reach a model on someone's PC. Deployment steps: [Deploy](DEPLOY.md). Code map: [project structure](project-structure.md) and [CLAUDE.md](../CLAUDE.md).
