import "server-only";
import { getLlmMode, getLlmProvider } from "./provider.ts";
import { OPENAI_DISABLED_MESSAGE } from "./providers/openai.ts";
import { LocalLlmError } from "./local-config.ts";
import { MAX_MESSAGE_LENGTH } from "../../types/chat.ts";
import type { ChatErrorResponse, ChatResponse } from "../../types/chat.ts";
import type { SearchContext } from "../retrieval/search-handler.ts";
import { InputError, isSameOrigin, readLimitedBody } from "../storage/document-handler.ts";
import { EmbeddingError } from "../embeddings/embed-chunks.ts";
import { RetrievalError } from "../retrieval/repository.ts";
import { parseSearchInput } from "../retrieval/input.ts";
import { RAG_LIMITS } from "../rag/config.ts";
import { answerFromDocuments } from "../rag/answer.ts";
import { answerGenerally } from "./general.ts";
import type { ChatMode } from "../../types/chat.ts";

function errorResponse(error: string, status: number) {
  return Response.json({ error } satisfies ChatErrorResponse, {
    status, headers: { "Cache-Control": "private, no-store" },
  });
}

/** Shared by stateless chat and persisted turns; validate before saving a question. */
export function validateChatInput(body: unknown) {
  if (!body || typeof body !== "object" || Array.isArray(body))
    throw new InputError("A message must be provided as text.", 400);
  const input = body as Record<string, unknown>;
  if (Object.keys(input).some((key) => !["message", "documentId", "chatMode"].includes(key)))
    throw new InputError("Unsupported chat field.", 400);
  if (typeof input.message !== "string" || !input.message.trim())
    throw new InputError("Enter a message before sending.", 400);
  const message = input.message.trim();
  if (message.length > MAX_MESSAGE_LENGTH)
    throw new InputError(`Keep messages to ${MAX_MESSAGE_LENGTH} characters or fewer.`, 400);
  const mode = getLlmMode();
  if (!mode) throw new LocalLlmError("Unsupported LLM_MODE. Set LLM_MODE=mock and restart the server.");
  const provider = getLlmProvider();
  if (!provider.enabled) throw new LocalLlmError(OPENAI_DISABLED_MESSAGE);
  const chatMode = input.chatMode ?? "documents";
  if (!["documents", "general", "auto"].includes(chatMode as string))
    throw new InputError("Select a valid chat mode.", 400);
  // Validate scope even when general mode will not retrieve it. Persistence still checks ownership.
  const search = mode === "local" ? parseSearchInput({
    question: message, documentId: input.documentId,
    topK: RAG_LIMITS.topK, minSimilarity: RAG_LIMITS.minSimilarity,
  }) : null;
  if (!search && input.documentId !== undefined && input.documentId !== null)
    throw new InputError("Document scope is available only in local RAG mode.", 400);
  return { message, mode, provider, search, chatMode: chatMode as ChatMode };
}

export async function handleChatRequest(
  request: Request,
  context: SearchContext | null,
  runRag = answerFromDocuments,
  runGeneral = answerGenerally,
  onText?: (text: string) => void,
) {
  if (!context) return errorResponse("Sign in to use chat.", 401);
  if (!isSameOrigin(request)) return errorResponse("Cross-site chat is not allowed.", 403);
  if (request.headers.get("content-type")?.split(";")[0].trim() !== "application/json")
    return errorResponse("Send the message as JSON.", 415);
  try {
    const bytes = await readLimitedBody(request, 24576);
    let body: unknown;
    try { body = JSON.parse(new TextDecoder().decode(bytes)); }
    catch { throw new InputError("Send a valid JSON body containing a message.", 400); }
    const { message, mode, provider, search, chatMode } = validateChatInput(body);
    if (mode === "local") {
      const documentResult = chatMode !== "general" && search
        ? await runRag(search, context, { provider, signal: request.signal, onText }) : null;
      // Auto falls back only on a successful, explicitly insufficient retrieval result.
      // Auth, retrieval, embedding or runtime errors never trigger a fallback. Without a
      // generator (evidence-only) there is nothing to fall back to, so the result stands.
      const result = documentResult && !(chatMode === "auto" && !provider.evidenceOnly &&
        documentResult.rag.status === "insufficient_context")
        ? { ...documentResult, rag: { ...documentResult.rag, chatMode } }
        : await runGeneral(message, provider, chatMode, request.signal, onText);
      return Response.json({
        mode, message: { role: "assistant", content: result.content }, rag: result.rag, sources: result.sources,
        ...("deferred" in result && result.deferred ? { deferred: result.deferred } : {}),
      } satisfies ChatResponse, { headers: { "Cache-Control": "private, no-store" } });
    }
    // Mock mode deliberately performs no retrieval, embedding or inference.
    const content = await provider.reply(message);
    return Response.json({
      mode: provider.mode, message: { role: "assistant", content }, sources: [],
    } satisfies ChatResponse, { headers: { "Cache-Control": "private, no-store" } });
  } catch (cause) {
    if (cause instanceof InputError)
      return errorResponse(cause.status === 413 ? "The chat request is too large." : cause.message, cause.status);
    if (cause instanceof LocalLlmError || cause instanceof EmbeddingError)
      return errorResponse(cause.message, cause.status);
    if (cause instanceof RetrievalError) return errorResponse(cause.message, 503);
    if (request.signal.aborted) return errorResponse("The local chat request was cancelled.", 504);
    return errorResponse("The local response could not be created. Please try again.", 500);
  }
}
