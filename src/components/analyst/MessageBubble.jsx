import React from "react";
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

// Shows only the summarized answer. Anything the agent appends after a
// detail heading is dropped, so the user sees one clean result.
function AssistantContent({ content }) {
  const cut = content.search(/^#{1,6}\s*(the numbers|sources?)\s*$/im);
  const main = cut === -1 ? content : content.slice(0, cut).trim();
  return <ReactMarkdown components={markdownComponents}>{main}</ReactMarkdown>;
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
        {message.content && (
          isUser
            ? <p className="whitespace-pre-wrap text-sm leading-relaxed">{message.content}</p>
            : <AssistantContent content={message.content} />
        )}
      </div>
    </div>
  );
}