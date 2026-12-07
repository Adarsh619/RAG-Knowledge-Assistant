import "server-only";
import { createHmac, timingSafeEqual } from "node:crypto";
import type { RagSource, RagSummary } from "../../types/rag.ts";
import type { GenerationPrompt } from "../../types/chat.ts";

// Browser-generated turns round-trip through the client between "prepare" and "complete".
// The server signs what it decided (IDs, sources, summary) so the browser can only add
// the answer text; it cannot change sources, attempts or another conversation's turn.
export interface TurnTokenPayload {
  conversationId: string;
  requestId: string;
  attemptId: string;
  sources: RagSource[];
  rag: RagSummary;
  /** Kept so the server can generate itself when the visitor's own GPU quota is used up. */
  prompt: GenerationPrompt;
  expiresAt: number;
}

export const TURN_TOKEN_TTL_MS = 6 * 60 * 1000; // just over the 5-minute reply lease

export class TurnTokenError extends Error {
  status = 400;
}

export function getTurnSigningSecret() {
  const secret = process.env.TURN_SIGNING_SECRET?.trim() ?? "";
  if (secret.length < 32)
    throw new TurnTokenError("TURN_SIGNING_SECRET must be set to at least 32 random characters on the server.");
  return secret;
}

const mac = (body: string, secret: string) => createHmac("sha256", secret).update(body).digest("base64url");

export function signTurnToken(payload: Omit<TurnTokenPayload, "expiresAt">, secret = getTurnSigningSecret(), now = Date.now()) {
  const body = Buffer.from(JSON.stringify({ ...payload, expiresAt: now + TURN_TOKEN_TTL_MS })).toString("base64url");
  return `${body}.${mac(body, secret)}`;
}

export function verifyTurnToken(token: unknown, conversationId: string, secret = getTurnSigningSecret(), now = Date.now()): TurnTokenPayload {
  const invalid = () => new TurnTokenError("This reply can no longer be saved. Refresh the conversation and retry.");
  if (typeof token !== "string" || token.length > 32768) throw invalid();
  const [body, signature, extra] = token.split(".");
  if (!body || !signature || extra !== undefined) throw invalid();
  const expected = Buffer.from(mac(body, secret));
  const given = Buffer.from(signature);
  if (expected.length !== given.length || !timingSafeEqual(expected, given)) throw invalid();
  let payload: TurnTokenPayload;
  try { payload = JSON.parse(Buffer.from(body, "base64url").toString("utf8")); }
  catch { throw invalid(); }
  if (payload?.conversationId !== conversationId || !Number.isFinite(payload.expiresAt) || payload.expiresAt < now)
    throw invalid();
  return payload;
}
