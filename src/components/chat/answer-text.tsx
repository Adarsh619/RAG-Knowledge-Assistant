import { Fragment } from "react";
import { parseMarkdown, type Inline } from "@/lib/ui/markdown";

function InlineText({ parts }: { parts: Inline[] }) {
  return parts.map((part, index) =>
    part.type === "strong" ? <strong key={index}>{part.text}</strong>
      : part.type === "em" ? <em key={index}>{part.text}</em>
        : part.type === "code" ? <code key={index}>{part.text}</code>
          : <Fragment key={index}>{part.text}</Fragment>);
}

/** Model answers with light formatting. Text only becomes React elements, never HTML. */
export function AnswerText({ text }: { text: string }) {
  return (
    <div className="answer-markdown text-sm leading-6 wrap-anywhere">
      {parseMarkdown(text).map((block, index) => {
        if (block.type === "hr") return <hr key={index} />;
        if (block.type === "code") return <pre key={index}><code>{block.text}</code></pre>;
        if (block.type === "h") return <p key={index} className="font-semibold"><InlineText parts={block.inline} /></p>;
        if (block.type === "list")
          return <ul key={index}>{block.items.map((item, itemIndex) =>
            <li key={itemIndex} style={{ marginLeft: `${item.depth * 1.25}rem` }}>
              <span aria-hidden="true" className="answer-marker">{item.marker}</span>
              <span><InlineText parts={item.inline} /></span>
            </li>)}</ul>;
        return <p key={index}>{block.lines.map((line, lineIndex) =>
          <Fragment key={lineIndex}>{lineIndex > 0 && <br />}<InlineText parts={line} /></Fragment>)}</p>;
      })}
    </div>
  );
}
