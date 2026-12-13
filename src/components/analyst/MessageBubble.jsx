import React, { useEffect, useRef, useState } from "react";
import ReactMarkdown from "react-markdown";

// Readable answer typography — plain paragraphs and a short bullet list.
const markdownComponents = {
  p: ({ children }) => <p className="mb-2 text-sm leading-relaxed last:mb-0">{children}</p>,
  ul: ({ children }) => <ul className="mb-2 flex list-none flex-col gap-2 last:mb-0">{children}</ul>,
  ol: ({ children }) => <ol className="mb-2 flex list-none flex-col gap-2 last:mb-0">{children}</ol>,
  li: ({ children }) => (
    <li className="relative pl-4 text-sm leading-relaxed">
      <span aria-hidden="true" className="absolute left-0 top-[0.5em] h-1.5 w-1.5 rounded-full bg-emerald-500" />
      {children}
    </li>
  ),
  strong: ({ children }) => <strong className="font-semibold text-foreground">{children}</strong>,
  h1: ({ children }) => <h3 className="mb-1 font-heading text-sm font-semibold">{children}</h3>,
  h2: ({ children }) => <h3 className="mb-1 font-heading text-sm font-semibold">{children}</h3>,
  h3: ({ children }) => <h3 className="mb-1 font-heading text-sm font-semibold">{children}</h3>,
  a: ({ children, href }) => (
    <a href={href} target="_blank" rel="noreferrer" className="text-emerald-600 underline underline-offset-2">
      {children}
    </a>
  ),
  code: ({ children }) => <code className="rounded bg-muted px-1 py-0.5 font-mono text-sm">{children}</code>,
};

// Shows the summarized answer. Anything the agent writes under a detail
// heading is pulled out: Sources becomes a tap-to-open popup, and the rest
// is never shown.
function AssistantContent({ content }) {
  const [open, setOpen] = useState(false);
  const ref = useRef(null);

  useEffect(() => {
    if (!open) return;
    const onDown = (e) => {
      if (ref.current && !ref.current.contains(e.target)) setOpen(false);
    };
    document.addEventListener("pointerdown", onDown);
    return () => document.removeEventListener("pointerdown", onDown);
  }, [open]);

  const sourcesMatch = content.match(/^#{1,6}\s*sources?\s*$/im);
  const numbersMatch = content.match(/^#{1,6}\s*the numbers\s*$/im);
  const cuts = [sourcesMatch, numbersMatch]
    .filter(Boolean)
    .map(m => m.index)
    .sort((a, b) => a - b);

  const main = content.slice(0, cuts.length ? cuts[0] : content.length).trim();

  let sources = "";
  if (sourcesMatch) {
    const start = sourcesMatch.index;
    const after = cuts.filter(i => i > start);
    const end = after.length ? after[0] : content.length;
    sources = content
      .slice(start, end)
      .replace(/^#{1,6}\s*sources?\s*/i, "")
      .trim();
  }

  return (
    <div>
      <ReactMarkdown components={markdownComponents}>{main}</ReactMarkdown>

      {sources && (
        <div ref={ref} className="relative mt-2">
          <button
            onClick={() => setOpen(o => !o)}
            aria-expanded={open}
            className="no-callout text-sm font-medium text-muted-foreground underline decoration-dotted underline-offset-2 transition-colors hover:text-emerald-600"
          >
            Sources
          </button>
          {open && (
            <div className="absolute bottom-full left-0 z-30 mb-2 w-[min(19rem,calc(100vw-4.5rem))] animate-fade-up rounded-xl border border-border bg-card p-3 shadow-lg">
              <p className="mb-1.5 font-heading text-sm font-semibold text-foreground">Sources</p>
              <div className="text-muted-foreground">
                <ReactMarkdown components={markdownComponents}>{sources}</ReactMarkdown>
              </div>
            </div>
          )}
        </div>
      )}
    </div>
  );
}

export default function MessageBubble({ message }) {
  const isUser = message.role === "user";
  // Tool-only turns and in-flight placeholders have no text — render nothing
  // rather than an empty bubble above the progress ring.
  if (!message.content || !message.content.trim()) return null;

  return (
    <div className={isUser ? "flex justify-end" : "flex justify-start"}>
      <div
        className={
          isUser
            ? "animate-fade-up max-w-[85%] rounded-[18px] rounded-br-[4px] bg-emerald-500 px-3.5 py-2.5 text-white"
            : "animate-fade-up max-w-[92%] rounded-[18px] rounded-bl-[4px] border border-border bg-card px-3.5 py-3 text-foreground shadow-sm"
        }
      >
        {isUser
          ? <p className="whitespace-pre-wrap text-sm leading-relaxed">{message.content}</p>
          : <AssistantContent content={message.content} />}
      </div>
    </div>
  );
}