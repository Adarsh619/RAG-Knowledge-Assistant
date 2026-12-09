# Known limitations and future work

[Documentation index](README.md) · [Project overview](../README.md)

## Known limitations

- Free public demo on free tiers; not a production multi-tenant service. ZeroGPU quotas (guest ~3 runs/day per IP, owner 5 GPU-min/day) cap AI answers; after that Documents mode shows Evidence answers and General AI asks you to try later.
- Email confirmation is off (Supabase's free sender only reaches project members) and there is no signup captcha or per-user request limit yet.
- English-oriented MiniLM, character-based chunking, 512-token input capacity and approximate semantic relevance. Oversized token sequences are rejected rather than silently truncated.
- PDFs capped at 10 MiB, 500 pages and 1,500,000 extracted characters; up to 2,000 passages. Large books are processed in 150-passage steps (a 446-page book takes a few minutes) and the tab must stay open; processing resumes if interrupted. No OCR, images or encrypted-PDF support.
- Parsing has size/result limits but no hard hostile-PDF CPU/memory sandbox. Use trusted learning documents locally.
- Process-local inference concurrency guards; no distributed rate limiter, queue or background ingestion jobs.
- No reranking/hybrid retrieval and no conversation memory sent to the model; answers are capped at 384 new tokens.
- Citations prove input provenance, not claim-by-claim entailment. Prompt injection/hallucination cannot be completely prevented by wording alone.
- Two-real-user acceptance remains pending; current automated/offline and database identity tests are documented separately.
- Leaked-password protection is a paid Supabase feature and stays off; the minimum password length is 12 instead.
- The Phase 13 production audit was clean; its full audit retained a development-only `braces` advisory chain. This is historical evidence, not a current vulnerability assessment. Rerun the audit before release; see the security guide.

## Future improvements

Planned, still free: signup captcha (Cloudflare Turnstile), Content-Security-Policy, free SMTP for confirmation emails, "Connect Hugging Face" sign-in so visitors use their own GPU quota (spike first), ingest batch tuning, conversation rename.

Later, after review: token-aware chunking, OCR with a privacy plan, bounded conversational context, retrieval evaluation, stronger parsing isolation and scalable indexing when measurement justifies it. If ZeroGPU rules change, free alternatives (e.g. Cloudflare Workers AI free tier) need a fresh zero-cost review.
