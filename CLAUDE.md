# CLAUDE.md — Groundwork (RAG Knowledge Assistant)

Private PDF Q&A: upload PDFs, ask questions, get answers grounded in retrieved passages with citations, and resume saved chats. The RAG pipeline is hand-written TypeScript (no LangChain/LlamaIndex). Owner: Adarsh619 — first RAG project, **strictly zero-cost** (no paid APIs, subscriptions or cards).

**Live:** https://groundwork-rag-sooty.vercel.app (Vercel project `groundwork-rag`, deploys `main`).

## Tech stack

| Area | Implementation |
| --- | --- |
| App | Next.js 15.5.29 App Router, React 19, TypeScript (strict), Tailwind CSS 4, Node ≥ 24 |
| Backend | Supabase Free: Auth (cookie sessions), private Storage, Postgres + pgvector, RLS on every table |
| PDF | `pdf-parse`, server-side, page-aware |
| Embeddings | `@huggingface/transformers`, `Xenova/all-MiniLM-L6-v2` (384-d, CPU/q8), pinned revision, offline; runs on Vercel functions |
| Generation (`LOCAL_RUNTIME`) | `zerogpu` (live): HF ZeroGPU Space `Deadpool1999/groundwork-llm`, `Qwen/Qwen3-4B-Instruct-2507` pinned, source in `space/`. `ollama` (local default): `qwen3:4b-instruct` on loopback. `embedded`: Qwen3 0.6B/1.7B ONNX in-process. `evidence`: no generation, passages only |
| Tests | Node built-in test runner over `scripts/check-*.mjs` (offline fakes; no real network/inference) |

## Commands

```bash
npm run dev               # dev server on :3000 (falls back to :3002 if other Docker projects hold 3000/3001)
npm run typecheck         # tsc --noEmit
npm run lint              # eslint .
npm test                  # all offline suites (260 tests at last run)
npm run test:<suite>      # e.g. test:rag, test:conversations, test:zerogpu, test:evidence
npm run build             # production build — STOP the dev server first (shares .next/)
npm run vercel-build      # what Vercel runs: embeddings:prepare + next build
npm run models:prepare    # download MiniLM + selected embedded LLM into .setup-cache/ (pinned, no token)
npm run embeddings:prepare # MiniLM only
npm run local:check       # read-only Ollama/model inventory check
```

Test scripts run with `node --conditions=react-server` so `server-only` imports resolve. Node 24 strips TypeScript types natively; `src/lib` imports use explicit `.ts` extensions.

## Environment (`.env.local` locally, Vercel env in production; template `.env.example`)

| Variable | Notes |
| --- | --- |
| `NEXT_PUBLIC_SUPABASE_URL` / `NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY` | Publishable `sb_publishable_…` only — never service-role/secret keys |
| `LLM_MODE` | `mock` (default) / `local`. `openai` is deliberately disabled |
| `LOCAL_RUNTIME` | `ollama` (default) / `embedded` / `evidence` / `zerogpu` |
| `NEXT_PUBLIC_GENERATION_SPACE` | Public Space for `zerogpu`, e.g. `Deadpool1999/groundwork-llm` (inlined at build: redeploy after changing) |
| `TURN_SIGNING_SECRET` | **Secret**, server-only, 32+ chars; HMAC-signs prepared turns |
| `HF_TOKEN` | **Secret**, server-only, HF Read token; its free 5 GPU-min/day answers after a visitor's guest quota runs out |
| `PUBLIC_DEMO` | exactly `true` shows the free-demo notice in chat |
| `LOCAL_MODEL_ID` / `GENERATION_TIMEOUT_MS` | embedded model allowlist (`qwen3-0.6b`, `qwen3-1.7b`) / 30000–300000 ms |
| `OLLAMA_BASE_URL` / `OLLAMA_MODEL` | loopback `:11434` and `qwen3:4b-instruct` only (digest-pinned) |
| `ONNXRUNTIME_NODE_INSTALL=skip` | Vercel/Docker builds: skip the 272 MB CUDA download |

Never prefix a secret with `NEXT_PUBLIC_`.

## Code map

```text
src/app/                 Pages: (auth) login/signup, (protected) dashboard/chat/documents/account/settings; API routes
src/app/api/             documents (upload/ingest/extract/embed/search), chat, conversations,
                         conversations/[id]/messages (+ /complete), ai/status, health (UptimeRobot)
src/lib/ai/              provider.ts (runtime select), local-config.ts (allowlists, timeouts, ZEROGPU_MODEL),
                         providers/{local,embedded,evidence,zerogpu,mock,openai}.ts, general.ts, status.ts, chat-handler.ts
src/lib/rag/             chunking, prompt assembly (top 5 ≥ 0.30, byte budgets), sources, evidence.ts, answer.ts
src/lib/conversations/   begin/complete/fail turns, NDJSON streaming, prepare→complete (handler.ts), turn-token.ts (HMAC)
src/lib/http/            client-response.ts (readTurnResponse), space-client.ts (Gradio API, optional token)
src/lib/ui/              markdown.ts (safe markdown subset for answers), preferences, workspace summary
src/lib/embeddings|retrieval|knowledge|storage|pdf|supabase|auth/
src/components/chat/     chat-workspace (guest → server → evidence flow), answer-text (markdown), sources, history
space/                   ZeroGPU Gradio app: app.py (duration=15), requirements.txt, README front matter (Space card)
supabase/                storage/documents.sql (run first), migrations/ (6, in filename order), checks/
scripts/                 check-*.mjs tests, fixtures, prepare-models
docs/                    index docs/README.md: PRD, API, DATABASE, DEPLOY, DEBUGGING, INTEGRATIONS, IMPLEMENTATION, AGENTS, MCP, FEATURE_DEVELOPMENT, architecture, security, testing, …
```

## Key design rules (keep these)

- **Ownership**: RLS plus explicit owner filters; the browser never supplies owner IDs, embeddings or citations. Anonymous role has no table grants.
- **Grounding**: Documents mode abstains when retrieval finds nothing usable; citations come from retrieved chunks, never model text. Auto falls back to General only on successful-but-insufficient retrieval.
- **Generation order (zerogpu)**: server prepares prompt + HMAC token (turn stays pending) → browser calls the Space anonymously (visitor's ~3 guest runs/day) → on failure `/messages/complete` with `outcome: "server"` calls the Space with `HF_TOKEN` (owner's 5 min/day, streamed) → else Evidence answer (documents) or 503 "try later" (general). The browser can only add answer text; sources/IDs come from the signed token.
- **Saving**: a turn's answer + evidence is persisted once. Streaming (`Accept: application/x-ndjson`) sends `delta` events then one `done`; errors before generation stay plain JSON.
- **Models**: pinned by revision/digest; nothing downloads at runtime (`allowRemoteModels = false`).
- **Rendering**: model answers go through `parseMarkdown` → React elements, never `dangerouslySetInnerHTML`. Questions and evidence quotes stay verbatim.
- **Security headers** in `next.config.ts`; same-origin checks on mutations; `/api/health` exposes no data (treats `42501` permission denied as "DB reachable").
- Match surrounding style: compact code, few comments explaining *why*, curly apostrophes (’) in JSX text (lint rejects `'`). Dark theme overrides live in `globals.css` (`[data-theme="dark"]`).

## Deployment

- **Vercel Hobby** (no card) builds `main` with `vercel-build`. `next.config.ts` traces MiniLM + the linux-x64 onnxruntime binding into API functions and excludes other-OS/GPU binaries (functions 113–179 MB, limit 250 MB). Ingest route `maxDuration = 300`. `vercel.json` disables deployments for `feat/embedded-llm` (previews duplicated `main` and doubled the 10 GB Function Storage; over the limit Vercel deletes oldest deployments, never bills).
- **Supabase Free**: redirect URL `https://groundwork-rag-sooty.vercel.app/auth/callback` added; "Confirm email" **off**. Custom SMTP = Brevo free (`smtp-relay.brevo.com:587`, 300/day); Reset Password template links to `{{ .RedirectTo }}&token_hash={{ .TokenHash }}&type=recovery` so links work on any device. Brevo SMTP key expires after 90 days without sends: request a reset monthly.
- **HF ZeroGPU Space** `Deadpool1999/groundwork-llm` (free account ≥ 30 days old). Edit via the HF web editor; keep `space/` in sync. Never add a card or credits to the HF account.
- **UptimeRobot**: `/api/health` every 30 min (keeps Supabase active), Space every ≥ 1 h (prevents 48 h sleep).
- HF Docker Spaces need PRO — **rejected**. `Dockerfile` stays for self-hosting (embedded runtime). Full steps: `docs/DEPLOY.md`.
- Lockfile must satisfy newer npm (11.19+); regenerate with `npx npm@11.19.1 install --package-lock-only` if `npm ci` complains (local npm 11.6 drops `@emnapi` entries).

## Working agreements

- **Ask before every commit and every push** (separately). Explain each change: what, why, how to undo. Only commits that reach `main` count for the owner's contribution graph.
- Owner wants **step-by-step instructions** (numbered, with what they should see) and to be asked for results only afterwards.
- Check the dev server port before `npm run build`; never build while a Groundwork dev server runs in this checkout.
- Never read/print secrets from `.env.local`; never handle the user's tokens or passwords. Force-pushes are run by the owner.
- Strictly zero-cost: no paid APIs, subscriptions, paid hardware or card-required plans.
- Checklists (Notion, rows with Project = Groundwork): Security, AI Legal, Project Docs — update their status when an item changes.

## Current status (2026-12-14)

- **Live and working** (`main` = `7da8f04`). Branches: only `main` and `feat/embedded-llm`.
- ZeroGPU facts measured: anonymous guests get ~3 runs/day per IP (a runs limit, not 2 min); the owner's account pays real GPU time (~6–9 s per answer of 5 min/day).
- Phase F (docs + legal) done: full docs in `docs/`; `/terms` (Terms and privacy: legal basis, cookies, rights, breach notice, contact via GitHub); "AI answers can be wrong"; HF data line in the composer; no-advice line in `GENERAL_SYSTEM_PROMPT`; password minimum 12. Breach procedure in `docs/security.md`.
- Owner settings done: 2FA on all accounts, GitHub ruleset `protect-main` (no deletion/force push), Dependabot alerts + security updates, secret scanning. Review Dependabot PRs before merging (they target `main`).
- Per-user cap: 10 owner-token answers per user per rolling 24 h (`SERVER_ANSWERS_PER_DAY` in conversations/handler.ts, counted via `rag.via = "server"`); chat shows a GPU wait timer (Gradio /call API has no queue position).
- **Uploads:** PDFs up to 10 MiB, browser → Supabase Storage (`src/lib/storage/browser-upload.ts`). Hint: "Up to 10 MiB and 500 pages · Text PDFs, not scans".
- **Account deletion** (verified 2026-12-09): My Account → Delete account → `/api/account/delete` marks each PDF's document `deleting` (Storage RLS blocks removing PDFs of ready documents), removes the folder, then `delete_my_account()` (the only SECURITY DEFINER function) deletes the caller; rows cascade.
- **Big PDFs** (verified locally 2026-12-09: 446 pages / 1,333 passages ready in ~80 s, answer cited the right pages): limits 500 pages / 1,500,000 chars / 2,000 passages. Ingest embeds `INGEST_BATCH_SIZE` (150) passages per request into `document_chunk_staging`; browser loops with a progress bar until `done`; `finish_document_ingestion` swaps them in atomically; interrupted runs resume. ≤ 150 passages keep the one-call `persist_document_ingestion` path. Over-long stored passages are embedded from their longest ≤ 512-token prefix (`allowPrefix`); over-long questions are still refused.
- **Chat layout** (2026-12-09): streaming answer renders inside the conversation log and the view follows it while the reader is near the bottom (`following` ref); assistant answers up to ~120ch wide. Composer: auto-growing 1-line textarea first, Mode/Scope as `.composer-pill` selects (labels `sr-only`), one `.composer-footnote` line (HF GPU Space notice + Terms + ⓘ `.composer-tip` with key hints, privacy note, mode description). Composer ≈ 109 px laptop / 134 px phone. "View context" lives only in the topbar panel button.
- Live timing: 446-page book processed on Vercel in 3 min 28 s (9 steps, ~23 s each).
- **Forgot password** (verified locally 2026-12-14): sign-in "Forgot password?" → `/forgot-password` (`resetPasswordForEmail`, neutral reply) → email → `/auth/callback` `verifyOtp({ type: "recovery", token_hash })` → `/account/password` (`updateUser`, 12+ chars; also linked from My Account → Security). Code in `src/components/auth/password-forms.tsx`.
- **Theme**: saved Light/Dark applies only on signed-in app paths (`savedThemeApplies` in `src/lib/ui/preferences.ts`, mirrored in the pre-paint script in `layout.tsx`); signed-out pages follow the device.
- Dev gotcha: `localChunkEmbedder` is cached on `globalThis`, so hot reload keeps the old embedder — restart `npm run dev` after editing `src/lib/embeddings/`.
- Supabase migrations applied: all 6 in `supabase/migrations/` (incl. `20261208120000_account_deletion_and_10mib_uploads.sql`, `20261209120000_batched_ingestion_500_pages.sql`). README screenshots refreshed 2026-12-08. Licensed MIT (`LICENSE`).
- Pending: live phone check of the reset link; Brevo sender is the owner's personal address (switch to a dedicated free address); real-phone test on mobile data (layout only checked in phone emulation); first real check of the per-user owner-quota cap (after guest quota runs out).
- Later: Confirm email back on (Brevo now sends; needs a token_hash signup template); signup captcha (Turnstile); CSP; "Download my data" export; "Connect Hugging Face" OAuth spike; keep chat Mode after a failed reply; conversation rename.
