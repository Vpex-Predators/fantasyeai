import React from "react";
import StatTile from "@/components/fantasy/home/StatTile";
import { injuryBadge } from "@/lib/lineupOrder";

const total = players =>
  Math.round(players.reduce((s, p) => s + (p.livePoints != null ? p.livePoints : p.weeklyProj || 0), 0) * 10) / 10;

// Six league numbers in one grid: scoring, standing, and roster health.
export default function HubStats({ data }) {
  const { myTeam, teams, league, playoffOdds } = data;
  const starters = myTeam.starters || [];
  const games = Math.max(1, (league.week || 1) - 1);
  const sorted = [...teams].sort(
    (a, b) => (b.wins + (b.ties || 0) * 0.5) - (a.wins + (a.ties || 0) * 0.5) || b.pointsFor - a.pointsFor
  );
  const rank = Math.max(1, sorted.findIndex(t => t.id === myTeam.id) + 1);
  const injured = starters.filter(p => injuryBadge(p.injuryStatus)).length;
  const mine = playoffOdds && playoffOdds.mine;

  return (
    <div className="grid grid-cols-3 gap-1.5">
      <StatTile value={total(starters)} label="Proj" sub={`WK ${league.week}`} />
      <StatTile value={`#${rank}`} label="Rank" sub={`of ${teams.length}`} />
      <StatTile value={`${myTeam.wins}-${myTeam.losses}${myTeam.ties ? `-${myTeam.ties}` : ""}`} label="Record" sub="season" />
      <StatTile value={(myTeam.pointsFor / games).toFixed(1)} label="PF/G" sub={`lg ${league.leagueAvgPoints ?? "—"}`} />
      <StatTile value={mine ? `${mine.playoffPct}%` : "—"} label="Playoffs" sub="odds" />
      <StatTile
        value={injured}
        label="Injuries"
        sub={injured ? "starters" : "none"}
        tone={injured ? "text-rose-300" : "text-emerald-300"}
      />
    </div>
  );
}