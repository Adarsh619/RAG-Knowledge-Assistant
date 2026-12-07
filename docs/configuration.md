# Configuration reference

[Documentation index](README.md) · [Project overview](../README.md)

## Environment variables

| Name | Purpose |
| --- | --- |
| `NEXT_PUBLIC_SUPABASE_URL` | HTTPS project origin, without credentials/path/query |
| `NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY` | Browser-safe `sb_publishable_…` key; access still requires Auth + RLS |
| `LLM_MODE` | `mock` by default; explicitly choose `local` for document answers |
| `LOCAL_RUNTIME` | `ollama` (default, separate local process), `embedded` (generation inside Next.js via Transformers.js), `evidence` (no generation: exact passages only) or `zerogpu` (live: Hugging Face ZeroGPU Space) |
| `NEXT_PUBLIC_GENERATION_SPACE` | `zerogpu` only: public Space name, e.g. `Deadpool1999/groundwork-llm`. Inlined at build time, so redeploy after changing it |
| `TURN_SIGNING_SECRET` | `zerogpu` only. **Secret**, server-only, 32+ random characters; HMAC-signs prepared turns so the browser cannot change sources or IDs |
| `HF_TOKEN` | `zerogpu` only, optional. **Secret**, server-only Hugging Face *Read* token; answers with the owner's free 5 GPU-min/day after a visitor's guest quota runs out |
| `ONNXRUNTIME_NODE_INSTALL` | Set to `skip` on Vercel/Docker builds to avoid the 272 MB CUDA download |
| `LOCAL_MODEL_ID` | Embedded model: `qwen3-0.6b` (default) or `qwen3-1.7b`. Only these pinned revisions are accepted |
| `GENERATION_TIMEOUT_MS` | Optional generation bound, 30000–300000 ms; other values fall back to 120000 |
| `PUBLIC_DEMO` | Optional. Exactly `true` shows the free-demo notice in chat (shared GPU and daily limit for `zerogpu`); it changes guidance only |
| `OLLAMA_BASE_URL` | Only `http://127.0.0.1:11434` or `http://localhost:11434` |
| `OLLAMA_MODEL` | Only reviewed `qwen3:4b-instruct` |
| `OPENAI_API_KEY` | Empty reserved placeholder; OpenAI provider is disabled |

Embedded weights are prepared once with `npm run models:prepare`, which downloads MiniLM and the selected Qwen3 ONNX files from fixed public Hugging Face revisions without a token. At runtime remote model loading is disabled; missing files produce a preparation instruction rather than a download. Only the embedded engine streams answers word by word; Ollama answers arrive whole.

`.env.local` is ignored and must remain untracked. Only the `NEXT_PUBLIC_` settings (Supabase URL/key and the Space name) reach the browser; never give a secret that prefix. Ollama configuration/model checks run server-side. Requests use the canonical loopback IP with redirects blocked. The installed manifest digest must match the reviewed model before private context is sent. A key never selects a provider; even explicit `LLM_MODE=openai` is rejected without a network request.

The live Vercel values are listed in [Deploy](DEPLOY.md). Secrets (`TURN_SIGNING_SECRET`, `HF_TOKEN`) are marked **Sensitive** in Vercel and never appear in the repository.
