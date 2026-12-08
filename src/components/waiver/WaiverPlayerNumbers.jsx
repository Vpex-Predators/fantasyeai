import React from "react";
import { TrendingUp } from "lucide-react";

const normalize = value => String(value || "").toLowerCase().replace(/[^a-z0-9]/g, "");
const position = value => normalize(value);
const format = value => typeof value === "number" && Number.isFinite(value) ? value.toFixed(1) : "—";

function findMatchingPlayer(target, players) {
  const candidates = players.filter(player => position(player.position) === position(target.position));
  const name = normalize(target.name);
  const exact = candidates.filter(player => normalize(player.name) === name);
  if (exact.length === 1) return exact[0];
  if (position(target.position) === "dst") {
    const defenses = candidates.filter(player => {
      const wireName = normalize(player.name).replace(/dst$/, "");
      const targetName = name.replace(/dst$/, "");
      return wireName && targetName && (wireName.endsWith(targetName) || targetName.endsWith(wireName));
    });
    if (defenses.length === 1) return defenses[0];
  }
  return null;
}

export default function WaiverPlayerNumbers({ target, players = [] }) {
  const matched = findMatchingPlayer(target, players);
  const weeklyProj = typeof target.weeklyProj === "number" ? target.weeklyProj : matched?.weeklyProj;
  const recentAvg = typeof target.recentAvg === "number" ? target.recentAvg : matched?.recentAvg;
  const seasonAvg = typeof target.seasonAvg === "number" ? target.seasonAvg : matched?.seasonAvg;
  const percentOwned = typeof target.percentOwned === "number" ? target.percentOwned : matched?.percentOwned;
  const percentChange = typeof target.percentChange === "number" ? target.percentChange : matched?.percentChange;
  const hasStats = weeklyProj != null || percentOwned != null;
  const formValue = recentAvg > 0 ? recentAvg : seasonAvg;
  const formLabel = recentAvg > 0 ? "Last 3 avg" : "Season avg";

  return (
    <div className="mx-3 mb-2.5 border-t border-white/10 pt-2 text-white">
      <dl className="grid grid-cols-3 gap-2">
        <div>
          <dt className="text-[10px] text-white/50">Week proj.</dt>
          <dd className="font-mono text-sm font-semibold tabular-nums text-emerald-300">{format(weeklyProj)}</dd>
        </div>
        <div>
          <dt className="text-[10px] text-white/50">{formLabel}</dt>
          <dd className="font-mono text-sm font-semibold tabular-nums">{format(formValue)}</dd>
        </div>
        <div>
          <dt className="text-[10px] text-white/50">Owned</dt>
          <dd className="flex items-center gap-1 font-mono text-sm font-semibold tabular-nums">
            <span>{percentOwned != null ? `${format(percentOwned)}%` : "—"}</span>
            {typeof percentChange === "number" && percentChange >= 1 && (
              <span className="inline-flex items-center gap-0.5 text-[10px] font-semibold text-emerald-300">
                <TrendingUp className="h-3 w-3" />+{percentChange.toFixed(0)}%
              </span>
            )}
          </dd>
        </div>
      </dl>
      {!hasStats && (
        <p className="mt-1 text-[9px] text-white/45">ESPN numbers unavailable — tap Re-scan to refresh.</p>
      )}
    </div>
  );
}