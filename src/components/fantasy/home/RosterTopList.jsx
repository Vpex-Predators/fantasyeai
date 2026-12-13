import React from "react";
import { usePlayerNames } from "@/components/PlayerNameProvider";
import { injuryBadge } from "@/lib/lineupOrder";

// The highest-projected starters — who is actually carrying the week.
export default function RosterTopList({ starters, count = 3 }) {
  const short = usePlayerNames();
  const top = [...starters].sort((a, b) => (b.weeklyProj || 0) - (a.weeklyProj || 0)).slice(0, count);

  return (
    <div className="mt-1.5 grid grid-cols-3 gap-1.5">
      {top.map(p => {
        const badge = injuryBadge(p.injuryStatus);
        const value = p.livePoints != null ? p.livePoints : p.weeklyProj;
        return (
          <div key={p.id} className="rounded-lg border border-white/10 bg-white/[0.04] px-1.5 py-1 text-center">
            <p className="truncate text-xs font-semibold text-white">{short(p.name)}</p>
            <p className="truncate font-mono text-xs uppercase tracking-[0.08em] text-white/45">
              {p.realPosition || p.position}
              {badge ? ` · ${badge.label}` : ""}
            </p>
            <p className="font-mono text-sm font-bold tabular-nums text-white/90">{value != null ? value : "—"}</p>
          </div>
        );
      })}
    </div>
  );
}