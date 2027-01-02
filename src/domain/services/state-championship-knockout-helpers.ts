import type { Club } from "@/domain/entities/club";
import type { Season } from "@/domain/entities/competition";
import type { Fixture } from "@/domain/entities/fixture";
import type {
  KnockoutStageRule,
  StateBerthsResult,
  StateChampionshipRegulation,
  StateGroupTable,
} from "@/domain/entities/state-championship-rules";
import { generateKnockoutTieFixtures } from "@/domain/services/state-schedule-generator";
import { sortStateStandings } from "@/domain/services/state-standings-sorter";
import type { SeededRng } from "@/domain/services/seeded-rng";

export interface TieResolution {
  readonly winnerId: string;
  readonly loserId: string;
}

export function groupFixturesByTie(fixtures: readonly Fixture[]): Fixture[][] {
  const map = new Map<string, Fixture[]>();
  for (const fx of fixtures) {
    const key = fx.tieId ?? fx.id;
    const arr = map.get(key) ?? [];
    arr.push(fx);
    map.set(key, arr);
  }
  return [...map.values()].map((list) =>
    [...list].sort((a, b) => (a.leg ?? 1) - (b.leg ?? 1)),
  );
}

/**
 * Resolves a single-leg or two-leg knockout tie according to its exact rule.
 */
export function resolveKnockoutTieWinner(
  tieFixtures: readonly Fixture[],
  rankIndexByClubId: ReadonlyMap<string, number>,
): TieResolution {
  const sorted = [...tieFixtures].sort((a, b) => (a.leg ?? 1) - (b.leg ?? 1));
  const first = sorted[0]!;
  const clubA = first.homeClubId;
  const clubB = first.awayClubId;

  let goalsA = 0;
  let goalsB = 0;
  for (const fx of sorted) {
    const hg = (fx.homeGoals ?? 0) + (fx.extraTimeHomeGoals ?? 0);
    const ag = (fx.awayGoals ?? 0) + (fx.extraTimeAwayGoals ?? 0);
    if (fx.homeClubId === clubA) {
      goalsA += hg;
      goalsB += ag;
    } else {
      goalsB += hg;
      goalsA += ag;
    }
  }

  if (goalsA > goalsB) return { winnerId: clubA, loserId: clubB };
  if (goalsB > goalsA) return { winnerId: clubB, loserId: clubA };

  const last = sorted[sorted.length - 1]!;
  const ph = last.penaltyHomeGoals ?? 0;
  const pa = last.penaltyAwayGoals ?? 0;
  if (ph !== pa) {
    const penHomeIsA = last.homeClubId === clubA;
    const aWon = penHomeIsA ? ph > pa : pa > ph;
    return aWon
      ? { winnerId: clubA, loserId: clubB }
      : { winnerId: clubB, loserId: clubA };
  }

  const adv = last.knockoutRule?.advantagedClubId;
  if (adv === clubA) return { winnerId: clubA, loserId: clubB };
  if (adv === clubB) return { winnerId: clubB, loserId: clubA };

  const rankA = rankIndexByClubId.get(clubA) ?? 999;
  const rankB = rankIndexByClubId.get(clubB) ?? 999;
  return rankA <= rankB
    ? { winnerId: clubA, loserId: clubB }
    : { winnerId: clubB, loserId: clubA };
}

export function buildOverallRankMap(
  season: Season,
  reg: StateChampionshipRegulation,
  playedFixtures: readonly Fixture[],
): Map<string, number> {
  const sorted = sortStateStandings(season.standings, reg.tiebreakers, playedFixtures);
  const map = new Map<string, number>();
  sorted.forEach((row, idx) => map.set(row.clubId, idx));
  return map;
}

export function orderPairByCampaign(
  a: string,
  b: string,
  rankMap: ReadonlyMap<string, number>,
): [string, string] {
  return (rankMap.get(a) ?? 999) <= (rankMap.get(b) ?? 999) ? [a, b] : [b, a];
}

export function createTieForPair(params: {
  readonly leagueId: string;
  readonly seasonId: string;
  readonly rule: KnockoutStageRule;
  readonly round: number;
  readonly date: string;
  readonly clubA: string;
  readonly clubB: string;
  readonly rankMap: ReadonlyMap<string, number>;
  readonly rng: SeededRng;
  readonly stageOverride?: string;
}): Fixture[] {
  const [better, lower] = orderPairByCampaign(params.clubA, params.clubB, params.rankMap);
  return generateKnockoutTieFixtures({
    leagueId: params.leagueId,
    seasonId: params.seasonId,
    stage: params.stageOverride ?? params.rule.stage,
    round: params.round,
    firstLegDate: params.date,
    betterCampaignClubId: better,
    lowerCampaignClubId: lower,
    legs: params.rule.legs,
    homeAdvantage: params.rule.homeAdvantage,
    knockoutRule: {
      legs: params.rule.legs,
      tieBreaker: params.rule.tieBreaker,
      advantagedClubId: params.rule.tieBreaker === "campaign_advantage" ? better : null,
      extraTime: params.rule.extraTime,
      awayGoalsRule: params.rule.awayGoalsRule,
    },
    rng: params.rng,
  });
}

export function getSortedGroups(
  groups: readonly StateGroupTable[],
  reg: StateChampionshipRegulation,
  playedFixtures: readonly Fixture[],
): StateGroupTable[] {
  return groups.map((g) => ({
    ...g,
    standings: sortStateStandings(g.standings, reg.tiebreakers, playedFixtures),
  }));
}

export function computeStateBerths(
  reg: StateChampionshipRegulation,
  championClubId: string | null,
  runnerUpClubId: string | null,
  overallSortedIds: readonly string[],
  clubs: readonly Club[],
  fifthPlaceClubId?: string | null,
): StateBerthsResult {
  const ordered: string[] = [];
  const pushUnique = (id: string | null | undefined) => {
    if (id && !ordered.includes(id)) ordered.push(id);
  };
  pushUnique(championClubId);
  pushUnique(runnerUpClubId);
  pushUnique(fifthPlaceClubId);
  for (const id of overallSortedIds) pushUnique(id);

  const clubById = new Map(clubs.map((c) => [c.id, c]));
  const copaDoBrasil = ordered.slice(0, reg.berths.copaDoBrasilSlots);

  // Série D berths go to the highest-placed clubs NOT already in national Série A/B/C
  const serieDCandidates = ordered.filter((id) => {
    const club = clubById.get(id);
    if (!club) return false;
    return club.leagueId === null;
  });
  const serieD =
    serieDCandidates.length > 0
      ? serieDCandidates.slice(0, reg.berths.serieDSlots)
      : ordered.slice(0, reg.berths.serieDSlots);

  const regionalCup =
    reg.berths.regionalCup && reg.berths.regionalCupSlots > 0
      ? ordered.slice(0, reg.berths.regionalCupSlots)
      : [];

  return { copaDoBrasil, serieD, regionalCup };
}

