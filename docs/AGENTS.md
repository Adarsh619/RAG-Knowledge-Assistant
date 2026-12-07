# Agents

[Documentation index](README.md) · [Pipelines](pipelines.md) · [Architecture](architecture.md)

## AI agents in the app: none

Groundwork is a fixed RAG pipeline, not an agent. The model never chooses tools, never calls other models and never decides what to retrieve. The code decides every step.

## Routing (chat modes)

| Mode | Steps |
| --- | --- |
| Documents | Embed question (MiniLM) → owner-only top-5 search (similarity ≥ 0.30) → if nothing usable: "not enough evidence" (no model call) → else grounded prompt → generate → sources from retrieval |
| General AI | No retrieval → general prompt → generate → no sources |
| Auto | Documents path; only when retrieval *succeeds but is insufficient*, fall back to General. Errors stay errors |

## Generation chain and fallbacks (live, `LOCAL_RUNTIME=zerogpu`)

1. Visitor's browser → ZeroGPU Space, anonymous (visitor's ~3 runs/day).
2. Server → same Space with `HF_TOKEN` (owner's 5 GPU-min/day), streamed.
3. Documents: Evidence answer (exact passages, no model). General: 503 "try later".

Other runtimes for local work: `ollama`, `embedded`, `evidence`, plus `LLM_MODE=mock`.

## Prompts

- **Documents:** `src/lib/rag/` — question and passages are marked as untrusted data; answer only from the passages; say when they are insufficient. Byte budgets: 6,000 context / 7,000 total.
- **General:** `GENERAL_SYSTEM_PROMPT` in `src/lib/ai/general.ts` — no claims about documents or browsing; no personalised medical, legal or financial advice.

## Guardrails

- Model is tool-less, has no network or secrets; output rendered as safe markdown (React elements, never raw HTML).
- Citations come from retrieval, never model text; the browser cannot change them (HMAC-signed turn).
- Output ≤ 384 new tokens; saved answer ≤ 12,000 chars; `<think>` tags rejected.
- UI labels every answer's origin and notes "AI answers can be wrong".

## Quality measures

Offline tests (`npm test`, 251) cover retrieval thresholds, abstention, mode dispatch, citation integrity, token signing and fallbacks. There is no automatic answer-quality benchmark yet; answers are spot-checked live (see [testing](testing.md)).

## Coding agents

Rules for AI coding assistants working on this repo are in [CLAUDE.md](../CLAUDE.md). Human workflow: [feature development](FEATURE_DEVELOPMENT.md).
