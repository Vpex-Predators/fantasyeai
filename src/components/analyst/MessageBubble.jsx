import React, { useState } from "react";
import { ChevronDown, ChevronRight, Wrench } from "lucide-react";
import ReactMarkdown from "react-markdown";

const statusLabels = {
  pending: "Pending", running: "Running", in_progress: "In progress",
  completed: "Completed", success: "Success", failed: "Failed", error: "Error",
};

function ToolCallDisplay({ toolCall }) {
  const [expanded, setExpanded] = useState(false);
  const rawStatus = (toolCall.status || "").toLowerCase();
  let failed = ["failed", "error"].includes(rawStatus);
  const success = ["success", "completed"].includes(rawStatus);

  let parsedResults = toolCall.results;
  if (typeof parsedResults === "string") {
    try { parsedResults = JSON.parse(parsedResults); } catch { /* keep raw string */ }
  }
  if (parsedResults && typeof parsedResults === "object" && parsedResults.success === false) failed = true;

  let args = toolCall.arguments_string;
  try { args = JSON.parse(args); } catch { /* keep raw string */ }

  return (
    <div className="rounded-xl border border-border bg-muted/60">
      <button
        onClick={() => setExpanded(!expanded)}
        className="no-callout flex min-h-[44px] w-full items-center gap-1.5 px-3 py-2 text-left text-sm font-medium text-muted-foreground"
      >
        {expanded ? <ChevronDown className="h-3.5 w-3.5" /> : <ChevronRight className="h-3.5 w-3.5" />}
        <Wrench className="h-3.5 w-3.5" />
        <span className="capitalize">{(toolCall.name || "").replace(/_/g, " ")}</span>
        <span className={failed ? "text-red-500" : success ? "text-emerald-600" : "text-muted-foreground"}>
          {success && !failed ? "· done" : failed ? "· failed" : "· running"}
        </span>
      </button>
      {expanded && (
        <div className="space-y-2 border-t border-border px-3 py-2 font-mono text-sm text-muted-foreground">
          <div>
            <span className="font-semibold">Args:</span>{" "}
            <span className="break-all">{typeof args === "string" ? args : JSON.stringify(args, null, 2)}</span>
          </div>
          <div>
            <span className="font-semibold">Result:</span>{" "}
            <span className="break-all">{typeof parsedResults === "string" ? parsedResults : JSON.stringify(parsedResults, null, 2)}</span>
          </div>
        </div>
      )}
    </div>
  );
}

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
  table: ({ children }) => (
    <div className="my-2 overflow-x-auto">
      <table className="w-full border-collapse text-sm">{children}</table>
    </div>
  ),
  th: ({ children }) => <th className="border-b border-border px-2 py-1 text-left font-semibold">{children}</th>,
  td: ({ children }) => <td className="border-b border-border/60 px-2 py-1">{children}</td>,
  code: ({ children }) => <code className="rounded bg-muted px-1 py-0.5 font-mono text-sm">{children}</code>,
};

// Splits an analyst reply into the brief answer plus its collapsible
// "Sources" and "The numbers" sections (the agent writes these as headings).
function AssistantContent({ content }) {
  const [openSection, setOpenSection] = useState(null);

  const markers = [];
  const numbersMatch = content.match(/^#{1,6}\s*the numbers\s*$/im);
  const sourcesMatch = content.match(/^#{1,6}\s*sources?\s*$/im);
  if (numbersMatch) markers.push({ key: "numbers", index: numbersMatch.index });
  if (sourcesMatch) markers.push({ key: "sources", index: sourcesMatch.index });
  markers.sort((a, b) => a.index - b.index);

  const main = markers.length ? content.slice(0, markers[0].index).trim() : content;
  const sectionText = key => {
    const start = markers.findIndex(m => m.key === key);
    if (start === -1) return "";
    const end = start + 1 < markers.length ? markers[start + 1].index : content.length;
    return content.slice(markers[start].index, end).trim();
  };

  return (
    <div>
      <ReactMarkdown components={markdownComponents}>{main}</ReactMarkdown>
      {markers.length > 0 && (
        <div className="mt-3 flex flex-wrap gap-2">
          {markers.map(m => (
            <button
              key={m.key}
              onClick={() => setOpenSection(openSection === m.key ? null : m.key)}
              className="no-callout flex min-h-[44px] items-center gap-1 rounded-full border border-border bg-muted px-3.5 text-sm font-medium text-muted-foreground transition-colors hover:border-emerald-500/40 hover:text-emerald-600 active:bg-accent"
            >
              {openSection === m.key ? <ChevronDown className="h-3 w-3" /> : <ChevronRight className="h-3 w-3" />}
              {m.key === "sources" ? "Sources" : "The numbers"}
            </button>
          ))}
        </div>
      )}
      {openSection && (
        <div className="mt-2 animate-fade-up rounded-xl border border-border bg-muted/60 px-3 py-2.5 text-muted-foreground">
          <ReactMarkdown components={markdownComponents}>{sectionText(openSection)}</ReactMarkdown>
        </div>
      )}
    </div>
  );
}

export default function MessageBubble({ message }) {
  const [showWork, setShowWork] = useState(false);
  const isUser = message.role === "user";
  const hasTools = message.tool_calls?.length > 0;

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

        {hasTools && !isUser && (
          <div className="mt-2">
            <button
              onClick={() => setShowWork(!showWork)}
              className="no-callout flex items-center gap-1 text-sm font-medium text-muted-foreground hover:text-foreground"
            >
              {showWork ? <ChevronDown className="h-3 w-3" /> : <ChevronRight className="h-3 w-3" />}
              {showWork ? "Hide work" : "Show work"}
            </button>
            {showWork && (
              <div className="mt-2 flex flex-col gap-1.5">
                {message.tool_calls.map((toolCall, i) => (
                  <ToolCallDisplay key={i} toolCall={toolCall} />
                ))}
              </div>
            )}
          </div>
        )}
      </div>
    </div>
  );
}