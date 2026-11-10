import "server-only";
import type { LlmProvider } from "../../../types/chat.ts";
import { LocalLlmError } from "../local-config.ts";

// The visitor's browser calls the free ZeroGPU Space (space/app.py) with the prompt the
// server prepared, so each visitor uses their own GPU quota. The server never generates.
export const zerogpuProvider: LlmProvider = {
  mode: "local",
  enabled: true,
  deferred: true,
  async reply() {
    throw new LocalLlmError("Answers for this deployment are generated in the browser.", 409);
  },
};
