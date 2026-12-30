import type { League, StandingRow } from "@/domain/entities/competition";
import type { Fixture } from "@/domain/entities/fixture";
import { addDays, type SeededRng } from "@/domain/services/seeded-rng";

export function createInitialStandings(clubIds: readonly string[]): StandingRow[] {
  return clubIds.map((clubId) => ({
    clubId,
    played: 0,
    won: 0,
    drawn: 0,
    lost: 0,
    goalsFor: 0,
    goalsAgainst: 0,
    points: 0,
    pointDeduction: 0,
  }));
}

export function applyMatchToStandings(
  standings: readonly StandingRow[],
  homeClubId: string,
  awayClubId: string,
  homeGoals: number,
  awayGoals: number,
): StandingRow[] {
  return standings.map((row) => {
    if (row.clubId === homeClubId) {
      const won = homeGoals > awayGoals ? 1 : 0;
      const drawn = homeGoals === awayGoals ? 1 : 0;
      const lost = homeGoals < awayGoals ? 1 : 0;
      return {
        ...row,
        played: row.played + 1,
        won: row.won + won,
        drawn: row.drawn + drawn,
        lost: row.lost + lost,
        goalsFor: row.goalsFor + homeGoals,
        goalsAgainst: row.goalsAgainst + awayGoals,
        points: row.points + won * 3 + drawn,
      };
    }
    if (row.clubId === awayClubId) {
      const won = awayGoals > homeGoals ? 1 : 0;
      const drawn = awayGoals === homeGoals ? 1 : 0;
      const lost = awayGoals < homeGoals ? 1 : 0;
      return {
        ...row,
        played: row.played + 1,
        won: row.won + won,
        drawn: row.drawn + drawn,
        lost: row.lost + lost,
        goalsFor: row.goalsFor + awayGoals,
        goalsAgainst: row.goalsAgainst + homeGoals,
        points: row.points + won * 3 + drawn,
      };
    }
    return row;
  });
}

export function sortStandings(standings: readonly StandingRow[]): StandingRow[] {
  return [...standings].sort((a, b) => {
    const ptsA = a.points - a.pointDeduction;
    const ptsB = b.points - b.pointDeduction;
    if (ptsB !== ptsA) return ptsB - ptsA;
    if (b.won !== a.won) return b.won - a.won;
    const gdA = a.goalsFor - a.goalsAgainst;
    const gdB = b.goalsFor - b.goalsAgainst;
    if (gdB !== gdA) return gdB - gdA;
    return b.goalsFor - a.goalsFor;
  });
}

export function getSeasonDateRange(
  calendarType: "annual" | "european",
  baseYear: number,
): { startDate: string; endDate: string; label: string } {
  if (calendarType === "annual") {
    return {
      startDate: `${baseYear}-01-18`,
      endDate: `${baseYear}-12-08`,
      label: `${baseYear}`,
    };
  }
  return {
    startDate: `${baseYear}-08-08`,
    endDate: `${baseYear + 1}-05-24`,
    label: `${baseYear}/${String(baseYear + 1).slice(-2)}`,
  };
}

/**
 * Generates a balanced round-robin schedule using the circle (Berger) method.
 */
export function generateRoundRobinFixtures(
  league: League,
  seasonId: string,
  clubIds: readonly string[],
  startDate: string,
  endDate: string,
  rng: SeededRng,
): Fixture[] {
  if (clubIds.length < 2) return [];
  const teams = [...clubIds];
  if (teams.length % 2 !== 0) {
    teams.push("BYE");
  }

  const n = teams.length;
  const roundsFirstLeg = n - 1;
  const totalRounds = league.doubleRoundRobin ? roundsFirstLeg * 2 : roundsFirstLeg;
  const startMs = Date.parse(`${startDate}T00:00:00Z`);
  const endMs = Date.parse(`${endDate}T00:00:00Z`);
  const spanDays = Math.max(totalRounds * 3, Math.floor((endMs - startMs) / 86_400_000));
  const intervalDays = Math.max(3, Math.floor(spanDays / Math.max(1, totalRounds - 1)));

  const fixtures: Fixture[] = [];
  const rotation = [...teams];

  for (let round = 0; round < roundsFirstLeg; round++) {
    const leg1Date = addDays(startDate, round * intervalDays);
    const leg2Date = addDays(startDate, (round + roundsFirstLeg) * intervalDays);

    for (let i = 0; i < n / 2; i++) {
      const home = rotation[i];
      const away = rotation[n - 1 - i];
      if (!home || !away || home === "BYE" || away === "BYE") continue;

      const swap = round % 2 === 1 && i === 0;
      const h1 = swap ? away : home;
      const a1 = swap ? home : away;

      fixtures.push({
        id: rng.uuid(),
        leagueId: league.id,
        seasonId,
        round: round + 1,
        stage: "regular",
        matchDate: leg1Date,
        homeClubId: h1,
        awayClubId: a1,
        homeGoals: null,
        awayGoals: null,
        weather: null,
        status: "scheduled",
      });

      if (league.doubleRoundRobin) {
        fixtures.push({
          id: rng.uuid(),
          leagueId: league.id,
          seasonId,
          round: round + 1 + roundsFirstLeg,
          stage: "regular",
          matchDate: leg2Date,
          homeClubId: a1,
          awayClubId: h1,
          homeGoals: null,
          awayGoals: null,
          weather: null,
          status: "scheduled",
        });
      }
    }

    // Circle rotation: keep index 0 fixed
    const last = rotation.pop();
    if (last !== undefined) {
      rotation.splice(1, 0, last);
    }
  }

  return fixtures.sort((a, b) => a.matchDate.localeCompare(b.matchDate));
}

export function generateGroupedRoundRobinFixtures(
  league: League,
  seasonId: string,
  clubIds: readonly string[],
  groupCount: number,
  startDate: string,
  endDate: string,
  rng: SeededRng,
): Fixture[] {
  const safeGroups = Math.max(1, groupCount);
  if (safeGroups <= 1 || clubIds.length < 4) {
    return generateRoundRobinFixtures(league, seasonId, clubIds, startDate, endDate, rng);
  }
  const groups: string[][] = Array.from({ length: safeGroups }, () => []);
  clubIds.forEach((id, idx) => {
    const g = groups[idx % safeGroups];
    if (g) g.push(id);
  });

  const all: Fixture[] = [];
  groups.forEach((groupIds, gIdx) => {
    if (groupIds.length < 2) return;
    const sub = generateRoundRobinFixtures(league, seasonId, groupIds, startDate, endDate, rng);
    for (const f of sub) {
      all.push({ ...f, stage: `group_${gIdx + 1}` });
    }
  });
  return all.sort((a, b) => a.matchDate.localeCompare(b.matchDate));
}

export function generateKnockoutOpeningFixtures(
  league: League,
  seasonId: string,
  clubIds: readonly string[],
  startDate: string,
  rng: SeededRng,
): Fixture[] {
  const shuffled = [...clubIds];
  for (let i = shuffled.length - 1; i > 0; i--) {
    const j = rng.int(0, i);
    const tmp = shuffled[i];
    const target = shuffled[j];
    if (tmp !== undefined && target !== undefined) {
      shuffled[i] = target;
      shuffled[j] = tmp;
    }
  }

  const fixtures: Fixture[] = [];
  const pairCount = Math.floor(shuffled.length / 2);
  for (let i = 0; i < pairCount; i++) {
    const home = shuffled[i * 2];
    const away = shuffled[i * 2 + 1];
    if (!home || !away) continue;
    fixtures.push({
      id: rng.uuid(),
      leagueId: league.id,
      seasonId,
      round: 1,
      stage: pairCount <= 2 ? "semi" : pairCount <= 4 ? "quarter" : "round_of_16",
      matchDate: startDate,
      homeClubId: home,
      awayClubId: away,
      homeGoals: null,
      awayGoals: null,
      weather: null,
      status: "scheduled",
    });
  }
  return fixtures;
}

