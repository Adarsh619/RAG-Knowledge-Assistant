# Deploy (free): Vercel + Supabase + Hugging Face ZeroGPU

[Documentation index](README.md) · [Setup](setup.md) · [Configuration](configuration.md) · [Debugging](DEBUGGING.md)

This is how the live site **https://groundwork-rag-sooty.vercel.app** runs. Every service is free with no card. Follow the steps in order.

```mermaid
flowchart LR
  B[Visitor browser] -->|HTTPS| V[Vercel Hobby: Next.js app + API]
  V <--> S[Supabase Free: Auth, Storage, Postgres + pgvector]
  B -->|prompt, guest quota| G[HF ZeroGPU Space: Qwen3 4B]
  V -->|prompt + HF_TOKEN, fallback| G
  U[UptimeRobot] --> V
  U --> G
```

## 1. Supabase (database, files, accounts)

1. Create a project on supabase.com (Free plan).
2. **SQL Editor:** run `supabase/storage/documents.sql` first, then the six files in `supabase/migrations/` in filename order. See [Supabase setup](supabase-setup.md) and [Database](DATABASE.md).
3. **Authentication → URL Configuration:** Site URL = your Vercel URL; add `https://<your-site>/auth/callback` to Redirect URLs.
4. **Authentication → Sign In / Providers → Email:** turn **Confirm email** off (the free sender only emails project members) and set the minimum password length to **12**.
5. **Password reset email (Brevo, free 300 emails/day):** create a free Brevo account, verify a sender address (**Senders, domains & dedicated IPs → Senders**), then **SMTP & API → SMTP → Generate a new SMTP key**. In Supabase, **Authentication → Emails → SMTP Settings**: enable custom SMTP, sender = the verified address, sender name `Groundwork`, host `smtp-relay.brevo.com`, port `587`, username = the Brevo SMTP login, password = the SMTP key. Then **Authentication → Emails → Templates → Reset Password**: set the link to `<a href="{{ .RedirectTo }}&token_hash={{ .TokenHash }}&type=recovery">Reset password</a>` so the link works on any device (the default link only works in the browser that asked for it).
6. **Project Settings → API:** copy the project URL and the **publishable** key (`sb_publishable_…`). Never use a service-role key.

## 2. Hugging Face ZeroGPU Space (answer generation)

Requirements: a free HF account that is verified and at least 30 days old (ZeroGPU rule).

1. huggingface.co → **New Space** → SDK **Gradio** → hardware **ZeroGPU** → **Public**.
2. In the Space's **Files** tab, create `app.py`, `requirements.txt` and `README.md` with the contents of the repo's `space/` folder (web editor; no token needed).
3. Wait for the build → status **Running**. Test once in the Space UI.
4. Create a **Read** access token (Settings → Access Tokens). This becomes `HF_TOKEN` in Vercel. Do not paste it anywhere else.

Never add a card or credits to the HF account.

## 3. Vercel (app hosting)

1. Sign up at vercel.com **with GitHub** (Hobby plan) and import the repository. Production branch: `main`.
2. Build settings stay default: Vercel runs `npm run vercel-build` (prepares MiniLM, then `next build`).
3. **Settings → Environment Variables** (Production + Preview):

| Name | Value | Type |
| --- | --- | --- |
| `NEXT_PUBLIC_SUPABASE_URL` | Supabase project URL | Plain |
| `NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY` | `sb_publishable_…` | Plain |
| `LLM_MODE` | `local` | Plain |
| `LOCAL_RUNTIME` | `zerogpu` | Plain |
| `NEXT_PUBLIC_GENERATION_SPACE` | `<hf-user>/<space-name>` | Plain |
| `PUBLIC_DEMO` | `true` | Plain |
| `ONNXRUNTIME_NODE_INSTALL` | `skip` | Plain |
| `TURN_SIGNING_SECRET` | 32+ random characters (see below) | **Sensitive** |
| `HF_TOKEN` | HF Read token from step 2.4 | **Sensitive** |

Generate the signing secret on your own computer and paste it straight into Vercel:

```powershell
node -e "console.log(require('crypto').randomBytes(32).toString('base64url'))"
```

4. **Deployments → Redeploy** after changing any variable (`NEXT_PUBLIC_` values are inlined at build time).
5. Copy the production URL back into Supabase (step 1.3) if it changed.

## 4. UptimeRobot (keep everything awake)

1. Monitor `https://<your-site>/api/health`, HTTP(s), every **30 minutes** (keeps Supabase from pausing after 7 idle days).
2. Monitor `https://<hf-user>-<space-name>.hf.space`, every **60 minutes or more** (keeps the Space from sleeping after 48 h).

## 5. Check the deployment

1. `/api/health` → `{"ok":true}`.
2. Sign up with a test email (12+ character password) → sign in.
3. Upload a small PDF → **Process for AI** → **Ready**.
4. Ask a question in Documents mode → streamed answer + Sources.
5. Ask an unrelated question → "not enough document evidence".
6. General AI question → answer labelled "General AI answer".
7. Reload: the conversation is still there. Repeat on a phone.

## Updating

- Push to `main` → Vercel builds and deploys automatically. Feature work happens on a branch and is fast-forwarded to `main`.
- Space changes: edit in the HF web editor and copy the same change into `space/`.
- Roll back: Vercel → Deployments → previous green build → **Promote to Production**.

## Weekly 10-minute check

UptimeRobot green · Vercel usage and function errors · Supabase usage, unknown sign-ups · Space *Running*, no repeated log errors · one real question with Sources · Dependabot alerts in GitHub **Security**.

`vercel.json` turns off deployments for `feat/embedded-llm`: it is fast-forwarded into `main` right away, so its previews only doubled Function Storage (Hobby: 10 GB; over the limit Vercel deletes the oldest deployments, it never bills). Delete the file to get branch previews back.

Monthly: use **Forgot password?** on your own account once. Brevo SMTP keys expire after 90 days without any email sent; if a reset email never arrives, generate a new key in Brevo and replace it in Supabase **SMTP Settings**.

## Self-hosting instead

The `Dockerfile` builds one container with the embedded runtime (`LOCAL_RUNTIME=embedded`) for any Docker host. It is not used by the live site.
