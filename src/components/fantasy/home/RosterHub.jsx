import React from "react";
import { Link } from "react-router-dom";
import { ArrowRight } from "lucide-react";
import HudPanel from "@/components/hud/HudPanel";
import HubStats from "@/components/fantasy/home/HubStats";
import RosterTopList from "@/components/fantasy/home/RosterTopList";

// Command hub: every headline number plus the starters carrying the week,
// sized to land in one screen. A tap opens the full My Team deck.
export default function RosterHub({ data, delay = 0 }) {
  const starters = data.myTeam.starters || [];

  const openCue = (
    <span className="flex items-center gap-1 font-mono text-xs font-bold uppercase tracking-[0.12em] text-white/70">
      Open
      <ArrowRight className="h-3.5 w-3.5" />
    </span>
  );

  return (
    <Link to="/dashboard" className="no-callout block rounded-2xl transition-transform duration-200 active:scale-[0.99]">
      <HudPanel label="Roster & performance" right={openCue} delay={delay} compact>
        <HubStats data={data} />
        <div className="mt-2">
          <p className="text-xs font-bold uppercase tracking-[0.14em] text-white/60">Top starters · week projection</p>
          <RosterTopList starters={starters} />
        </div>
      </HudPanel>
    </Link>
  );
}