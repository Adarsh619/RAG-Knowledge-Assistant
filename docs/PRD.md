# Product requirements — Groundwork

[Documentation index](README.md) · [Implementation history](IMPLEMENTATION.md)

**Live:** https://groundwork-rag-sooty.vercel.app · **Owner:** Adarsh619 · **Status:** live free demo (December 2026)

## Problem

Reading long PDFs to find one answer is slow, and general chatbots answer confidently without showing where the answer came from. People want to ask questions about *their own* documents and check the exact passage behind each answer, without paying for an AI subscription or handing documents to a third-party chatbot.

## Users

| User | Need |
| --- | --- |
| Students and self-learners | Ask questions about notes, papers and textbooks; see the page each answer comes from |
| Recruiters and reviewers (portfolio) | Try a working RAG app on any device in under 2 minutes; read clean, documented code |
| The owner (learning) | Understand every RAG step by building it by hand, at zero cost |

## Goals

1. Upload a PDF, process it, and get grounded answers with citations (file + page + excerpt).
2. Abstain when the documents do not contain the answer instead of guessing.
3. Keep each account's documents and chats private.
4. Run 24/7 on any device (laptop or phone), with nothing to install.
5. Cost exactly $0: free tiers only, no card on file.

## Non-goals

- Paid AI APIs, paid hosting or subscriptions (HF PRO was considered and rejected).
- OCR for scanned PDFs, images, Word files or web pages.
- Team sharing, organisations or document collaboration.
- Agents, tools or internet search inside the model.
- Mobile apps.

## Anti-goals (must never happen)

- An answer cites a source that was not actually retrieved.
- One user sees another user's documents, chats or evidence.
- A secret (HF token, signing secret) reaches the browser or the repository.
- The project silently starts costing money.

## Features

| Area | Feature |
| --- | --- |
| Accounts | Email/password sign-up (12+ characters, no email confirmation in the demo), sign-in, sign-out, account page, terms page |
| Documents | Upload PDF (≤ 4 MiB, ≤ 100 pages) → Process for AI → Ready; delete; re-process |
| Chat | Modes: Documents, General AI, Auto; document scope; streamed, formatted answers; Sources panel; saved history; retry |
| Generation fallback | Visitor's free GPU quota → site's GPU quota → Evidence answer (exact passages) |
| UI | Responsive workspace, light/dark/system theme, keyboard and screen-reader support |

## Success measures

| Measure | Target | Current (Dec 2026) |
| --- | --- | --- |
| Monthly running cost | $0 | $0 |
| Uptime of `/api/health` | ≥ 99% | Monitored by UptimeRobot |
| 26-page PDF processed | < 60 s | ~20 s on Vercel |
| First answer words (warm GPU) | < 10 s | ~3–4 s |
| GPU time per answer | < 15 s | ~6–9 s (owner quota) |
| Answers per day without Evidence fallback | ≥ 30 across all visitors | ~3 per visitor IP + ~35 on the owner quota |
| Offline tests | All pass | 251 / 251 |
| Cross-user data leaks | 0 | 0 known (RLS + owner filters; two-real-user check pending) |

## Constraints

- Free tiers: Vercel Hobby (functions ≤ 250 MB, ≤ 300 s), Supabase Free (500 MB DB, 1 GB storage, pauses after 7 idle days), HF ZeroGPU (guest ~3 runs/day per IP, owner 5 GPU-min/day), UptimeRobot Free.
- Supabase's free email sender only reaches project members, so email confirmation is off.
- One small model (Qwen3 4B Instruct) and English-oriented MiniLM embeddings.

## Open questions

- "Connect Hugging Face" sign-in so each visitor uses their own 5 GPU-minutes: does an OAuth token charge the visitor's quota? Needs a spike.
- Per-user daily cap on owner-quota answers before the demo gets wider traffic?
- Free SMTP (e.g. Brevo) to turn email confirmation back on, plus a sign-up captcha (Cloudflare Turnstile)?
- Which license for the source code?
