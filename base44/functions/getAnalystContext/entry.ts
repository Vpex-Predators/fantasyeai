import { createClientFromRequest } from 'npm:@base44/sdk@0.8.44';
import {
  DEFAULT_LEAGUE_ID, fetchLeagueCurrent,
  parseTeamSummary, parseTeamRoster, leaguePeriods, round1
} from '../../shared/espnLeague.js';

// Compact "who am I" context for the Trade Analyst agent: the team this user
// locked in, its live roster with projections, this week's opponent, and the
// rest of the league's records. One small call instead of a full dashboard.
function trimPlayer(p) {
  return {
    name: p.name,
    position: p.position,
    slot: p.slot,
    injuryStatus: p.injuryStatus || null,
    weeklyProj: p.weeklyProj,
    seasonProj: p.seasonProj,
    trend: p.trend
  };
}

export default async function(req) {
  try {
    const base44 = createClientFromRequest(req);
    const user = await base44.auth.me().catch((e) => (e.status === 401 ? null : Promise.reject(e)));
    if (!user) return Response.json({ error: 'Unauthorized' }, { status: 401 });

    const locks = await base44.asServiceRole.entities.TeamLock.filter({
      user_id: user.id,
      league_id: DEFAULT_LEAGUE_ID
    });
    const lock = locks[0] || null;
    if (!lock) {
      return Response.json({
        locked: false,
        message: 'This user has not picked their team yet. They must pick it on the Command Center before you can analyze their roster.'
      });
    }

    const { league, season } = await fetchLeagueCurrent(['mTeam', 'mRoster', 'mScoreboard']);
    const leagueName = (league.settings && league.settings.name) || 'ESPN League';
    const { currentPeriod, regSeasonPeriods } = leaguePeriods(league);
    const rawTeams = league.teams || [];
    const teams = rawTeams.map(parseTeamSummary);

    const mySummary = teams.find(t => t.id === String(lock.team_id));
    if (!mySummary) {
      return Response.json({
        locked: true,
        error: 'The locked team is no longer in this league. Ask the admin to fix the pick.'
      });
    }

    const myRaw = rawTeams.find(t => String(t.id) === String(lock.team_id));
    const roster = parseTeamRoster(myRaw, currentPeriod);

    // This week's head-to-head opponent, if the schedule has one.
    const schedule = league.schedule || [];
    const matchup = schedule.find(m =>
      m.matchupPeriodId === currentPeriod &&
      (String((m.home || {}).teamId) === mySummary.id || String((m.away || {}).teamId) === mySummary.id)
    );
    let opponent = null;
    if (matchup) {
      const homeId = String((matchup.home || {}).teamId ?? '');
      const oppId = homeId === mySummary.id ? String((matchup.away || {}).teamId ?? '') : homeId;
      const opp = teams.find(t => t.id === oppId);
      if (opp) opponent = { name: opp.name, wins: opp.wins, losses: opp.losses, pointsFor: opp.pointsFor };
    }

    return Response.json({
      locked: true,
      league: {
        id: DEFAULT_LEAGUE_ID,
        name: leagueName,
        season,
        week: currentPeriod,
        regularSeasonWeeks: regSeasonPeriods
      },
      myTeam: {
        team_id: mySummary.id,
        team_name: lock.team_name || mySummary.name,
        wins: mySummary.wins,
        losses: mySummary.losses,
        ties: mySummary.ties,
        pointsFor: mySummary.pointsFor,
        pointsAgainst: mySummary.pointsAgainst,
        avgPoints: round1(mySummary.pointsFor / Math.max(1, currentPeriod - 1)),
        starters: roster.filter(p => p.isStarter).map(trimPlayer),
        bench: roster.filter(p => !p.isStarter).map(trimPlayer)
      },
      opponent,
      teams: teams.map(t => ({
        name: t.name,
        wins: t.wins,
        losses: t.losses,
        pointsFor: t.pointsFor
      }))
    });
  } catch (error) {
    return Response.json({ error: error.message }, { status: 500 });
  }
}