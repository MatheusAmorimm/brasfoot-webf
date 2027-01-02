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

export interface BlockedDateRange {
  readonly start: string;
  readonly end: string;
}

export interface DateWindow {
  readonly startDate: string;
  readonly endDate: string;
  readonly label: string;
  readonly blockedRanges?: readonly BlockedDateRange[];
}

export function getSeasonDateRange(
  calendarType: "annual" | "european",
  baseYear: number,
): { startDate: string; endDate: string; label: string } {
  if (calendarType === "annual") {
    return {
      startDate: `${baseYear}-01-10`,
      endDate: `${baseYear}-12-05`,
      label: `${baseYear}`,
    };
  }
  return {
    startDate: `${baseYear}-08-13`,
    endDate: `${baseYear + 1}-05-21`,
    label: `${baseYear}/${String(baseYear + 1).slice(-2)}`,
  };
}

/**
 * Official 2027/2027-28 competition windows (CBF, CONMEBOL, Premier League, Bundesliga).
 * Brazilian state championships finish BEFORE Brasileirão starts, preventing simultaneous clashes.
 */
export function getCompetitionDateRange(params: {
  readonly countryCode: string;
  readonly competitionType: League["competitionType"];
  readonly division: number;
  readonly calendarType: "annual" | "european";
  readonly baseYear: number;
  readonly competitionName?: string;
}): DateWindow {
  const {
    countryCode,
    competitionType,
    division,
    calendarType,
    baseYear,
    competitionName,
  } = params;
  const code = countryCode.toUpperCase();
  const labelAnnual = `${baseYear}`;
  const labelEuro = `${baseYear}/${String(baseYear + 1).slice(-2)}`;

  if (code === "BRA") {
    const wcBreak: readonly BlockedDateRange[] =
      baseYear === 2027 ? [{ start: "2027-06-24", end: "2027-07-25" }] : [];

    if (competitionType === "state_cup") {
      return {
        startDate: `${baseYear}-01-10`,
        endDate: `${baseYear}-03-07`,
        label: labelAnnual,
      };
    }
    if (competitionType === "league") {
      if (division === 1) {
        return {
          startDate: `${baseYear}-01-27`,
          endDate: `${baseYear}-12-01`,
          label: labelAnnual,
          blockedRanges: wcBreak,
        };
      }
      if (division === 2) {
        return {
          startDate: `${baseYear}-03-20`,
          endDate: `${baseYear}-11-27`,
          label: labelAnnual,
          blockedRanges: wcBreak,
        };
      }
      if (division === 3) {
        return {
          startDate: `${baseYear}-04-04`,
          endDate: `${baseYear}-10-31`,
          label: labelAnnual,
          blockedRanges: wcBreak,
        };
      }
      return {
        startDate: `${baseYear}-04-04`,
        endDate: `${baseYear}-09-12`,
        label: labelAnnual,
      };
    }
    if (competitionType === "national_cup") {
      return {
        startDate: `${baseYear}-01-06`,
        endDate: `${baseYear}-12-05`,
        label: labelAnnual,
        blockedRanges: wcBreak,
      };
    }
    if (competitionName?.toLowerCase().includes("sul-americana")) {
      return {
        startDate: `${baseYear}-02-23`,
        endDate: `${baseYear}-11-20`,
        label: labelAnnual,
        blockedRanges: wcBreak,
      };
    }
    return {
      startDate: `${baseYear}-02-02`,
      endDate: `${baseYear}-11-27`,
      label: labelAnnual,
      blockedRanges: wcBreak,
    };
  }

  if (calendarType === "european") {
    if (code === "ING" && competitionType === "league") {
      return {
        startDate: `${baseYear}-08-13`,
        endDate: `${baseYear + 1}-05-21`,
        label: labelEuro,
      };
    }
    if (code === "ESP" && competitionType === "league") {
      return {
        startDate: `${baseYear}-08-15`,
        endDate: `${baseYear + 1}-05-28`,
        label: labelEuro,
      };
    }
    if (code === "ITA" && competitionType === "league") {
      return {
        startDate: `${baseYear}-08-22`,
        endDate: `${baseYear + 1}-05-28`,
        label: labelEuro,
      };
    }
    if (code === "ALE" && competitionType === "league") {
      return {
        startDate: `${baseYear}-08-20`,
        endDate: `${baseYear + 1}-05-13`,
        label: labelEuro,
        blockedRanges: [{ start: `${baseYear}-12-20`, end: `${baseYear + 1}-01-06` }],
      };
    }
    if (code === "FRA" && competitionType === "league") {
      return {
        startDate: `${baseYear}-08-20`,
        endDate: `${baseYear + 1}-05-27`,
        label: labelEuro,
      };
    }
    if (competitionType === "national_cup") {
      return {
        startDate: `${baseYear}-09-01`,
        endDate: `${baseYear + 1}-05-20`,
        label: labelEuro,
      };
    }
    if (competitionType === "continental_cup") {
      return {
        startDate: `${baseYear}-09-08`,
        endDate: `${baseYear + 1}-06-05`,
        label: labelEuro,
      };
    }
    return {
      startDate: `${baseYear}-08-14`,
      endDate: `${baseYear + 1}-05-21`,
      label: labelEuro,
    };
  }

  return {
    startDate: `${baseYear}-02-01`,
    endDate: `${baseYear}-11-28`,
    label: labelAnnual,
  };
}

function buildAvailableMatchDates(
  startDate: string,
  endDate: string,
  totalRounds: number,
  blockedRanges?: readonly BlockedDateRange[],
): string[] {
  const startMs = Date.parse(`${startDate}T00:00:00Z`);
  const endMs = Date.parse(`${endDate}T00:00:00Z`);
  const totalDays = Math.max(totalRounds * 3, Math.floor((endMs - startMs) / 86_400_000));

  const pool: string[] = [];
  for (let d = 0; d <= totalDays; d++) {
    const iso = addDays(startDate, d);
    const blocked = blockedRanges?.some((r) => iso >= r.start && iso <= r.end) ?? false;
    if (!blocked) pool.push(iso);
  }
  if (pool.length === 0) {
    return Array.from({ length: totalRounds }, (_, i) => addDays(startDate, i * 4));
  }
  if (totalRounds <= 1) return [pool[0]!];

  const dates: string[] = [];
  for (let r = 0; r < totalRounds; r++) {
    const idx = Math.min(
      pool.length - 1,
      Math.round((r / (totalRounds - 1)) * (pool.length - 1)),
    );
    dates.push(pool[idx]!);
  }
  return dates;
}

/**
 * Prevents any club from having two fixtures on the same day or back-to-back (< 2 days rest).
 */
export function resolveFixtureDateConflicts(
  fixtures: readonly Fixture[],
  leagueById: ReadonlyMap<string, League>,
): Fixture[] {
  const priorityOf = (fx: Fixture): number => {
    const lg = leagueById.get(fx.leagueId);
    if (!lg) return 3;
    if (lg.competitionType === "state_cup") return 0;
    if (lg.competitionType === "league") return 1;
    if (lg.competitionType === "continental_cup") return 2;
    return 3;
  };

  const indexed = fixtures.map((fx, origIdx) => ({ fx, origIdx }));
  indexed.sort(
    (a, b) =>
      priorityOf(a.fx) - priorityOf(b.fx) ||
      a.fx.matchDate.localeCompare(b.fx.matchDate),
  );

  const clubDates = new Map<string, number[]>();
  const isFree = (clubId: string, ms: number): boolean => {
    const list = clubDates.get(clubId);
    if (!list) return true;
    return list.every((d) => Math.abs(d - ms) >= 2 * 86_400_000);
  };
  const reserve = (clubId: string, ms: number): void => {
    const list = clubDates.get(clubId) ?? [];
    list.push(ms);
    clubDates.set(clubId, list);
  };

  const resolved: Array<{ origIdx: number; fx: Fixture }> = [];
  for (const item of indexed) {
    let date = item.fx.matchDate;
    let ms = Date.parse(`${date}T00:00:00Z`);

    if (item.fx.status === "scheduled") {
      for (let shift = 0; shift < 18; shift++) {
        if (isFree(item.fx.homeClubId, ms) && isFree(item.fx.awayClubId, ms)) break;
        date = addDays(date, shift % 2 === 0 ? 3 : 4);
        ms = Date.parse(`${date}T00:00:00Z`);
      }
    }
    reserve(item.fx.homeClubId, ms);
    reserve(item.fx.awayClubId, ms);
    resolved.push({
      origIdx: item.origIdx,
      fx: date === item.fx.matchDate ? item.fx : { ...item.fx, matchDate: date },
    });
  }

  resolved.sort((a, b) => a.origIdx - b.origIdx);
  return resolved.map((r) => r.fx);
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
  blockedRanges?: readonly BlockedDateRange[],
): Fixture[] {
  if (clubIds.length < 2) return [];
  const teams = [...clubIds];
  if (teams.length % 2 !== 0) {
    teams.push("BYE");
  }

  const n = teams.length;
  const roundsFirstLeg = n - 1;
  const totalRounds = league.doubleRoundRobin ? roundsFirstLeg * 2 : roundsFirstLeg;
  const roundDates = buildAvailableMatchDates(startDate, endDate, totalRounds, blockedRanges);

  const fixtures: Fixture[] = [];
  const rotation = [...teams];

  for (let round = 0; round < roundsFirstLeg; round++) {
    const leg1Date = roundDates[round] ?? addDays(startDate, round * 4);
    const leg2Date = roundDates[round + roundsFirstLeg] ?? addDays(startDate, (round + roundsFirstLeg) * 4);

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
  blockedRanges?: readonly BlockedDateRange[],
): Fixture[] {
  const safeGroups = Math.max(1, groupCount);
  if (safeGroups <= 1 || clubIds.length < 4) {
    return generateRoundRobinFixtures(
      league,
      seasonId,
      clubIds,
      startDate,
      endDate,
      rng,
      blockedRanges,
    );
  }
  const groups: string[][] = Array.from({ length: safeGroups }, () => []);
  clubIds.forEach((id, idx) => {
    const g = groups[idx % safeGroups];
    if (g) g.push(id);
  });

  const all: Fixture[] = [];
  groups.forEach((groupIds, gIdx) => {
    if (groupIds.length < 2) return;
    const sub = generateRoundRobinFixtures(
      league,
      seasonId,
      groupIds,
      startDate,
      endDate,
      rng,
      blockedRanges,
    );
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

