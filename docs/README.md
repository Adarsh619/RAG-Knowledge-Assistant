# Documentation index

Start with the root [README](../README.md), then [PRD](PRD.md) for what and why, and [Architecture](architecture.md) for how. Run all commands from the repository root.

**Live:** https://groundwork-rag-sooty.vercel.app

## Plan and product

| Guide | Purpose |
| --- | --- |
| [PRD](PRD.md) | Problem, users, goals, non-goals, success numbers, constraints |
| [Implementation history](IMPLEMENTATION.md) | Phases with dates, changes from the plan, lessons learned |
| [User guide](user-guide.md) | Upload, process, chat modes, evidence, saved chats |

## Build

| Guide | Purpose |
| --- | --- |
| [Setup](setup.md) | Local install and run (Ollama, embedded or ZeroGPU) |
| [Configuration](configuration.md) | Environment variables and safeguards |
| [Architecture](architecture.md) | Live deployment shape, runtimes, data flow, design decisions |
| [Pipeline walkthrough](pipelines.md) | Extraction through generation, citations, saved turns |
| [API](API.md) | Every endpoint, the ZeroGPU prepare → complete protocol, streaming, status codes |
| [Database](DATABASE.md) | Tables, RPCs, RLS, free-tier sizing, retention, rebuild/backup |
| [Supabase setup](supabase-setup.md) | Auth callback, private bucket, ordered migrations |
| [Integrations](INTEGRATIONS.md) | Vercel, Supabase, HF ZeroGPU, UptimeRobot, GitHub: limits and failures |
| [Agents](AGENTS.md) | Chat-mode routing, generation fallback chain, prompts, guardrails |
| [MCP](MCP.md) | Not used by the app; dev-time only |
| [Feature development](FEATURE_DEVELOPMENT.md) | Workflow, where changes go, definition of done |
| [Project structure](project-structure.md) | Source folders |

## Launch and maintain

| Guide | Purpose |
| --- | --- |
| [Deploy](DEPLOY.md) | Free Vercel + Supabase + ZeroGPU deployment, UptimeRobot, weekly check |
| [Security](security.md) | Auth, controls, secrets inventory, supply chain, privacy and AI disclosure |
| [Testing](testing.md) | Test suites, live QA checklist, quota caveats, two-user plan |
| [Debugging](DEBUGGING.md) | First checks, symptom → cause → fix, reproducing locally |
| [Limitations](limitations.md) | Current constraints and planned improvements |
| [Release strategy](release.md) | Release history and checklist |

## Design and history

| Guide | Purpose |
| --- | --- |
| [Workspace UI guide](ui-ux.md) | Design direction, tokens, December 2026 additions |
| [Final UI report](final-ui-ux.md) | October UI refinement and validation |
| [Phase 13 record](phase-13.md) | Historical hardening and audit evidence |
| [Portfolio](portfolio.md) | Project description and skills |
| [Screenshots](screenshots/README.md) | Capture provenance and privacy review |

Coding-agent rules: [CLAUDE.md](../CLAUDE.md). Documentation reconciled with the code on **2026-12-08**.
