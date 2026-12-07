// Small markdown subset for model answers: bold, italic, inline code, headings, lists,
// fenced code and rules. It returns plain data; the chat builds React elements from it, so
// model text is never injected as HTML.
// shortcut: no tables, links or nested emphasis; switch to a full parser if answers need them.
export type Inline = { type: "text" | "strong" | "em" | "code"; text: string };
export type ListItem = { marker: string; depth: number; inline: Inline[] };
export type Block =
  | { type: "p"; lines: Inline[][] }
  | { type: "h"; inline: Inline[] }
  | { type: "list"; items: ListItem[] }
  | { type: "code"; text: string }
  | { type: "hr" };

const INLINE = /(`[^`\n]+`|\*\*[^*\n]+\*\*|\*[^*\s\n][^*\n]*\*)/g;

export function parseInline(text: string): Inline[] {
  const out: Inline[] = [];
  let last = 0;
  for (const match of text.matchAll(INLINE)) {
    const token = match[0];
    if (match.index > last) out.push({ type: "text", text: text.slice(last, match.index) });
    if (token.startsWith("`")) out.push({ type: "code", text: token.slice(1, -1) });
    else if (token.startsWith("**")) out.push({ type: "strong", text: token.slice(2, -2) });
    else out.push({ type: "em", text: token.slice(1, -1) });
    last = match.index + token.length;
  }
  if (last < text.length) out.push({ type: "text", text: text.slice(last) });
  return out;
}

export function parseMarkdown(text: string): Block[] {
  const blocks: Block[] = [];
  const lines = text.replace(/\r\n?/g, "\n").split("\n");
  for (let i = 0; i < lines.length; i++) {
    const line = lines[i];
    const fence = line.match(/^\s*```/);
    if (fence) {
      const body: string[] = [];
      while (++i < lines.length && !/^\s*```/.test(lines[i])) body.push(lines[i]);
      blocks.push({ type: "code", text: body.join("\n") });
      continue;
    }
    if (!line.trim()) continue;
    if (/^\s*([-*_])\s*\1\s*\1[\s\-*_]*$/.test(line)) { blocks.push({ type: "hr" }); continue; }
    const heading = line.match(/^\s*#{1,6}\s+(.*)$/);
    if (heading) { blocks.push({ type: "h", inline: parseInline(heading[1]) }); continue; }
    const item = line.match(/^(\s*)([-*+]|\d+[.)])\s+(.*)$/);
    if (item) {
      const previous = blocks.at(-1);
      const list = previous?.type === "list" ? previous : { type: "list" as const, items: [] };
      if (list !== previous) blocks.push(list);
      list.items.push({
        marker: /\d/.test(item[2]) ? item[2] : "•",
        depth: Math.min(4, Math.floor(item[1].replace(/\t/g, "  ").length / 2)),
        inline: parseInline(item[3]),
      });
      continue;
    }
    // Consecutive plain lines form one paragraph with line breaks kept.
    const previous = blocks.at(-1);
    const continues = previous?.type === "p" && i > 0 && lines[i - 1].trim() && !/^\s*([-*+]|\d+[.)])\s+/.test(lines[i - 1]);
    if (continues) previous.lines.push(parseInline(line.trim()));
    else blocks.push({ type: "p", lines: [parseInline(line.trim())] });
  }
  return blocks;
}
