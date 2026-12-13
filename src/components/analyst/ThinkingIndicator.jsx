import React, { useEffect, useState } from "react";

// iOS-style buffer: a small progress ring that eases toward 96% while the
// analyst works. It never claims completion on its own — the ring unmounts
// the moment the real reply arrives.
export default function ThinkingIndicator({ label = "Thinking" }) {
  const [pct, setPct] = useState(6);

  useEffect(() => {
    const id = setInterval(() => {
      setPct((p) => {
        if (p >= 96) return p;
        return Math.min(96, p + Math.max(1, Math.round((96 - p) * 0.09)));
      });
    }, 240);
    return () => clearInterval(id);
  }, []);

  const radius = 15;
  const circumference = 2 * Math.PI * radius;
  const offset = circumference * (1 - pct / 100);

  return (
    <div
      role="status"
      aria-live="polite"
      aria-label={`${label}, ${pct}%`}
      className="animate-fade-up flex items-center gap-3 self-start rounded-2xl border border-border bg-card px-3.5 py-2.5 shadow-sm"
    >
      <svg width="38" height="38" viewBox="0 0 38 38" className="-rotate-90" aria-hidden="true">
        <circle cx="19" cy="19" r={radius} fill="none" stroke="currentColor" strokeWidth="3" className="text-border" />
        <circle
          cx="19"
          cy="19"
          r={radius}
          fill="none"
          stroke="currentColor"
          strokeWidth="3"
          strokeLinecap="round"
          strokeDasharray={circumference}
          strokeDashoffset={offset}
          className="text-emerald-500 transition-[stroke-dashoffset] duration-200 ease-linear"
        />
      </svg>
      <div className="flex flex-col">
        <span className="font-heading text-sm font-semibold leading-tight text-foreground">{pct}%</span>
        <span className="text-sm leading-tight text-muted-foreground">{label}…</span>
      </div>
    </div>
  );
}