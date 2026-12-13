import React, { useCallback, useEffect, useRef, useState } from "react";
import { base44 } from "@/api/base44Client";
import { Calculator, RotateCcw, Send } from "lucide-react";
import AnalystReplies from "@/components/analyst/AnalystReplies";
import ThinkingIndicator from "@/components/analyst/ThinkingIndicator";
import AppNavBar from "@/components/AppNavBar";

const FALLBACK_SUGGESTIONS = [
  "Which of my starters should I shop for a trade right now?",
  "Who on the waiver wire best fixes my weakest position?",
  "Which bench player should I start over my lowest-projected starter?",
];

export default function Analyst() {
  const [conversation, setConversation] = useState(null);
  const [messages, setMessages] = useState([]);
  const [input, setInput] = useState("");
  const [thinking, setThinking] = useState(false);
  const [suggestions, setSuggestions] = useState([]);
  const [loadingSuggestions, setLoadingSuggestions] = useState(true);
  const bottomRef = useRef(null);

  // Fresh, team-tailored questions (re-fetched whenever the chat is reset).
  const loadSuggestions = useCallback(async () => {
    setLoadingSuggestions(true);
    try {
      const res = await base44.functions.invoke("getAnalystSuggestions", {});
      setSuggestions(res.data?.questions?.length ? res.data.questions : FALLBACK_SUGGESTIONS);
    } catch {
      setSuggestions(FALLBACK_SUGGESTIONS);
    } finally {
      setLoadingSuggestions(false);
    }
  }, []);

  useEffect(() => {
    loadSuggestions();
  }, [loadSuggestions]);

  useEffect(() => {
    let cancelled = false;
    (async () => {
      try {
        const conversations = await base44.agents.listConversations({ agent_name: "trade_analyst" });
        if (!cancelled && Array.isArray(conversations) && conversations.length > 0) {
          setConversation(conversations[0]);
          setMessages(conversations[0].messages || []);
        }
      } catch { /* start a fresh conversation on first message */ }
    })();
    return () => { cancelled = true; };
  }, []);

  useEffect(() => {
    if (!conversation) return;
    const unsubscribe = base44.agents.subscribeToConversation(conversation.id, (data) => {
      setMessages(data.messages);
    });
    return unsubscribe;
  }, [conversation?.id]);

  useEffect(() => {
    bottomRef.current?.scrollIntoView({ behavior: "smooth" });
  }, [messages]);

  const handleSend = async (text) => {
    const content = (text ?? input).trim();
    if (!content || thinking) return;
    setInput("");
    setThinking(true);
    try {
      let convo = conversation;
      if (!convo) {
        convo = await base44.agents.createConversation({
          agent_name: "trade_analyst",
          metadata: { name: "Trade & Roster Analysis" },
        });
        setConversation(convo);
      }
      await base44.agents.addMessage(convo, { role: "user", content });
      base44.analytics.track({
        eventName: "analyst_query_sent",
        properties: { length: content.length, content_length: content.length },
      });
    } catch (err) {
      setMessages((prev) => [...prev, {
        role: "assistant",
        content: `Something went wrong sending that message: ${err.message || "unknown error"}`,
      }]);
    } finally {
      setThinking(false);
    }
  };

  // Clear chat and re-tailor the suggested questions to the current roster.
  const handleNewChat = async () => {
    if (thinking) return;
    try {
      const convo = await base44.agents.createConversation({
        agent_name: "trade_analyst",
        metadata: { name: "Trade & Roster Analysis" },
      });
      setConversation(convo);
    } catch { /* next message will create a fresh conversation */ }
    setMessages([]);
    loadSuggestions();
  };

  const waitingForReply =
    thinking || (messages.length > 0 && messages[messages.length - 1].role === "user");

  const showWelcome = messages.length === 0 && !waitingForReply;

  return (
    <div className="flex min-h-screen flex-col bg-background text-foreground">
      <header className="sticky top-0 z-10 border-b border-border bg-card/95 backdrop-blur-xl">
        <div className="mx-auto flex max-w-2xl items-center gap-3 px-4 py-3">
          <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-full bg-emerald-500">
            <Calculator className="h-5 w-5 text-white" />
          </div>
          <div className="min-w-0">
            <h1 className="font-heading text-base font-semibold leading-tight">Trade Analyst</h1>
            <p className="truncate text-sm leading-tight text-muted-foreground">
              Trades, waivers, and start/sit calls
            </p>
          </div>
          <button
            onClick={handleNewChat}
            disabled={thinking}
            className="no-callout ml-auto flex min-h-[44px] shrink-0 items-center gap-1.5 rounded-xl px-2.5 text-sm font-medium text-muted-foreground transition-colors hover:bg-accent hover:text-accent-foreground active:bg-accent disabled:opacity-40"
          >
            <RotateCcw className="h-4 w-4" />
            New
          </button>
        </div>
      </header>

      <main className="mx-auto flex w-full max-w-2xl flex-1 flex-col px-4 pb-28 pt-5">
        <div className="flex flex-1 flex-col gap-4">
          {showWelcome && (
            <div className="flex flex-col items-center gap-4 px-1 pt-2 text-center">
              <p className="animate-fade-up text-sm leading-relaxed text-muted-foreground">
                Ask about a trade, a waiver add, or a bench decision. You'll get a straight verdict
                and the three things that matter.
              </p>

              {loadingSuggestions ? (
                <div className="flex w-full flex-col gap-2" aria-busy="true" aria-label="Tailoring questions to your team">
                  <p className="animate-pulse text-sm text-muted-foreground">Reading your roster…</p>
                  {[0, 1, 2].map((i) => (
                    <div
                      key={i}
                      className="h-[54px] w-full animate-pulse rounded-2xl border border-border bg-card"
                      style={{ animationDelay: `${i * 140}ms` }}
                    />
                  ))}
                </div>
              ) : (
                <div className="animate-fade-up flex w-full flex-col gap-2">
                  {suggestions.map((s, i) => (
                    <button
                      key={s}
                      onClick={() => handleSend(s)}
                      className="no-callout min-h-[54px] w-full rounded-2xl border border-border bg-card px-4 py-3 text-left text-sm leading-snug text-foreground shadow-sm transition-colors hover:border-emerald-500/40 active:bg-accent"
                      style={{ animationDelay: `${i * 90}ms` }}
                    >
                      {s}
                    </button>
                  ))}
                </div>
              )}
            </div>
          )}

          <AnalystReplies messages={messages} conversationId={conversation?.id} />
          {waitingForReply && <ThinkingIndicator label="Working" />}
          <div ref={bottomRef} />
        </div>

        <form
          onSubmit={(e) => { e.preventDefault(); handleSend(); }}
          className="sticky bottom-[calc(env(safe-area-inset-bottom)+5.75rem)] mt-6 flex items-center gap-2 rounded-full border border-border bg-card p-1.5 shadow-[0_4px_20px_rgba(15,23,42,0.08)]"
        >
          <input
            value={input}
            onChange={(e) => setInput(e.target.value)}
            placeholder="e.g. Trade my Pacheco for their Kupp?"
            aria-label="Message the trade analyst"
            className="min-h-[44px] flex-1 rounded-full bg-transparent px-4 text-base text-foreground placeholder:text-muted-foreground focus:outline-none"
          />
          <button
            type="submit"
            disabled={!input.trim() || thinking}
            aria-label="Send"
            className="no-callout flex h-11 w-11 shrink-0 items-center justify-center rounded-full bg-emerald-500 text-white transition-colors hover:bg-emerald-600 active:bg-emerald-700 disabled:opacity-40"
          >
            <Send className="h-[18px] w-[18px]" />
          </button>
        </form>
      </main>
      <AppNavBar />
    </div>
  );
}