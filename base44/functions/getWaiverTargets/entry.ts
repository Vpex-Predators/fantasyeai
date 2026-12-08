import { createClientFromRequest } from 'npm:@base44/sdk@0.8.54';
import {
  DEFAULT_LEAGUE_ID, fetchLeagueCurrent, fetchFreeAgents,
  parseTeamRoster, leaguePeriods, INJURY_LABELS, PLAYBOOK_MODEL, realPos, round1
} from '../../shared/espnLeague.js';

const RULES_VERSION = 4;
const WAIVER_CACHE_TTL_MS = 6 * 60 * 60 * 1000; // 6 hours — catches practice/injury updates mid-week
const POS_BASELINE = { QB: 14, RB: 9, WR: 9, TE: 6.5, DST: 6, K: 7 };
const OUT_STATUSES = new Set(['OUT', 'O', 'DOUBTFUL', 'D', 'INJURY_RESERVE', 'IR', 'PUP', 'NFI', 'SUSPENSION', 'SSPD', 'SSD']);

function norm(value) {
  return String(value || '').toLowerCase().replace(/[^a-z0-9]/g, '');
}

function posKey(value) {
  const k = norm(value);
  return k === 'dst' || k === 'defense' ? 'dst' : k;
}

function matchWirePlayer(name, position, pool) {
  const targetName = norm(name);
  if (!targetName) return null;
  const targetPos = posKey(position);
  const samePos = targetPos ? pool.filter(p => posKey(p.position) === targetPos) : pool;
  const exactPos = samePos.find(p => norm(p.name) === targetName);
  if (exactPos) return exactPos;
  const exactAny = pool.find(p => norm(p.name) === targetName);
  if (exactAny) return exactAny;
  if (targetPos === 'dst') {
    const cleanTarget = targetName.replace(/dst$/, '');
    const dstMatch = samePos.find(p => {
      const cleanWire = norm(p.name).replace(/dst$/, '');
      return cleanWire && cleanTarget && (cleanWire.endsWith(cleanTarget) || cleanTarget.endsWith(cleanWire));
    });
    if (dstMatch) return dstMatch;
  }
  return null;
}

function buildRosterSignature(roster) {
  return roster
    .map(p => `${p.id}:${p.isStarter ? 'S' : 'B'}:${String(p.injuryStatus || 'ACTIVE').toUpperCase()}:${round1(p.weeklyProj)}`)
    .sort()
    .join('|');
}

function attachWireStats(target, wirePlayer) {
  return {
    ...target,
    player_id: wirePlayer.id,
    name: wirePlayer.name,
    position: wirePlayer.position,
    weeklyProj: wirePlayer.weeklyProj,
    seasonProj: wirePlayer.seasonProj,
    seasonAvg: wirePlayer.seasonAvg,
    recentAvg: wirePlayer.recentAvg,
    percentOwned: wirePlayer.percentOwned,
    percentChange: wirePlayer.percentChange,
    injuryStatus: wirePlayer.injuryStatus,
    waiverStatus: wirePlayer.waiverStatus
  };
}

function buildWeaknesses(starters, benchPlayers, pool) {
  const weaknesses = [];
  const needPositions = new Set();

  // Best healthy wire option per real position for replacement-value comparisons.
  const bestWireByPos = {};
  for (const p of pool) {
    const pos = realPos(p);
    if (!pos) continue;
    if (OUT_STATUSES.has(String(p.injuryStatus || '').toUpperCase())) continue;
    if (!bestWireByPos[pos] || p.weeklyProj > bestWireByPos[pos].weeklyProj) {
      bestWireByPos[pos] = p;
    }
  }

  for (const s of starters) {
    const statusUpper = String(s.injuryStatus || '').toUpperCase();
    const inj = INJURY_LABELS[statusUpper];
    const starterPos = realPos(s) || s.position;
    const healthyBackups = benchPlayers.filter(
      b => realPos(b) === starterPos && !OUT_STATUSES.has(String(b.injuryStatus || '').toUpperCase()) && b.weeklyProj > 0
    );

    if (inj) {
      needPositions.add(starterPos);
      weaknesses.push(`${s.name} (${starterPos}) is ${inj}, projected ${s.weeklyProj} pts`);
      if (!healthyBackups.length) {
        weaknesses.push(`No healthy backup ${starterPos} on the bench if ${s.name} sits`);
      }
    } else if (s.weeklyProj <= 0) {
      needPositions.add(starterPos);
      weaknesses.push(`${s.name} (${starterPos}) projects 0 pts this week (bye or inactive)`);
    } else {
      const bestWire = bestWireByPos[starterPos];
      const gap = bestWire ? round1(bestWire.weeklyProj - s.weeklyProj) : 0;
      const baseline = POS_BASELINE[starterPos] ?? 7;
      if (gap >= 2.0) {
        needPositions.add(starterPos);
        weaknesses.push(`${s.name} (${starterPos}, ${s.weeklyProj} pts) trails top wire ${starterPos} ${bestWire.name} (${bestWire.weeklyProj} pts, +${gap} edge)`);
      } else if (s.weeklyProj < baseline && s.seasonAvg < baseline) {
        needPositions.add(starterPos);
        weaknesses.push(`${s.name} (${starterPos}) is below starter baseline — proj ${s.weeklyProj} pts (season avg ${s.seasonAvg})`);
      }
    }
  }

  // Note thin skill-position depth (0 healthy bench backups at RB or WR).
  for (const corePos of ['RB', 'WR']) {
    const depth = benchPlayers.filter(
      b => realPos(b) === corePos && !OUT_STATUSES.has(String(b.injuryStatus || '').toUpperCase())
    );
    if (depth.length === 0) {
      needPositions.add(corePos);
      weaknesses.push(`Thin ${corePos} bench depth (no healthy backup ${corePos} on bench)`);
    }
  }

  if (!weaknesses.length) {
    weaknesses.push('Starters look solid — focus on high-upside breakouts, trending adds, and injury handcuffs');
  }
  return { weaknesses, needPositions };
}

function curateWirePool(pool, needPositions) {
  const healthy = pool.filter(p => !OUT_STATUSES.has(String(p.injuryStatus || '').toUpperCase()));
  const byWeekly = healthy.slice().sort((a, b) => (b.weeklyProj - a.weeklyProj) || (b.recentAvg - a.recentAvg)).slice(0, 30);
  const byTrending = healthy.slice().sort((a, b) => (b.percentChange - a.percentChange) || (b.weeklyProj - a.weeklyProj)).slice(0, 15);
  const byRecentForm = healthy.slice().sort((a, b) => (b.recentAvg - a.recentAvg) || (b.weeklyProj - a.weeklyProj)).slice(0, 15);
  const byOverlooked = healthy
    .filter(p => (p.percentOwned || 0) < 35 && (p.weeklyProj >= 5 || p.recentAvg >= 6 || p.percentChange >= 2))
    .sort((a, b) => ((b.weeklyProj + b.recentAvg + b.percentChange * 0.5) - (a.weeklyProj + a.recentAvg + a.percentChange * 0.5)))
    .slice(0, 15);
  const byNeeds = [];
  for (const pos of needPositions) {
    const topPos = healthy
      .filter(p => realPos(p) === pos)
      .sort((a, b) => (b.weeklyProj - a.weeklyProj) || (b.recentAvg - a.recentAvg))
      .slice(0, 8);
    byNeeds.push(...topPos);
  }
  const bySeason = healthy.slice().sort((a, b) => b.seasonProj - a.seasonProj).slice(0, 12);

  return Array.from(
    new Map([...byNeeds, ...byWeekly, ...byTrending, ...byRecentForm, ...byOverlooked, ...bySeason].map(p => [p.id, p])).values()
  ).slice(0, 75);
}

export default async function(req) {
  try {
    const base44 = createClientFromRequest(req);
    const user = await base44.auth.me().catch((e) => (e.status === 401 ? null : Promise.reject(e)));
    if (!user) return Response.json({ error: 'Unauthorized' }, { status: 401 });

    const body = await req.json().catch(() => ({}));
    const force = body.force === true;

    const [{ league, season }, locks, states] = await Promise.all([
      fetchLeagueCurrent(['mNav', 'mTeam', 'mRoster'], DEFAULT_LEAGUE_ID, force),
      base44.asServiceRole.entities.TeamLock.filter({ user_id: user.id, league_id: DEFAULT_LEAGUE_ID }),
      base44.asServiceRole.entities.RefreshState.filter({ user_id: user.id, league_id: DEFAULT_LEAGUE_ID })
    ]);

    const lock = locks[0];
    if (!lock) return Response.json({ error: 'Lock your team on the dashboard first.' }, { status: 400 });
    const state = states[0] || null;

    const { currentPeriod } = leaguePeriods(league);
    const myRaw = (league.teams || []).find(t => String(t.id) === String(lock.team_id));
    if (!myRaw) return Response.json({ error: 'Your locked team is no longer in the league.' }, { status: 400 });

    const roster = parseTeamRoster(myRaw, currentPeriod);
    const starters = roster.filter(p => p.isStarter);
    const benchPlayers = roster.filter(p => !p.isStarter);
    const benchNames = new Set(benchPlayers.map(p => p.name));
    const rosterSignature = buildRosterSignature(roster);

    // Always pull live wire pool (cached 60s unless force=true) so we can verify
    // cached targets are still available and hydrate up-to-the-minute ESPN numbers.
    const pool = await fetchFreeAgents(season, DEFAULT_LEAGUE_ID, currentPeriod, 200, force);

    const cache = state && state.waiver_cache ? state.waiver_cache : null;
    let refreshReason = force ? 'manual' : null;
    if (!force && cache && cache.week === currentPeriod && cache.rulesVersion === RULES_VERSION && Array.isArray(cache.targets) && cache.targets.length > 0) {
      const ageMs = cache.scanned_at ? (Date.now() - new Date(cache.scanned_at).getTime()) : Infinity;
      const expired = !Number.isFinite(ageMs) || ageMs > WAIVER_CACHE_TTL_MS;
      const rosterChanged = cache.rosterSignature !== rosterSignature;

      // Verify every cached target is still on the live wire and every drop is still on bench.
      const hydrated = [];
      let targetClaimed = false;
      let dropChanged = false;
      for (const t of cache.targets) {
        const live = matchWirePlayer(t.name, t.position, pool);
        if (!live) { targetClaimed = true; break; }
        if (t.drop_suggestion && !benchNames.has(t.drop_suggestion)) { dropChanged = true; break; }
        hydrated.push(attachWireStats(t, live));
      }

      if (!expired && !rosterChanged && !targetClaimed && !dropChanged) {
        return Response.json({
          week: currentPeriod,
          weaknesses: cache.weaknesses || [],
          targets: hydrated,
          cached: true,
          scanned_at: cache.scanned_at
        });
      }
      refreshReason = targetClaimed ? 'target_claimed' : rosterChanged ? 'roster_changed' : dropChanged ? 'roster_changed' : 'expired';
    } else if (!force) {
      refreshReason = 'new_scan';
    }

    const { weaknesses, needPositions } = buildWeaknesses(starters, benchPlayers, pool);
    const curatedPool = curateWirePool(pool, needPositions);
    const todayIso = new Date().toISOString().slice(0, 10);

    const wireText = curatedPool
      .map(p => {
        const inj = INJURY_LABELS[String(p.injuryStatus || '').toUpperCase()];
        const delta = p.percentChange > 0 ? `+${p.percentChange}%` : `${p.percentChange}%`;
        const trendStr = p.trend && p.trend.length ? ` [last ${p.trend.length}: ${p.trend.map(w => w.points).join('/')}]` : '';
        return `${p.name} (${p.position}) — wk proj ${p.weeklyProj}, recent avg ${p.recentAvg}${trendStr}, season avg ${p.seasonAvg}, owned ${p.percentOwned}% (7d ${delta})${inj ? `, ${inj}` : ''}`;
      })
      .join('\n');

    const rosterText = starters
      .map(s => {
        const inj = INJURY_LABELS[String(s.injuryStatus || '').toUpperCase()];
        return `${s.name} (${realPos(s) || s.position}, slot ${s.position}) — wk proj ${s.weeklyProj}, season avg ${s.seasonAvg}${inj ? `, ${inj}` : ''}`;
      })
      .join('\n');

    const benchText = benchPlayers
      .map(b => {
        const inj = INJURY_LABELS[String(b.injuryStatus || '').toUpperCase()];
        return `${b.name} (${realPos(b) || b.position}) — wk proj ${b.weeklyProj}, season avg ${b.seasonAvg}${inj ? `, ${inj}` : ''}`;
      })
      .join('\n') || 'Empty bench';

    const prompt = `You are a quantitative fantasy football waiver-wire scout. Today is ${todayIso} — Week ${currentPeriod} of the ${season} NFL season.

DECISION MODEL:
${PLAYBOOK_MODEL}

THE TEAM'S STARTERS:
${rosterText}

THE TEAM'S BENCH (only these players may be named as a drop):
${benchText}

DIAGNOSED ROSTER WEAKNESSES & UPGRADE GAPS:
${weaknesses.map(w => '- ' + w).join('\n')}

LIVE AVAILABLE WIRE PLAYERS (ONLY pick exact names from this list):
${wireText}

Pick the TOP 5 waiver targets for THIS exact team, ranked by impact. Priorities in order:
1. Direct starter upgrades or bye/injury plug-ins matching the weaknesses above (fills_weak_spot).
2. Overlooked breakouts — under 35% owned with rising 7-day add rate, recent 3-game production, or a fresh depth-chart/injury role increase (overlooked).
3. High-leverage handcuffs — backups whose starter is hurt, limited, or suspended (handcuff).
4. Week-${currentPeriod} matchup streamers only if they clearly beat a starter (streamer).

Strict Rules:
- ONLY pick players from the LIVE AVAILABLE WIRE PLAYERS list above, matching their exact name and position.
- Use web search to verify each pick's LATEST news, practice/injury reports, and depth-chart changes from the past 72 hours (as of ${todayIso}). Never invent stats or news.
- Do NOT recommend a player who is Out, on IR, suspended, or on a bye (0 wk proj) as a Week ${currentPeriod} starter.
- Diversify positions unless the team has multiple urgent holes at one spot (never stack 3+ QBs or 2+ Ks/DSTs).
- Write in plain, crisp English. why_brief must be ONE concise sentence citing real numbers (projected pts, recent avg, or point edge over a starter).
- edge_note must be a short quantitative tag (e.g., "+3.8 pts vs your WR2", "14.6 avg last 3 wks · +12% added", "Replaces injured starter").
- news_note should state ONLY verified recent news (injury update, snap/target share jump, starter ruled out) or be empty.
- confidence must be "high", "medium", or "low" based on the weighted edge and news certainty.
- For high-priority picks: recommend the single lowest-value bench player to drop (exact name from THE TEAM'S BENCH) whenever the add clearly improves the roster. If every bench player is more valuable, leave drop_suggestion empty and write a short, specific no_drop_reason.
- For medium- and low-priority picks: leave drop_suggestion and no_drop_reason empty.
- Never suggest dropping a starter.
- Provide the single best news source name and URL when citing news.

Return JSON matching the schema.`;

    const llm = await base44.asServiceRole.integrations.Core.InvokeLLM({
      prompt,
      add_context_from_internet: true,
      response_json_schema: {
        type: 'object',
        properties: {
          targets: {
            type: 'array',
            items: {
              type: 'object',
              properties: {
                name: { type: 'string' },
                position: { type: 'string' },
                category: { type: 'string', enum: ['fills_weak_spot', 'handcuff', 'overlooked', 'streamer'] },
                priority: { type: 'string', enum: ['high', 'medium', 'low'] },
                confidence: { type: 'string', enum: ['high', 'medium', 'low'] },
                edge_note: { type: 'string' },
                why_brief: { type: 'string' },
                news_note: { type: 'string' },
                drop_suggestion: { type: 'string' },
                no_drop_reason: { type: 'string' },
                source: { type: 'string' },
                source_url: { type: 'string' }
              },
              required: ['name', 'position', 'category', 'priority', 'confidence', 'why_brief']
            }
          }
        },
        required: ['targets']
      }
    });

    const parsed = typeof llm === 'string' ? JSON.parse(llm) : llm;
    const rawTargets = Array.isArray(parsed && parsed.targets) ? parsed.targets : [];

    // Server-side validation: every target MUST exist on the live ESPN wire.
    const seenIds = new Set();
    const targets = [];
    for (const target of rawTargets) {
      if (targets.length >= 5) break;
      const matched = matchWirePlayer(target.name, target.position, pool);
      if (!matched || seenIds.has(matched.id)) continue;
      seenIds.add(matched.id);

      const isHigh = target.priority === 'high';
      const validDrop = isHigh && target.drop_suggestion && benchNames.has(target.drop_suggestion);
      targets.push(attachWireStats({
        ...target,
        confidence: ['high', 'medium', 'low'].includes(target.confidence) ? target.confidence : 'medium',
        edge_note: target.edge_note || '',
        drop_suggestion: validDrop ? target.drop_suggestion : '',
        no_drop_reason: isHigh && !validDrop
          ? (target.no_drop_reason || 'Hold your current bench depth unless a starter sits.')
          : ''
      }, matched));
    }

    const scannedAt = new Date().toISOString();
    const waiverCache = {
      week: currentPeriod,
      rulesVersion: RULES_VERSION,
      rosterSignature,
      weaknesses,
      targets,
      scanned_at: scannedAt
    };

    try {
      if (state) await base44.asServiceRole.entities.RefreshState.update(state.id, { waiver_cache: waiverCache });
      else await base44.asServiceRole.entities.RefreshState.create({ user_id: user.id, league_id: DEFAULT_LEAGUE_ID, waiver_cache: waiverCache });
    } catch (e) { /* cache persistence unavailable — skip */ }

    return Response.json({
      week: currentPeriod,
      weaknesses,
      targets,
      cached: false,
      refresh_reason: refreshReason,
      scanned_at: scannedAt
    });
  } catch (error) {
    return Response.json({ error: error.message }, { status: 500 });
  }
}