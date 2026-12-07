# Feature development

[Documentation index](README.md) · [Project structure](project-structure.md) · [Testing](testing.md)

## Workflow

1. **Plan.** Write the goal, the files it touches, and how it stays $0. Check [PRD](PRD.md) non-goals.
2. **Reuse.** Look for an existing helper first (`src/lib/**`, `src/components/**`). Add a dependency only when a few lines will not do.
3. **Build** on a branch (currently `feat/embedded-llm`), in small steps.
4. **Test.** Add or update an offline test in `scripts/check-*.mjs` (fakes only; no network, no real model). Run:
   ```bash
   npm run typecheck
   npm run lint
   npm test
   ```
   Stop the dev server, then `npm run build` for changes that affect bundling.
5. **Check in the browser** with `npm run dev` (light and dark theme, phone width).
6. **Docs.** Update the matching doc in `docs/` and `CLAUDE.md` if commands, env vars or design rules change. Update the Notion checklists.
7. **Release.** Commit (owner approves each commit and push), push the branch, fast-forward `main`, push `main` → Vercel deploys. Check `/api/health` and one real question.

## Where each kind of change goes

| Change | Place |
| --- | --- |
| Page or layout | `src/app/(auth)` (public) or `src/app/(protected)` (signed-in) |
| API route | `src/app/api/**/route.ts`, thin; logic in `src/lib/**` handlers |
| RAG logic (chunking, prompt, retrieval) | `src/lib/rag`, `src/lib/retrieval`, `src/lib/embeddings` |
| AI runtime/provider | `src/lib/ai/providers/*`, selected in `src/lib/ai/provider.ts` |
| Saved turns, streaming | `src/lib/conversations` |
| UI component | `src/components/**`; theme tokens and dark overrides in `src/app/globals.css` |
| Database change | New SQL file in `supabase/migrations/` (never edit applied ones) + [DATABASE](DATABASE.md) |
| Space (GPU) change | `space/` and the HF web editor, kept in sync |
| New env var | `.env.example`, [configuration](configuration.md), `CLAUDE.md`, Vercel |

## Rules that keep it working

- Strictly zero cost; no paid API or card-required plan.
- Ownership from the session only; RLS on every table; never the service-role key.
- Citations from retrieval only; model output rendered via `parseMarkdown`, never `dangerouslySetInnerHTML`.
- Pin model revisions and exact package versions; nothing downloads at runtime.
- Secrets are server-only, never `NEXT_PUBLIC_`, never in Git or docs.
- Vercel functions stay < 250 MB (`next.config.ts` tracing lists); long work ≤ 300 s.
- Style: compact code, comments only for *why*, curly apostrophes (’) in JSX text.

## Definition of done

- Typecheck, lint and all tests pass; new logic has a test.
- Works in the browser (light/dark, phone width, keyboard).
- Docs, `.env.example` and checklists updated.
- No secrets or personal data in the diff.
- Owner approved the commit; live site checked after merge to `main`.
