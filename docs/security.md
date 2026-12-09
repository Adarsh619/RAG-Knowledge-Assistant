# Security

[Documentation index](README.md) · [Database](DATABASE.md) · [Integrations](INTEGRATIONS.md)

## Current state (2026-12-08, live deployment)

Checklists are tracked in the owner's Notion **Security Checklist** and **AI Legal Checklist** (rows with Project = Groundwork).

### Authentication

- Supabase email/password with cookie sessions, refreshed by middleware; protected pages and every API route (except `/api/health`) check the user server-side.
- Minimum password length **12** (Supabase setting + sign-up form). Leaked-password protection is a paid feature and stays off.
- **Confirm email is off** because Supabase's free sender only reaches project members. Risk: bot sign-ups. Planned: free SMTP and a Turnstile captcha.
- Access tokens expire after 1 hour; refresh sessions do not time out on the Free plan.

### App controls

| Control | How |
| --- | --- |
| Data access | Browser uploads go straight to Storage, limited by RLS to the user's own folder and by the bucket (10 MiB, PDF). One `security definer` function, `delete_my_account()`, deletes only the caller. RLS owner-only on every table and Storage folder; explicit owner filters; anonymous role has no table grants; publishable key only, no service-role key |
| Input limits | Body byte caps, unknown fields rejected, PDF ≤ 10 MiB / 500 pages / 1,500,000 chars / 2,000 passages, prompt ≤ 7,000 bytes, Space input ≤ 9,000 chars, answer ≤ 12,000 chars |
| Same-origin | Mutations reject cross-origin requests |
| Signed turns | Prepared ZeroGPU turns are HMAC-SHA256 signed with `TURN_SIGNING_SECRET`, expire after 6 minutes; the browser can add answer text only |
| Rate limits | ZeroGPU quotas; per-user cap of 10 owner-quota answers per rolling 24 h (counted from the user's own messages, so deleting chats resets it; new accounts get a new cap). No general request limiter |
| Headers | `X-Frame-Options: DENY`, `nosniff`, `Referrer-Policy`, `Permissions-Policy`, no `X-Powered-By`. No CSP yet |
| Output | Model text rendered as safe markdown → React elements, never raw HTML; citations come from retrieval |
| Health route | Returns only `{ok}`; treats Postgres `42501` (permission denied) as "reachable" |

### Secrets inventory (names only)

| Name | Where | Scope |
| --- | --- | --- |
| `TURN_SIGNING_SECRET` | Vercel (Sensitive), owner's `.env.local` | Server-only |
| `HF_TOKEN` | Vercel (Sensitive), owner's `.env.local` | Server-only, HF **Read** token |
| `NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY` | Vercel, `.env.local` | Public by design; RLS is the boundary |

`.env.local` is git-ignored; only `.env.example` (blank values) is committed. GitHub push protection / secret scanning is on.

### Repository and supply chain

- GitHub ruleset `protect-main`: no deletion, no force pushes on `main`.
- Dependabot alerts and security updates on; PRs are reviewed before merging.
- Exact versions for runtime dependencies; lockfile committed; models pinned by revision.
- No GitHub Actions workflows (Vercel builds via its GitHub app).

### Accounts

2FA is on for GitHub, Vercel, Supabase, Hugging Face and UptimeRobot (owner confirmed 2026-12-08).

### Privacy and AI disclosure

- `/terms` (Terms and privacy) states: AI can be wrong, no professional advice, minimum age 16, acceptable use, what data goes to Supabase, Vercel and the HF Space, retention and deletion.
- Sign-up requires agreeing to the terms; the composer says the question and matching passages are sent to the Hugging Face GPU Space.
- Every answer is labelled by origin; AI-written answers say they can be wrong.
- EU AI Act: a limited-risk document Q&A chatbot; transparency is met by the labels above. Get legal review before any commercial use.

### If data leaks (breach procedure)

1. **Contain (first hour):** rotate `TURN_SIGNING_SECRET` and `HF_TOKEN` in Vercel and redeploy; in Supabase rotate the publishable key if misused, sign out all users (Authentication → Users), and block abusive accounts. If the site itself is the cause, promote the last good Vercel deployment.
2. **Assess (same day):** check Supabase logs (API, Auth, Postgres), Vercel logs and GitHub alerts; list what data, which users and what time window.
3. **Notify:** if personal data of EU/UK users is at risk, notify the relevant data protection authority within **72 hours** of finding out; email affected users without delay when the risk to them is high (what happened, what data, what they should do).
4. **Fix and record:** fix the root cause, add a test, and write a short incident note (date, cause, impact, actions) in a private place. Update the Notion Security checklist.

### Residual risks

Bot sign-ups (no confirmation/captcha), one account draining the owner's daily GPU quota, no CSP, no hostile-PDF sandbox, prompt injection only reduced by wording (the model has no tools), no automatic backups of user data on Supabase Free.

---

# Security review — Phase 13 (historical)

This is the historical Phase 13 review. Dependency audit and deployed project/plan observations below are point-in-time results, not reverified by the 2026-10-21 documentation-only review. Rerun the documented release checks before publishing. Later UI changes retained these boundaries and added protected Account/Settings routes; see [the final UI report](final-ui-ux.md).

## Verified controls

| Area | Control |
| --- | --- |
| Authentication | Verified `getClaims()` middleware, verified server `getUser()`, cookie refresh preserved on redirects/errors; no `getSession()` trust |
| Authorization | Explicit server owner filters plus deployed RLS on documents, chunks, conversations and messages; no editable user metadata used for ownership |
| Storage | Private bucket; user folder and object owner must both match; PDF MIME and 4 MiB limit; no overwrite policy |
| Retrieval | Invoker RPC with owner/ready/model filters; foreign scope reveals no chunks; no privileged key |
| Conversations | Parent ownership protects children; narrow column grants; scoped deletes; cascade messages; atomic completion/idempotent request/attempt tokens |
| RPC grants | All six application RPCs invoker, client execute restricted to authenticated; internal auto-RLS helper client execution revoked |
| Input | Actual body byte caps, allowed fields, IDs, file/header validation, bounded top-k/threshold/vector validation |
| Browser | Same-origin mutation checks, allowlisted return paths, text rendering, private/no-store responses, nosniff/frame-denial/referrer/device-permission headers |
| AI | Explicit mock/local selection; disabled OpenAI even with key; no fallback; loopback canonical IP with redirect rejection; reviewed model identity before context |
| Errors/logs | Sanitized handler failures, no raw private context/key/auth-code logging; controlled local-runtime messages |
| Configuration | Blank credential placeholders; ignored/untracked local environment; HTTPS Supabase origin without embedded credentials or path/query |

The permission-only migration conditionally revokes EXECUTE on `public.rls_auto_enable()` from PUBLIC, anon and authenticated. This is an existing dashboard event-trigger helper, not an application RPC. Its definition/event trigger are preserved. No data/table/policy/Storage/Auth modification is performed.

## Trust and limitations

- The local app is intended for trusted learning documents and a small number of users. PDF byte/page/text caps do not provide a hostile-input CPU/memory sandbox. Parser/native inference resource isolation and distributed abuse controls are not implemented.
- Inference guards bound concurrency per process, not across multiple server processes or hosts. There is no production distributed rate limiter. Auth provider quotas do not replace app-level abuse protection.
- Supabase receives PDFs, embeddings and saved evidence; local inference does not mean all data stays offline. Anyone operating the project database with privileged admin credentials can inspect it. Protect dashboard access separately.
- Auth publishable keys may be public; RLS and policies are the permission boundary. Do not use service-role keys or trust user-editable metadata.
- Users can write their own permitted database rows directly through the Data API; the database enforces ownership/constraints, not provenance of self-authored records. Application-generated citations are attached server-side from retrieved evidence. They must not be treated as cryptographically attested evidence.
- Document deletion preserves historical excerpts in chats by design. To remove those copies, delete the corresponding conversations. There is no account-erasure workflow implemented here.
- Prompt instructions reduce unsupported answers and prompt injection, but cannot prove that a model follows them. Sources show model input, not sentence-level entailment. No model tools/network access are enabled.
- No strict nonce-based Content Security Policy is added; Next.js inline scripts require a deliberate compatible policy. Frame denial and MIME/referrer headers provide narrower protections. Do not claim full production hardening.
- Next.js/npm audit should be rerun before each release; a clean audit is point-in-time evidence, not a permanent guarantee.

The recorded Phase 13 production audit (`npm audit --omit=dev`) reported zero advisories after the approved Next.js 15.5.27 patch and scoped PostCSS 8.5.29 override. Its full audit retained five high-severity dependency entries in the development ESLint/fast-glob/micromatch chain, stemming from [braces stack-exhaustion with deeply nested patterns](https://github.com/advisories/GHSA-vfj7-8cjw-p6xm). This describes that audit's dependency tree, not the current registry's patch availability. These tools consume trusted repository patterns, not uploaded PDFs. No forced framework downgrade/major upgrade was performed to silence that report. Restrict build inputs to trusted code and reassess advisories before release.

## Supabase advisor status

The permission review removed both public/client execution warnings for the helper. The remaining finding is [disabled leaked-password protection](https://supabase.com/docs/guides/auth/password-security#password-strength-and-leaked-password-protection). It has not been enabled: do not upgrade the Free project or enable paid Auth features to clear a warning. Use strong unique passwords and protect the project account; review supported Free security settings deliberately.

Current subscription was verified as `free` / `tier_free`. No project plan, compute, add-on, SMTP service or paid feature was changed.

## Secret handling and release hygiene

Before publishing, run `git check-ignore .env.local` and `git ls-files -- .env.local` (the latter must be empty). Review staged files without printing actual keys. Exclude `.setup-cache/`, PDFs, recordings with private content, session exports, tokens and environment files. Only `.env.example` is intended for Git. Never paste secrets into this project's documentation or a support conversation.

Server-local Ollama must remain bound to loopback. Disable cloud features in its separate process; do not expose port 11434, use a tunnel, add a remote origin or loosen the model guard for convenience.

## Real-user acceptance

The owner boundaries have automated/offline and deployed database checks. The separate two-real-Supabase-user browser check remains pending at the user's request because a second confirmed account is unavailable. Follow [the manual test plan](testing.md) before asserting public multi-user release readiness.
