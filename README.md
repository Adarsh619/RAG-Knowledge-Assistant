# Groundwork — RAG Knowledge Assistant

Private PDF Q&A: upload PDFs, ask questions, and get answers grounded in the exact passages they came from, with page-level citations. The RAG pipeline is written by hand in TypeScript, without a RAG framework.

**Live demo: https://groundwork-rag-sooty.vercel.app** — free, works on any device. Sign up with any email (no confirmation).

Runs at **$0**: Vercel Hobby (app + embeddings), Supabase Free (auth, files, Postgres + pgvector) and a free Hugging Face ZeroGPU Space (Qwen3 4B answers). When the free GPU quota runs out, document questions still get an **Evidence answer** with the exact passages. No paid AI API is used.

## Quick start (local)

```bash
npm ci
cp .env.example .env.local   # fill in your Supabase URL + publishable key
npm run embeddings:prepare
npm run dev
```

Then follow [Setup](docs/setup.md) to pick an AI runtime (Ollama, embedded or the ZeroGPU Space). Deploying your own copy: [Deploy](docs/DEPLOY.md).

## Features

- Email/password authentication with cookie sessions and protected pages/APIs.
- Private, owner-only PDF upload, listing and coordinated deletion.
- Page-aware PDF extraction and deterministic chunking with overlap.
- Offline MiniLM embeddings: normalized 384-dimensional vectors.
- Transactional ingestion/re-ingestion into PostgreSQL and pgvector.
- Exact cosine retrieval across your ready documents or one selected document.
- Grounded answers generated on a free GPU (or local Ollama), streamed and formatted, with an insufficient-evidence response before generation when retrieval is empty.
- Fallback chain: visitor's free GPU quota → site's GPU quota → Evidence answer with exact passages.
- Expandable sources derived from the actual context passages, including filenames, physical PDF pages and excerpts.
- Saved conversations and original citation snapshots; retries and duplicate-request protection.
- Responsive workspace with collapsible navigation, contextual details, account settings, and locally persisted Light/Dark/System themes.
- Explicit Documents, General AI and Auto chat modes. General answers use only the local model, are clearly labelled, and never receive document citations; Documents mode abstains when evidence is insufficient.
- Document cards with an Upload → Process for AI → Ready workflow and direct document-scoped chat links.
- Dashboard summaries from your actual library and conversation history, plus a local model availability check.
- Mock mode for inexpensive interface development, plus optional extraction/chunk/retrieval inspectors for learning.

## Technology stack

| Area | Implementation |
| --- | --- |
| Application | Next.js 15 App Router, React 19, TypeScript, Tailwind CSS 4 |
| Authentication/backend | Supabase Auth, private Storage, PostgreSQL, pgvector |
| PDF extraction | `pdf-parse`, running server-side |
| Embeddings | `@huggingface/transformers`, `Xenova/all-MiniLM-L6-v2`, CPU/q8 |
| Generation | Live: Hugging Face ZeroGPU Space, `Qwen/Qwen3-4B-Instruct-2507` (pinned). Local: Ollama `qwen3:4b-instruct` or embedded Qwen3 ONNX |
| Hosting | Vercel Hobby, Supabase Free, UptimeRobot — all free, no card |
| Validation | Node test runner, TypeScript, ESLint, production build |

## Documentation

Start at the **[documentation index](docs/README.md)**. Key guides: [PRD](docs/PRD.md) · [Architecture](docs/architecture.md) · [API](docs/API.md) · [Database](docs/DATABASE.md) · [Deploy](docs/DEPLOY.md) · [Security](docs/security.md) · [Testing](docs/testing.md) · [Debugging](docs/DEBUGGING.md) · [Implementation history](docs/IMPLEMENTATION.md).

## Project structure

```text
src/app/          pages (auth, protected workspace, /terms) and API routes
src/lib/          RAG pipeline, embeddings, retrieval, AI runtimes, conversations, Supabase
src/components/   workspace UI, chat, documents
space/            Hugging Face ZeroGPU Space (Gradio app)
supabase/         storage policy + migrations (run in order)
scripts/          offline test suites and model preparation
docs/             documentation
```

## Screenshots

These Phase 13 production screenshots use synthetic learning content and exclude personal account identifiers. They predate the final UI refinements and illustrate the working pipeline rather than the latest layout.

![Dashboard](docs/screenshots/dashboard.png)

![Saved local chat](docs/screenshots/chat.png)

<img src="docs/screenshots/mobile-chat.png" alt="Mobile grounded answer with expanded source evidence" width="375" />

See [screenshot guidance](docs/screenshots/README.md) before adding more captures.

See [the workspace UI guide](docs/ui-ux.md) for navigation, themes, document actions and validation notes.

See [the final UI refinement report](docs/final-ui-ux.md) for the polished shell, Account/Settings pages, interaction changes and final validation results.

## Project status

Live since 2026-12-08. TypeScript, lint and 251 offline tests pass. Pending: phone test, two-real-user isolation check, fresh screenshots. See [limitations](docs/limitations.md) and [implementation history](docs/IMPLEMENTATION.md).

Use of the live demo is covered by its [Terms and privacy](https://groundwork-rag-sooty.vercel.app/terms) page.

## License

[MIT](LICENSE). Dependencies and model weights keep their own licenses.
