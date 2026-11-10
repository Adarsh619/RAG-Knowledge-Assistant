import type { RagSource, RagSummary } from "./rag.ts";

export type LlmMode = "mock" | "local" | "openai";
export type ChatMode = "documents" | "general" | "auto";

export const MAX_MESSAGE_LENGTH = 4000;

export interface ChatMessage {
  id: string;
  role: "user" | "assistant";
  content: string;
  mode?: LlmMode;
  rag?: RagSummary;
  sources?: RagSource[];
}

export interface ChatRequest {
  message: string;
  chatMode?: ChatMode;
  documentId?: string | null;
}

export interface ChatResponse {
  mode: LlmMode;
  message: { role: "assistant"; content: string };
  rag?: RagSummary;
  sources: RagSource[];
  /** Server-internal: set when generation is deferred to the browser (zerogpu runtime). */
  deferred?: GenerationPrompt;
}

export interface GenerationPrompt {
  system: string;
  user: string;
}

/** Returned instead of a saved turn when the browser must generate the answer. */
export interface GenerationRequest {
  stage: "generate";
  prompt: GenerationPrompt;
  token: string;
}

export interface ChatErrorResponse {
  error: string;
}

export interface LlmProvider {
  mode: LlmMode;
  enabled: boolean;
  /** No generator: document questions are answered with retrieved evidence only. */
  evidenceOnly?: boolean;
  /** Generation happens in the visitor's browser: return the prompt instead of an answer. */
  deferred?: boolean;
  reply(message: string, options?: LlmReplyOptions): Promise<string>;
}

export interface LlmReplyOptions {
  system: string;
  signal?: AbortSignal;
  /** Receives text as it is generated. Providers that cannot stream simply never call it. */
  onText?: (text: string) => void;
}

/** One line of an application/x-ndjson conversation turn stream. */
export type TurnStreamEvent<T> =
  | { type: "delta"; text: string }
  | { type: "done"; data: T }
  | { type: "error"; status: number; error: string };
