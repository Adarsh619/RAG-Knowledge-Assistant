# MCP (Model Context Protocol)

[Documentation index](README.md) · [Integrations](INTEGRATIONS.md)

## Used by the app: no

Groundwork does not use or expose MCP. The answering model has **no tools**, no network access and no secrets: it only receives a system prompt, the question and retrieved passages, and returns text. This is deliberate — a tool-less model limits what a prompt-injection hidden in an uploaded PDF could do.

## Used while developing: yes (developer machine only)

The owner builds the project with Claude Code, which connects to MCP servers on the developer's machine:

| Server | Used for | Trust rules |
| --- | --- | --- |
| Notion | Project Docs, Security and AI Legal checklists (rows with Project = Groundwork) | Writes only checklist status/notes; never secret values |
| Browser preview | Checking the local dev server and the live site | Local test accounts only; no real passwords typed by the agent |
| Supabase | Reading project settings/advisors when needed | Read-only by default; schema changes go through reviewed SQL files in `supabase/` |

None of these connections, tokens or settings are part of the deployed app or this repository. Coding-agent rules live in [CLAUDE.md](../CLAUDE.md).

## If MCP is added to the app later

1. Keep the answering model tool-less for document Q&A; add tools only to a separate, clearly labelled mode.
2. Run MCP servers server-side only; their credentials are server env vars, never `NEXT_PUBLIC_`.
3. Allow-list tools and arguments; treat every tool result as untrusted data, like PDF text.
4. Never let a tool read another user's data: pass the owner from the session, never from the model.
5. Add per-user limits, logging without private content, and offline tests with fake servers.
6. Update [INTEGRATIONS](INTEGRATIONS.md), the terms page and the AI Legal checklist.
