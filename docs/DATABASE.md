# Database

[Documentation index](README.md) · [Supabase setup](supabase-setup.md) · [Security](security.md)

## Stores

| Store | Holds | Where |
| --- | --- | --- |
| Supabase Postgres (+ `pgvector` in schema `extensions`) | Document metadata, text chunks with 384-d embeddings, conversations, messages with saved evidence | Supabase Free project `Rag-Knowledge-Assistant` |
| Supabase Storage, private bucket `documents` | Uploaded PDFs at `<user id>/<uuid>--<safe name>.pdf` | Same project |
| Supabase Auth | Email/password accounts and sessions | Same project |
| Browser `localStorage` | Theme and chat-mode preferences only | Visitor's device |

Nothing is stored on Vercel or on the Hugging Face Space.

## Schema

```mermaid
erDiagram
  AUTH_USERS ||--o{ DOCUMENTS : owns
  DOCUMENTS ||--o{ DOCUMENT_CHUNKS : "split into"
  AUTH_USERS ||--o{ CONVERSATIONS : owns
  CONVERSATIONS ||--o{ MESSAGES : contains
```

| Table | Key columns | Main constraints |
| --- | --- | --- |
| `documents` | `id`, `owner_id → auth.users` (cascade), `storage_name`, `storage_path`, `original_filename`, `file_size`, `ingestion_status` (`ready`/`deleting`), `page_count`, `chunk_count`, embedding model/revision/dimension | PDF only, 1 B–4 MiB, ≤ 100 pages, ≤ 200,000 characters, ≤ 500 chunks; path must equal `owner_id/storage_name` |
| `document_chunks` | `document_id → documents` (cascade), `chunk_index`, `content`, `page_numbers[]`, offsets, `token_count`, `embedding vector(384)` | ≤ 1,200 characters, ≤ 512 tokens, overlap ≤ 200; embedding must be unit length |
| `conversations` | `id`, `owner_id → auth.users` (cascade), `title` (≤ 120), `document_id` (optional scope), `next_turn_index` | Index `(owner_id, updated_at desc, id desc)` for history |
| `messages` | `conversation_id → conversations` (cascade), `turn_index`, `role`, `content` (≤ 20,000), `status` (`pending`/`completed`/`failed`), `request_id`, `attempt_id`, `mode`, `sources` jsonb, `rag` jsonb | ≤ 5 sources and ≤ 16,000 bytes; `rag` ≤ 1,000 bytes; one pending turn per conversation (unique index); `(conversation_id, request_id, role)` unique |

`rag.status` is `generated`, `general`, `evidence` or `insufficient_context`. Adding the Evidence status needed no migration because `rag` is JSON.

## Functions (RPCs)

All six are `security invoker` (they run with the caller's rights, so RLS still applies) and only the `authenticated` role may execute them.

| Function | Purpose |
| --- | --- |
| `persist_document_ingestion` | Replace a document's chunks in one transaction (failed re-ingest keeps the old version) |
| `begin_document_deletion` / `finish_document_deletion` | Two-step delete across Storage and Postgres, retryable |
| `search_document_chunks` | Exact cosine search: `1 - (embedding <=> query)`, owner + ready + model filters, top-k |
| `begin_conversation_turn` / `complete_conversation_turn` | Save a pending question, then the answer + evidence atomically; 5-minute retry leases |

No approximate vector index is used: exact search is fast enough at this size.

## Access rules

- RLS is on for every table: each policy checks `owner_id = auth.uid()` (children check the parent's owner).
- Storage policies require the first folder to be the user's ID and the object owner to match.
- The anonymous role has no table grants (`/api/health` relies on the resulting `42501` error).
- The app uses only the publishable key. No service-role key exists in the code or Vercel.

## Size vs Free-tier limits

| Resource | Free limit | Rough use |
| --- | --- | --- |
| Database | 500 MB | One chunk ≈ 1.2 KB text + 1.5 KB vector + overhead ≈ 3–4 KB. A full 500-chunk PDF ≈ 2 MB, so ~200 large PDFs before trouble |
| Storage | 1 GB | ≤ 4 MiB per PDF, so ≥ 250 PDFs |
| Pausing | After 7 days with no activity | Prevented by UptimeRobot calling `/api/health` every 30 min |

Check usage weekly in Supabase → **Project Settings → Usage**.

## Retention

Users delete documents and conversations themselves. Nothing is deleted automatically. Deleting a document keeps short evidence excerpts in old chats by design; deleting the chat removes them. Account deletion is manual (owner deletes the user in **Authentication → Users**; cascades remove documents, chunks, conversations and messages; then empty that user's Storage folder). Terms say demo data may be wiped.

## Rebuild, backup and restore

The schema is fully reproducible from the repository:

1. Create a Supabase project and enable the `vector` extension.
2. In **SQL Editor** run `supabase/storage/documents.sql` **first**, then the four files in `supabase/migrations/` in filename order.
3. Optional checks: the SQL files in `supabase/checks/`.

User data (PDFs, chunks, chats) has **no automatic backup** on the Free plan. For a manual snapshot, use **Database → Backups** if offered, or `pg_dump` with the connection string from **Project Settings → Database** (keep the dump private; it contains user data). PDFs would need to be downloaded from Storage separately.
