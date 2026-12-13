import React from "react";
import { cn } from "@/lib/utils";

// One headline number in the command hub: value, label, and a small context line.
export default function StatTile({ value, label, sub, tone }) {
  return (
    <div className="rounded-xl border border-white/10 bg-white/[0.04] px-1.5 py-1 text-center">
      <p className={cn("truncate font-mono text-base font-bold leading-none tabular-nums", tone || "text-white")}>{value}</p>
      <p className="mt-1 truncate text-xs font-bold uppercase tracking-[0.1em] text-white/60">{label}</p>
      {sub && <p className="truncate font-mono text-xs uppercase tracking-[0.08em] text-white/40">{sub}</p>}
    </div>
  );
}