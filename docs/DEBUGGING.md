# Debugging

[Documentation index](README.md) · [Deploy](DEPLOY.md) · [Testing](testing.md)

## First checks (2 minutes)

1. **Health:** open `https://groundwork-rag-sooty.vercel.app/api/health` → expect `{"ok":true}`. A 503 means Supabase is unreachable or paused.
2. **UptimeRobot:** both monitors green?
3. **Vercel:** dashboard → `groundwork-rag` → **Deployments** (latest build green?) and **Logs** (filter by route, e.g. `/api/documents/ingest`).
4. **Supabase:** project active (not paused)? **Logs → API / Auth / Postgres** for errors; **Usage** under limits?
5. **HF Space:** `Deadpool1999/groundwork-llm` shows *Running*; **Logs** show `answer chars=… gpu_seconds=…` per answer.
6. **Your quota:** huggingface.co → **Settings → Billing** shows ZeroGPU minutes used today (owner token).

## Symptom → cause → fix

| Symptom | Likely cause | Fix |
| --- | --- | --- |
| Answers turn into "Evidence from your documents" | Visitor's ~3 guest runs and the owner's 5 GPU-min are both used up today | Wait for the rolling 24 h reset; expected behaviour |
| General AI says "AI answers are unavailable right now…" (503) | Same as above; General has no Evidence fallback | Wait; or use Documents mode |
| First answer after a quiet day takes 30–60 s or fails | Space was sleeping / cold model load | Retry; check the Space monitor interval (≥ 1 h) |
| "Sign in" loops or callback error | Supabase redirect URL missing | Supabase → Authentication → URL Configuration: add `https://<site>/auth/callback` |
| New users never get a confirmation email | Free Supabase sender only reaches project members | Keep **Confirm email** off, or set up free SMTP |
| Sign-up rejects a password | Supabase minimum length is 12 | Use 12+ characters (the form says so) |
| `/api/health` 503 | Supabase paused after 7 idle days, or wrong env vars | Restore the project in Supabase; check UptimeRobot is running |
| Upload works, **Process for AI** fails/times out | PDF too big/complex, or cold MiniLM load | Try a smaller PDF; check Vercel logs for `/api/documents/ingest` (limit 300 s) |
| Vercel build: function too large (> 250 MB) | onnxruntime GPU/other-OS binaries traced into the bundle | Keep the `outputFileTracingExcludes` list in `next.config.ts`; set `ONNXRUNTIME_NODE_INSTALL=skip` |
| Vercel build: `npm ci` lockfile error (`@emnapi/...` missing) | Lockfile written by an older npm | `npx npm@11.19.1 install --package-lock-only`, commit the lockfile |
| Changed `NEXT_PUBLIC_GENERATION_SPACE` has no effect | `NEXT_PUBLIC_` values are inlined at build time | Redeploy after changing it |
| "TURN_SIGNING_SECRET must be set…" | Missing or < 32 chars on the server | Set it in Vercel (Sensitive) / `.env.local`, redeploy |
| Local: `npm run dev` starts on 3001/3002 | Another project (Docker) holds port 3000 | Stop it, or use the printed port |
| Local: build breaks the running dev server | `npm run build` and `next dev` share `.next/` | Stop the dev server before building |
| Local Ollama: "reviewed local model is unavailable" | Model not pulled or wrong tag/digest | `ollama pull qwen3:4b-instruct`; `npm run local:check` |
| Markdown shows raw `**` or `#` | Answer outside the supported subset | Extend `src/lib/ui/markdown.ts` + `scripts/check-markdown.mjs` |

## Reproduce locally

1. `.env.local` with the same `LOCAL_RUNTIME` as live (`zerogpu`) plus `NEXT_PUBLIC_GENERATION_SPACE`, `TURN_SIGNING_SECRET`, optional `HF_TOKEN`.
2. `npm run dev`, sign in with a test account, repeat the steps.
3. Force the fallbacks without spending quota: `LOCAL_RUNTIME=evidence` (no generation) or `LLM_MODE=mock`.
4. Turn the bug into an offline test in `scripts/check-*.mjs` (fakes, no network), then fix.

## Measuring resources

- **Ingest time:** Vercel logs show each function's duration; a 26-page PDF took ~20 s.
- **GPU seconds:** Space logs print `gpu_seconds` per answer; HF Billing shows the daily total.
- **Bundle size:** the Vercel build output lists each function's size.
- **DB size:** Supabase → Project Settings → Usage.

## When stuck

1. Write down the exact error, the route and the time.
2. Check the four dashboards above at that time.
3. Reproduce locally with fakes; add a failing test.
4. Read [architecture](architecture.md) for the flow and [API](API.md) for the expected responses.
5. Roll back if needed: Vercel → Deployments → a previous green build → **Promote to Production**.
