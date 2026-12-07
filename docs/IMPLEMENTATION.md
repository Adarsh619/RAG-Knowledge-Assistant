# Implementation history

[Documentation index](README.md) · [PRD](PRD.md) · [Phase 13 record](phase-13.md) · [Final UI report](final-ui-ux.md)

## Phases

| Dates (2026) | Phase | Deliverable |
| --- | --- | --- |
| Oct 8 | 1–4 | Next.js foundation, mock chat, Supabase Auth, private PDF storage |
| Oct 9 | 5–9 | Page-aware PDF extraction, chunking, offline MiniLM embeddings, pgvector persistence, semantic retrieval |
| Oct 10–11 | 10–12 | Local RAG chat with Ollama, source citations, saved conversations with retries |
| Oct 11–12 | 13 + UI | Security hardening ([record](phase-13.md)), final workspace UI ([report](final-ui-ux.md)) |
| Oct 21 | Docs | Documentation reconciled with the code |
| Oct 27–28 | Embedded runtime | Qwen3 ONNX generation inside Next.js, streamed answers, Docker image for an HF Docker Space |
| Nov 9 | Patch + plan change | Next.js 15.5.29 security patch; HF Docker Spaces turned out to need PRO ($9/month) → **rejected** (strict $0) |
| Nov 10–11 | A–C | ZeroGPU Space proof; Vercel spike (bundle size fixed); Evidence answers; browser-side generation with HMAC-signed turns |
| Dec 7 | C+ | Markdown answers, taller chat, sign-in fixes, hybrid quota (guest → owner `HF_TOKEN` → Evidence) |
| Dec 7–8 | D–E | Live on Vercel + Supabase + ZeroGPU; `/api/health`; UptimeRobot monitors |
| Dec 8 | F | Docs set (this file, PRD, API, DATABASE, …), terms page, AI disclaimers, password minimum 12, GitHub `main` protection and Dependabot |

Exact commits: `git log --reverse --oneline`.

## Changes from the plan, and why

| Plan | What happened | Why |
| --- | --- | --- |
| Run everything locally with Ollama | Kept for local development only | A cloud server cannot reach a model on the owner's PC |
| Free HF Docker Space with an embedded 0.6B model | Dropped | Docker Spaces now need HF PRO; CPU answers were slow and weak |
| Oracle Always Free VM | Dropped | No free capacity available in the region |
| Pure in-browser LLM | Dropped | Too slow or impossible on phones and old laptops |
| **Vercel + Supabase + ZeroGPU Space** | Built | Free, no card, works on any device, real GPU |
| Anonymous ZeroGPU ≈ 2 GPU-min per visitor | Measured ~3 *runs*/day per IP | ZeroGPU enforces a run limit for anonymous users, regardless of duration |
| Browser-only generation | Added server fallback with the owner's read token | Owner's free 5 GPU-min/day ≈ 35 more answers; then Evidence |
| `@gradio/client` dependency | Small hand-written client (`space-client.ts`) | Fewer dependencies; only two HTTP calls are needed |
| MiniLM in the browser if Vercel failed | Stayed on the server | Tracing includes/excludes kept functions at 113–179 MB (< 250 MB) |

## Lessons learned

- **Measure free-tier limits yourself.** The documented ZeroGPU quota did not match real anonymous behaviour.
- **Design the fallback first.** Evidence answers made every quota or GPU failure a useful answer instead of an error page.
- **Never trust the browser with provenance.** Signing the prepared turn (HMAC) lets the browser call the GPU while sources and IDs stay server-controlled.
- **Serverless bundles need explicit tracing.** Native ONNX binaries for every OS and CUDA pushed functions past 250 MB until excluded.
- **Pin everything.** Model revisions, the Ollama digest and npm versions made builds repeatable; the npm lockfile still broke once across npm versions.
- **Small, tested steps.** 251 offline tests with fakes let the deployment change without breaking the RAG core.
- **Git identity matters.** A trailing dot in `user.email` hid all contributions until history was rewritten.

## Open items

- Phone test on mobile data.
- Per-user cap on owner-quota answers; signup captcha; CSP; SMTP for confirmation emails.
- "Connect Hugging Face" OAuth spike; 10 MiB direct-to-Storage uploads; ingest batch tuning.
- Two-real-user isolation check in the browser; screenshots of the current UI; license choice.
