import type { League } from "@/domain/entities/competition";
import type { Fixture, FixtureKnockoutRule } from "@/domain/entities/fixture";
import type { StateGroupTable } from "@/domain/entities/state-championship-rules";
import { createInitialStandings } from "@/domain/services/calendar-scheduler";
import { addDays, type SeededRng } from "@/domain/services/seeded-rng";

const GROUP_LETTERS = ["A", "B", "C", "D", "E", "F"] as const;

function buildSpreadDates(startDate: string, endDate: string, totalRounds: number): string[] {
  if (totalRounds <= 1) return [startDate];
  const startMs = Date.parse(`${startDate}T00:00:00Z`);
  const endMs = Date.parse(`${endDate}T00:00:00Z`);
  const spanDays = Math.max(totalRounds * 3, Math.floor((endMs - startMs) / 86_400_000));
  return Array.from({ length: totalRounds }, (_, i) =>
    addDays(startDate, Math.round((i / (totalRounds - 1)) * spanDays)),
  );
}

/**
 * Distributes clubs into exact-sized groups/pots seeded by reputation (snake draft).
 */
export function assignClubsToGroups(
  clubIds: readonly string[],
  groupSizes: readonly number[],
  clubRepById: ReadonlyMap<string, number>,
  prefix: "group" | "pot" = "group",
): StateGroupTable[] {
  const sorted = [...clubIds].sort(
    (a, b) => (clubRepById.get(b) ?? 50) - (clubRepById.get(a) ?? 50) || a.localeCompare(b),
  );
  const buckets: string[][] = groupSizes.map(() => []);

  if (prefix === "pot") {
    let cursor = 0;
    for (let p = 0; p < groupSizes.length; p++) {
      const size = groupSizes[p] ?? 0;
      buckets[p] = sorted.slice(cursor, cursor + size);
      cursor += size;
    }
  } else {
    let forward = true;
    let idx = 0;
    while (idx < sorted.length) {
      const order = forward
        ? groupSizes.map((_, g) => g)
        : groupSizes.map((_, g) => groupSizes.length - 1 - g);
      let placed = false;
      for (const g of order) {
        if (idx >= sorted.length) break;
        const limit = groupSizes[g] ?? 0;
        if (buckets[g]!.length < limit) {
          buckets[g]!.push(sorted[idx]!);
          idx += 1;
          placed = true;
        }
      }
      if (!placed) break;
      forward = !forward;
    }
  }

  return buckets.map((ids, i) => {
    const label = GROUP_LETTERS[i] ?? String(i + 1);
    return {
      groupId: `${prefix}_${i + 1}`,
      name: prefix === "pot" ? `Pote ${label}` : `Grupo ${label}`,
      clubIds: ids,
      standings: createInitialStandings(ids),
    };
  });
}

function makeFixture(
  leagueId: string,
  seasonId: string,
  round: number,
  stage: string,
  matchDate: string,
  homeClubId: string,
  awayClubId: string,
  rng: SeededRng,
): Fixture {
  return {
    id: rng.uuid(),
    leagueId,
    seasonId,
    round,
    stage,
    matchDate,
    homeClubId,
    awayClubId,
    homeGoals: null,
    awayGoals: null,
    weather: null,
    status: "scheduled",
  };
}

/**
 * Paulistão 2026: 4 pots of 4 teams (16 total).
 * Rounds 1-3: intra-pot round robin (3 matches each).
 * Rounds 4-8: exact 5-regular cross-pot pairings (2 + 2 + 1 = 5 matches each).
 * Total: 64 matches, 8 distinct opponents per club, 4 home / 4 away balanced.
 */
export function generatePotsSwissFixtures(
  league: League,
  seasonId: string,
  pots: readonly StateGroupTable[],
  startDate: string,
  endDate: string,
  rng: SeededRng,
): Fixture[] {
  const dates = buildSpreadDates(startDate, endDate, 8);
  const fixtures: Fixture[] = [];
  const homeCount = new Map<string, number>();

  const pushBalanced = (round: number, stage: string, a: string, b: string): void => {
    const ha = homeCount.get(a) ?? 0;
    const hb = homeCount.get(b) ?? 0;
    const [home, away] = ha <= hb ? [a, b] : [b, a];
    homeCount.set(home, (homeCount.get(home) ?? 0) + 1);
    fixtures.push(makeFixture(league.id, seasonId, round, stage, dates[round - 1]!, home, away, rng));
  };

  // Rounds 1-3: Berger intra-pot (each pair in pot of 4 plays once)
  const potPairs: readonly (readonly [readonly [number, number], readonly [number, number]])[] = [
    [[0, 1], [2, 3]],
    [[0, 2], [1, 3]],
    [[0, 3], [1, 2]],
  ];
  for (let r = 0; r < 3; r++) {
    const matches = potPairs[r]!;
    for (const pot of pots) {
      for (const [i, j] of matches) {
        const a = pot.clubIds[i];
        const b = pot.clubIds[j];
        if (a && b) pushBalanced(r + 1, "regular", a, b);
      }
    }
  }

  // Rounds 4-8: exact 5-regular bipartite schedule across the 4 pots
  const crossRounds: readonly (readonly (readonly [number, number, number])[])[] = [
    [[0, 1, 0], [2, 3, 0]], // Round 4
    [[0, 1, 1], [2, 3, 1]], // Round 5
    [[0, 2, 0], [1, 3, 0]], // Round 6
    [[0, 2, 1], [1, 3, 1]], // Round 7
    [[0, 3, 0], [1, 2, 0]], // Round 8
  ];
  for (let r = 0; r < crossRounds.length; r++) {
    for (const [pA, pB, shift] of crossRounds[r]!) {
      const potA = pots[pA]?.clubIds ?? [];
      const potB = pots[pB]?.clubIds ?? [];
      for (let i = 0; i < 4; i++) {
        const a = potA[i];
        const b = potB[(i + shift) % 4];
        if (a && b) pushBalanced(r + 4, "regular", a, b);
      }
    }
  }

  return fixtures.sort((a, b) => a.matchDate.localeCompare(b.matchDate) || a.round - b.round);
}

/**
 * Generates exact cross-group single round-robin fixtures:
 * - 2 groups of size k (RJ, RS, PR, SC, PA, AM T1): k rounds of k games.
 * - 3 groups of size 4 (MG, GO): 8 collision-free rounds of 6 games (48 total).
 */
export function generateCrossGroupFixtures(
  league: League,
  seasonId: string,
  groups: readonly StateGroupTable[],
  startDate: string,
  endDate: string,
  rng: SeededRng,
  stage = "regular",
): Fixture[] {
  const fixtures: Fixture[] = [];
  const homeCount = new Map<string, number>();

  const pushBalanced = (round: number, date: string, a: string, b: string): void => {
    const ha = homeCount.get(a) ?? 0;
    const hb = homeCount.get(b) ?? 0;
    const [home, away] = ha <= hb ? [a, b] : [b, a];
    homeCount.set(home, (homeCount.get(home) ?? 0) + 1);
    fixtures.push(makeFixture(league.id, seasonId, round, stage, date, home, away, rng));
  };

  if (groups.length === 2) {
    const aIds = groups[0]!.clubIds;
    const bIds = groups[1]!.clubIds;
    const k = Math.min(aIds.length, bIds.length);
    const dates = buildSpreadDates(startDate, endDate, k);
    for (let r = 0; r < k; r++) {
      for (let i = 0; i < k; i++) {
        pushBalanced(r + 1, dates[r]!, aIds[i]!, bIds[(i + r) % k]!);
      }
    }
    return fixtures.sort((a, b) => a.matchDate.localeCompare(b.matchDate) || a.round - b.round);
  }

  if (groups.length === 3 && groups.every((g) => g.clubIds.length === 4)) {
    const A = groups[0]!.clubIds;
    const B = groups[1]!.clubIds;
    const C = groups[2]!.clubIds;
    const dates = buildSpreadDates(startDate, endDate, 8);
    // Split each group into low [0,1] and high [2,3]; each round pairs all 6 halves once.
    const schedule: readonly (readonly [readonly string[], readonly string[]])[][] = [
      [[A.slice(0, 2), B.slice(0, 2)], [B.slice(2, 4), C.slice(0, 2)], [C.slice(2, 4), A.slice(2, 4)]],
      [[A.slice(0, 2), B.slice(2, 4)], [B.slice(0, 2), C.slice(2, 4)], [C.slice(0, 2), A.slice(2, 4)]],
      [[A.slice(2, 4), B.slice(0, 2)], [B.slice(2, 4), C.slice(2, 4)], [C.slice(0, 2), A.slice(0, 2)]],
      [[A.slice(2, 4), B.slice(2, 4)], [B.slice(0, 2), C.slice(0, 2)], [C.slice(2, 4), A.slice(0, 2)]],
    ];
    let roundNum = 1;
    for (const block of schedule) {
      for (let shift = 0; shift < 2; shift++) {
        const date = dates[roundNum - 1]!;
        for (const [left, right] of block) {
          pushBalanced(roundNum, date, left[0]!, right[shift]!);
          pushBalanced(roundNum, date, left[1]!, right[1 - shift]!);
        }
        roundNum += 1;
      }
    }
    return fixtures.sort((a, b) => a.matchDate.localeCompare(b.matchDate) || a.round - b.round);
  }

  return fixtures;
}

/**
 * Generates intra-group round-robin fixtures (supports odd group sizes like 5 in CE).
 */
export function generateIntraGroupFixtures(
  league: League,
  seasonId: string,
  groups: readonly StateGroupTable[],
  turns: 1 | 2,
  startDate: string,
  endDate: string,
  rng: SeededRng,
  stagePrefix = "group",
): Fixture[] {
  const maxTeamCount = Math.max(...groups.map((g) => g.clubIds.length), 2);
  const perTurnRounds = maxTeamCount % 2 === 0 ? maxTeamCount - 1 : maxTeamCount;
  const totalRounds = perTurnRounds * turns;
  const dates = buildSpreadDates(startDate, endDate, totalRounds);
  const fixtures: Fixture[] = [];

  groups.forEach((group, gIdx) => {
    const teams = [...group.clubIds];
    if (teams.length < 2) return;
    if (teams.length % 2 !== 0) teams.push("BYE");
    const n = teams.length;
    const roundsLeg = n - 1;
    const rot = [...teams];
    const stage = stagePrefix === "relegation_quad" ? "relegation_quad" : `${stagePrefix}_${gIdx + 1}`;

    for (let r = 0; r < roundsLeg; r++) {
      for (let i = 0; i < n / 2; i++) {
        const a = rot[i];
        const b = rot[n - 1 - i];
        if (!a || !b || a === "BYE" || b === "BYE") continue;
        const swap = r % 2 === 1 && i === 0;
        const h1 = swap ? b : a;
        const a1 = swap ? a : b;
        fixtures.push(makeFixture(league.id, seasonId, r + 1, stage, dates[r]!, h1, a1, rng));
        if (turns === 2) {
          fixtures.push(
            makeFixture(league.id, seasonId, r + 1 + roundsLeg, stage, dates[r + roundsLeg]!, a1, h1, rng),
          );
        }
      }
      const last = rot.pop();
      if (last !== undefined) rot.splice(1, 0, last);
    }
  });

  return fixtures.sort((a, b) => a.matchDate.localeCompare(b.matchDate) || a.round - b.round);
}

export function generateKnockoutTieFixtures(params: {
  readonly leagueId: string;
  readonly seasonId: string;
  readonly stage: string;
  readonly round: number;
  readonly firstLegDate: string;
  readonly betterCampaignClubId: string;
  readonly lowerCampaignClubId: string;
  readonly legs: 1 | 2;
  readonly homeAdvantage: "better_campaign_single" | "better_campaign_second_leg" | "neutral";
  readonly knockoutRule: FixtureKnockoutRule;
  readonly rng: SeededRng;
}): Fixture[] {
  const tieId = params.rng.uuid();
  if (params.legs === 1) {
    return [
      {
        id: params.rng.uuid(),
        leagueId: params.leagueId,
        seasonId: params.seasonId,
        round: params.round,
        stage: params.stage,
        matchDate: params.firstLegDate,
        homeClubId: params.betterCampaignClubId,
        awayClubId: params.lowerCampaignClubId,
        homeGoals: null,
        awayGoals: null,
        leg: 1,
        tieId,
        knockoutRule: params.knockoutRule,
        weather: null,
        status: "scheduled",
      },
    ];
  }

  // Better campaign hosts the decisive 2nd leg when specified.
  const leg1Home =
    params.homeAdvantage === "better_campaign_second_leg"
      ? params.lowerCampaignClubId
      : params.betterCampaignClubId;
  const leg1Away =
    leg1Home === params.betterCampaignClubId
      ? params.lowerCampaignClubId
      : params.betterCampaignClubId;

  return [
    {
      id: params.rng.uuid(),
      leagueId: params.leagueId,
      seasonId: params.seasonId,
      round: params.round,
      stage: params.stage,
      matchDate: params.firstLegDate,
      homeClubId: leg1Home,
      awayClubId: leg1Away,
      homeGoals: null,
      awayGoals: null,
      leg: 1,
      tieId,
      knockoutRule: params.knockoutRule,
      weather: null,
      status: "scheduled",
    },
    {
      id: params.rng.uuid(),
      leagueId: params.leagueId,
      seasonId: params.seasonId,
      round: params.round,
      stage: params.stage,
      matchDate: addDays(params.firstLegDate, 4),
      homeClubId: leg1Away,
      awayClubId: leg1Home,
      homeGoals: null,
      awayGoals: null,
      leg: 2,
      tieId,
      knockoutRule: params.knockoutRule,
      weather: null,
      status: "scheduled",
    },
  ];
}

