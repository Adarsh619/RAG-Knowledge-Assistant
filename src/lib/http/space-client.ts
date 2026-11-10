import type { GenerationPrompt } from "@/types/chat";

// Minimal client for the Gradio HTTP API of the ZeroGPU Space (space/app.py). Calling it
// from the browser means each visitor uses their own daily GPU quota.
export function spaceOrigin(space: string) {
  if (!/^[\w.-]+\/[\w.-]+$/.test(space)) throw new Error("Invalid generation Space name.");
  return `https://${space.toLowerCase().replace(/[._]/g, "-").replace("/", "-")}.hf.space`;
}

export async function generateOnSpace(
  space: string, prompt: GenerationPrompt, onText: (delta: string) => void, signal: AbortSignal,
): Promise<string> {
  const origin = spaceOrigin(space);
  const start = await fetch(`${origin}/gradio_api/call/generate`, {
    method: "POST", headers: { "Content-Type": "application/json" }, signal,
    body: JSON.stringify({ data: [prompt.system, prompt.user] }),
  });
  const { event_id: eventId } = await start.json() as { event_id?: string };
  if (!start.ok || !eventId) throw new Error("The answer generator did not accept the request.");
  const stream = await fetch(`${origin}/gradio_api/call/generate/${encodeURIComponent(eventId)}`, { signal });
  if (!stream.ok || !stream.body) throw new Error("The answer generator is unavailable.");
  // Server-sent events: "event: generating|complete|error" followed by "data: [<full text so far>]".
  const reader = stream.body.pipeThrough(new TextDecoderStream()).getReader();
  let buffered = "", event = "", text = "";
  for (;;) {
    const { value, done } = await reader.read();
    buffered += value ?? "";
    const lines = buffered.split("\n");
    buffered = done ? "" : lines.pop() ?? "";
    for (const line of lines) {
      if (line.startsWith("event:")) event = line.slice(6).trim();
      else if (line.startsWith("data:")) {
        if (event === "error") throw new Error("The answer generator reported an error (busy or out of quota).");
        if (event !== "generating" && event !== "complete") continue;
        let data: unknown;
        try { data = JSON.parse(line.slice(5)); } catch { continue; }
        const latest = Array.isArray(data) && typeof data[0] === "string" ? data[0] : null;
        if (latest === null) continue;
        if (latest.startsWith(text)) onText(latest.slice(text.length));
        text = latest;
        if (event === "complete") return text;
      }
    }
    if (done) throw new Error("The answer stream ended before completing.");
  }
}
