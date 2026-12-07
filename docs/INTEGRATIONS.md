# Integrations

[Documentation index](README.md) · [Deploy](DEPLOY.md) · [API](API.md)

Every service is on a free plan with no card on file. No paid AI API is used.

| Service | Used for | Free-tier limits that matter | When it fails |
| --- | --- | --- | --- |
| **Vercel Hobby** | Hosts the Next.js app and API routes; builds `main` on every push | Function bundle ≤ 250 MB (ours 113–179 MB), ≤ 300 s per call, fair-use bandwidth; non-commercial use | Site down. Check the Vercel dashboard → Deployments / Logs |
| **Supabase Free** | Auth, private PDF storage, Postgres + pgvector | 500 MB DB, 1 GB storage, 50k monthly active users, pauses after 7 idle days, built-in email only to project members | Sign-in, uploads and chat fail; `/api/health` returns 503 |
| **Hugging Face ZeroGPU Space** `Deadpool1999/groundwork-llm` | Generates answers with Qwen3-4B-Instruct-2507 on a shared GPU | Anonymous: ~3 runs/day per IP. Owner token: 5 GPU-min/day (~6–9 s per answer). Space sleeps after 48 h without traffic | Guest quota → owner quota → Evidence answer (Documents) or "try later" (General) |
| **Hugging Face Hub** | Model files: MiniLM downloaded at Vercel build time (`embeddings:prepare`); Qwen weights loaded by the Space | Public models, pinned revisions, no token needed | Build fails if the Hub is down; redeploy later |
| **UptimeRobot Free** | `/api/health` every 30 min (keeps Supabase awake); Space URL every ≥ 1 h (keeps it from sleeping) | 50 monitors, 5-min minimum interval | Alerts stop; Supabase may pause after 7 quiet days |
| **GitHub** | Source code, Dependabot alerts and security PRs, ruleset `protect-main` | Free for public repos | Vercel cannot build new commits |
| **Ollama** (local only, optional) | `LOCAL_RUNTIME=ollama` generation on the developer's machine | Local hardware | Local chat answers fail; not used live |

## What data goes where

| Data | Supabase | Vercel | HF Space |
| --- | --- | --- | --- |
| Account email + password hash | stored | passes through | — |
| PDFs, chunks, embeddings | stored | processed in memory | — |
| Question + top passages (prompt) | saved with the turn | builds and signs it | receives it to generate; nothing is saved by the app |
| Answer text | stored | passes through | streams it back |

## Data and training terms

- **Hugging Face:** our own Space runs our own code; the app logs only answer length and GPU seconds. HF's [privacy policy](https://huggingface.co/privacy) covers platform logs. No third-party inference API sees user data.
- **Supabase:** the processor of stored data; a DPA is available if the project ever becomes commercial ([privacy](https://supabase.com/privacy)).
- **Vercel:** hosting and request logs ([privacy](https://vercel.com/legal/privacy-policy)).
- No provider is allowed to, or asked to, train on user data by this project.

## Model churn

- MiniLM (`Xenova/all-MiniLM-L6-v2`) and Qwen (`Qwen/Qwen3-4B-Instruct-2507`) are pinned by revision hash, so an upstream update changes nothing until we change the pin.
- Changing the embedding model means re-processing every document: stored vectors record model, revision and dimension, and search filters on them.
- ZeroGPU rules (quotas, hardware) can change at any time. The Evidence fallback keeps the app useful; alternatives are listed in [limitations](limitations.md).

## Checklist for adding an integration

1. Is there a free plan with no card? If not, stop.
2. What user data would it receive? Update the table above, the [terms page](../src/app/%28auth%29/terms/page.tsx) and the AI Legal checklist.
3. Where does its secret live? Server-only env var, never `NEXT_PUBLIC_`; add the name (not the value) to `.env.example` and [configuration](configuration.md).
4. What happens when it is down or over quota? Add a fallback and a test with an offline fake.
5. Pin versions or revisions.
6. Turn on 2FA for the new account.
