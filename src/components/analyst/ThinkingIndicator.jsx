import React, { useEffect, useState } from "react";

// iOS-style buffer: a small progress ring that eases toward 96% while the
// analyst works. It never claims completion on its own — the ring unmounts
// the moment the real reply arrives. If the request hangs, the whole readout
// turns red so a stuck run is obvious instead of looking healthy.
export default function ThinkingIndicator({ label = "Thinking", stuckAfter = 45000 }) {
  const [pct, setPct] = useState(6);
  const [stuck, setStuck] = useState(false);

  useEffect(() => {
    const id = setInterval(() => {
      setPct((p) => {
        if (p >= 96) return p;
        return Math.min(96, p + Math.max(1, Math.round((96 - p) * 0.09)));
      });
    }, 240);
    return () => clearInterval(id);
  }, []);

  useEffect(() => {
    const t = setTimeout(() => setStuck(true), stuckAfter);
    return () => clearTimeout(t);
  }, [stuckAfter]);

  const radius = 15;
  const circumference = 2 * Math.PI * radius;
  const offset = circumference * (1 - pct / 100);

  const accent = stuck ? "text-rose-500" : "text-emerald-500";
  const glow = stuck
    ? "[text-shadow:0_0_12px_rgba(244,63,94,0.8)]"
    : "[text-shadow:0_0_12px_rgba(16,185,129,0.75)]";

  return (
    <div
      role="status"
      aria-live="polite"
      aria-label={`${stuck ? "Still working" : label}, ${pct}%`}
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
          className={`${accent} transition-[stroke-dashoffset] duration-200 ease-linear`}
        />
      </svg>
      <div className="flex flex-col">
        <span
          className={`animate-pulse font-heading text-sm font-semibold leading-tight ${accent} ${glow}`}
        >
          {pct}%
        </span>
        <span className={`text-sm leading-tight ${stuck ? "text-rose-500" : "text-muted-foreground"}`}>
          {stuck ? "Stuck — still trying…" : `${label}…`}
        </span>
      </div>
    </div>
  );
}