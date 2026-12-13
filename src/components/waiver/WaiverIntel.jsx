import React, { useEffect, useState } from "react";
import { base44 } from "@/api/base44Client";
import { Loader2, Newspaper, Shuffle } from "lucide-react";
import { realPos } from "@/lib/lineupOrder";
import { shortName } from "@/lib/playerNames";

const INJURY_KEYS = new Set([
  "QUESTIONABLE", "Q", "OUT", "O", "DOUBTFUL", "D",
  "INJURY_RESERVE", "IR", "PUP", "NFI", "SUSPENSION", "SSPD", "SSD"
]);

function reasonNote(reason) {
  return String(reason || "").includes("402")
    ? "Hugging Face inference credits needed to score news and match players."
    : "Hugging Face signal is unavailable right now.";
}

function toneStyle(score) {
  if (score >= 0.15) return { cls: "border-emerald-400/30 bg-emerald-400/10 text-emerald-300", label: "positive" };
  if (score <= -0.15) return { cls: "border-rose-400/30 bg-rose-400/10 text-rose-300", label: "negative" };
  return { cls: "border-white/10 bg-white/5 text-white/50", label: "neutral" };
}

// Two Hugging Face signals on the waiver wire: scored real headlines for the
// scan's targets, and the closest wire replacement for a hole in the lineup.
export default function WaiverIntel({ targets = [], starters = [], bench = [], freeAgents = [] }) {
  const [sentiment, setSentiment] = useState([]);
  const [sentimentLoading, setSentimentLoading] = useState(false);
  const [similar, setSimilar] = useState([]);
  const [similarLoading, setSimilarLoading] = useState(false);
  const [note, setNote] = useState(null);

  // --- News tone for the scanned targets (needs ESPN ids from the wire list)
  useEffect(() => {
    const players = (targets || [])
      .map((target) => {
        const match = (freeAgents || []).find((p) => p.name === target.name);
        return match && match.id ? { id: match.id, name: target.name } : null;
      })
      .filter(Boolean)
      .slice(0, 6);

    if (!players.length) {
      setSentiment([]);
      return;
    }
    let cancelled = false;
    setSentimentLoading(true);
    base44.functions.invoke("playerNewsSentiment", { players })
      .then((res) => {
        if (cancelled) return;
        setSentiment(res.data?.players || []);
        if (res.data?.available === false) setNote(reasonNote(res.data.reason));
      })
      .catch(() => { if (!cancelled) setSentiment([]); })
      .finally(() => { if (!cancelled) setSentimentLoading(false); });
    return () => { cancelled = true; };
  }, [targets, freeAgents]);

  // --- Closest wire replacement for injured starters (or no game this week)
  useEffect(() => {
    const benchPositions = new Set((bench || []).map(realPos).filter(Boolean));
    const needs = (starters || [])
      .filter((s) => {
        const injured = INJURY_KEYS.has(String(s.injuryStatus || "").toUpperCase());
        const noGame = !s.weeklyProj;
        const pos = realPos(s);
        return pos && (injured || noGame) && !benchPositions.has(pos);
      })
      .slice(0, 2)
      .map((s) => ({
        name: s.name,
        position: realPos(s),
        weeklyProj: s.weeklyProj,
        seasonProj: s.seasonProj,
        percentOwned: null,
        injuryStatus: s.injuryStatus
      }));

    if (!needs.length) {
      setSimilar([]);
      return;
    }

    const positions = new Set(needs.map((n) => n.position));
    const candidates = (freeAgents || [])
      .filter((p) => positions.has(realPos(p)))
      .sort((a, b) => (b.weeklyProj || 0) - (a.weeklyProj || 0))
      .slice(0, 20);

    if (!candidates.length) {
      setSimilar([]);
      return;
    }

    let cancelled = false;
    setSimilarLoading(true);
    base44.functions.invoke("waiverSimilarity", { needs, candidates })
      .then((res) => {
        if (cancelled) return;
        setSimilar(res.data?.results || []);
        if (res.data?.available === false) setNote(reasonNote(res.data.reason));
      })
      .catch(() => { if (!cancelled) setSimilar([]); })
      .finally(() => { if (!cancelled) setSimilarLoading(false); });
    return () => { cancelled = true; };
  }, [starters, bench, freeAgents]);

  const scored = sentiment.filter((p) => p.headlines > 0);
  const hasSimilar = similar.some((r) => r.matches?.length);
  const quiet = !sentimentLoading && !similarLoading && !scored.length && !hasSimilar;
  if (quiet && !note) return null;

  return (
    <div className="mt-3 space-y-3 border-t border-white/10 pt-3">
      {quiet && note && <p className="text-sm text-white/40">{note}</p>}
      {(sentimentLoading || scored.length > 0) && (
        <div>
          <p className="mb-1.5 flex items-center gap-1.5 text-sm font-semibold uppercase tracking-wide text-white/60">
            <Newspaper className="h-3.5 w-3.5" /> News tone
          </p>
          {sentimentLoading ? (
            <p className="flex items-center gap-1.5 text-sm text-white/40">
              <Loader2 className="h-3.5 w-3.5 animate-spin" /> Scoring this week's headlines…
            </p>
          ) : (
            <div className="flex flex-wrap gap-1.5">
              {scored.map((p) => {
                const t = toneStyle(p.score);
                return (
                  <span key={p.id} className={`flex items-center gap-1.5 rounded-full border px-2.5 py-1 text-sm ${t.cls}`}>
                    <span className="font-semibold">{shortName(p.name)}</span>
                    <span className="font-mono">
                      {p.score > 0 ? "+" : ""}{p.score.toFixed(2)}
                    </span>
                    <span className="text-xs opacity-70">{t.label} · {p.headlines} headline{p.headlines === 1 ? "" : "s"}</span>
                  </span>
                );
              })}
            </div>
          )}
        </div>
      )}

      {(similarLoading || hasSimilar) && (
        <div>
          <p className="mb-1.5 flex items-center gap-1.5 text-sm font-semibold uppercase tracking-wide text-white/60">
            <Shuffle className="h-3.5 w-3.5" /> Closest wire replacement
          </p>
          {similarLoading ? (
            <p className="flex items-center gap-1.5 text-sm text-white/40">
              <Loader2 className="h-3.5 w-3.5 animate-spin" /> Matching your hole against the wire…
            </p>
          ) : (
            <div className="space-y-2">
              {similar.filter((r) => r.matches?.length).map((r) => (
                <div key={r.need} className="rounded-xl border border-white/10 bg-white/5 px-3 py-2">
                  <p className="text-sm text-white/60">
                    For <span className="font-semibold text-white/85">{shortName(r.need)}</span>
                    {r.position ? ` (${r.position})` : ""}
                  </p>
                  <div className="mt-1 space-y-1">
                    {r.matches.map((m) => (
                      <div key={m.id} className="flex items-center justify-between gap-2 text-sm">
                        <span className="min-w-0 truncate text-white/80">{shortName(m.name)}</span>
                        <span className="shrink-0 font-mono text-white/45">
                          {m.weeklyProj || 0} wk · {m.seasonProj || 0} ROS
                          <span className="ml-2 text-emerald-300">{m.similarity}% match</span>
                        </span>
                      </div>
                    ))}
                  </div>
                </div>
              ))}
            </div>
          )}
        </div>
      )}
    </div>
  );
}