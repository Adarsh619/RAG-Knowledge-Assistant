import assert from "node:assert/strict";
import test from "node:test";
import { parseInline, parseMarkdown } from "../src/lib/ui/markdown.ts";

test("Inline bold, italic and code become typed parts; other text is untouched", () => {
  assert.deepEqual(parseInline("Use **REST APIs** with `GET` and *care* in snake_case_names."), [
    { type: "text", text: "Use " }, { type: "strong", text: "REST APIs" }, { type: "text", text: " with " },
    { type: "code", text: "GET" }, { type: "text", text: " and " }, { type: "em", text: "care" },
    { type: "text", text: " in snake_case_names." },
  ]);
  assert.deepEqual(parseInline("2 * 3 * 4 and a lone ** stay text"), [{ type: "text", text: "2 * 3 * 4 and a lone ** stay text" }]);
  assert.deepEqual(parseInline("<script>alert(1)</script>"), [{ type: "text", text: "<script>alert(1)</script>" }]);
});

test("Numbered items with nested bullets keep their numbers and depth in one list", () => {
  const blocks = parseMarkdown("Types of APIs:\n\n1. **By Access**:\n   - **Public APIs**: open to anyone.\n   - Private APIs\n2. By Protocol\n\nDone.");
  assert.deepEqual(blocks.map(block => block.type), ["p", "list", "p"]);
  assert.deepEqual(blocks[1].items.map(item => [item.marker, item.depth]), [["1.", 0], ["•", 1], ["•", 1], ["2.", 0]]);
  assert.deepEqual(blocks[1].items[1].inline[0], { type: "strong", text: "Public APIs" });
});

test("Headings, rules, fenced code and multi-line paragraphs", () => {
  const blocks = parseMarkdown("### Summary\nLine one\nline two\n\n---\n```\nconst x = **1**;\n```\n");
  assert.deepEqual(blocks.map(block => block.type), ["h", "p", "hr", "code"]);
  assert.equal(blocks[1].lines.length, 2, "single newlines stay as line breaks");
  assert.equal(blocks[3].text, "const x = **1**;", "code is not formatted");
  assert.deepEqual(parseMarkdown("```\nunterminated stream"), [{ type: "code", text: "unterminated stream" }]);
  assert.deepEqual(parseMarkdown(""), []);
});
