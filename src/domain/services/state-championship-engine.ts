import type { NewsHeadline } from "@/domain/entities/award";
import type { Club } from "@/domain/entities/club";
import type { League, Season } from "@/domain/entities/competition";
import type { Fixture } from "@/domain/entities/fixture";
import { createEmptySeasonStats, type Player } from "@/domain/entities/player";
import type {
  KnockoutStageRule,
  StateChampionshipRegulation,
  StateCode,
  StateGroupTable,
  StateSeasonState,
} from "@/domain/entities/state-championship-rules";
import { createInitialStandings } from "@/domain/services/calendar-scheduler";
import { simulateMatch } from "@/domain/services/match-simulator";
import { addDays, clamp, createSeededRng, type SeededRng } from "@/domain/services/seeded-rng";
import {
  getOfficialStateQualifyCount,
  getStateChampionshipRegulation,
} from "@/domain/services/state-championship-regulations";
import {
  buildOverallRankMap,
  computeStateBerths,
  createTieForPair,
  getSortedGroups,
  groupFixturesByTie,
  resolveKnockoutTieWinner,
} from "@/domain/services/state-championship-knockout-helpers";
import {
  assignClubsToGroups,
  generateCrossGroupFixtures,
  generateIntraGroupFixtures,
  generatePotsSwissFixtures,
} from "@/domain/services/state-schedule-generator";
import {
  applyMatchToStandingsWithCards,
  sortStateStandings,
} from "@/domain/services/state-standings-sorter";

export interface StateInitResult {
  readonly season: Season;
  readonly fixtures: Fixture[];
}

export interface StateAdvanceResult {
  readonly season: Season;
  readonly newFixtures: Fixture[];
  readonly updatedClubs: Club[];
  readonly news: NewsHeadline[];
}

function getStageRule(reg: StateChampionshipRegulation, stage: string): KnockoutStageRule {
  return (
    reg.knockoutStages.find((k) => k.stage === stage) ?? {
      stage: "final",
      legs: 1,
      tieBreaker: "penalties",
      homeAdvantage: "better_campaign_single",
      pairingMode: "olympic_overall",
      extraTime: false,
      awayGoalsRule: false,
    }
  );
}

function updateGroupList(
  list: readonly StateGroupTable[] | undefined,
  fx: Fixture,
  hy: number,
  hr: number,
  ay: number,
  ar: number,
): readonly StateGroupTable[] | undefined {
  if (!list) return undefined;
  return list.map((g) => {
    const hasHome = g.clubIds.includes(fx.homeClubId);
    const hasAway = g.clubIds.includes(fx.awayClubId);
    if (!hasHome && !hasAway) return g;
    return {
      ...g,
      standings: applyMatchToStandingsWithCards(
        g.standings,
        fx.homeClubId,
        fx.awayClubId,
        fx.homeGoals ?? 0,
        fx.awayGoals ?? 0,
        hy,
        hr,
        ay,
        ar,
      ),
    };
  });
}

function isRelegationStage(stage: string): boolean {
  return stage === "relegation_quad" || stage === "relegation_playoff";
}

function isSecondaryStage(stage: string): boolean {
  return stage === "secondary_semi" || stage === "secondary_final" || stage === "fifth_place" || stage === "third_place";
}

export function initializeStateChampionshipSeason(
  league: League,
  season: Season,
  clubIds: readonly string[],
  clubRepById: ReadonlyMap<string, number>,
  rng: SeededRng,
): StateInitResult {
  const reg = getStateChampionshipRegulation(league.stateCode);
  if (!reg) {
    return { season, fixtures: [] };
  }

  let groups: StateGroupTable[] = [];
  let turn1Groups: StateGroupTable[] | undefined;
  let fixtures: Fixture[] = [];
  let phase: StateSeasonState["phase"] = "phase1";
  const fp = reg.firstPhase;

  if (fp.kind === "single_table_rr") {
    const g: StateGroupTable = {
      groupId: "group_1",
      name: "Classificação Geral",
      clubIds: [...clubIds],
      standings: createInitialStandings(clubIds),
    };
    groups = [g];
    fixtures = generateIntraGroupFixtures(league, season.id, [g], fp.turns, season.startDate, season.endDate, rng, "regular");
    // Normalize single-table stage name to "regular"
    fixtures = fixtures.map((f) => ({ ...f, stage: "regular" }));
  } else if (fp.kind === "pots_swiss_single_table") {
    groups = assignClubsToGroups(clubIds, [4, 4, 4, 4], clubRepById, "pot");
    fixtures = generatePotsSwissFixtures(league, season.id, groups, season.startDate, season.endDate, rng);
  } else if (fp.kind === "groups_cross_play") {
    groups = assignClubsToGroups(clubIds, fp.groupSizes, clubRepById, "group");
    fixtures = generateCrossGroupFixtures(league, season.id, groups, season.startDate, season.endDate, rng, "regular");
  } else if (fp.kind === "groups_intra_play") {
    groups = assignClubsToGroups(clubIds, fp.groupSizes, clubRepById, "group");
    fixtures = generateIntraGroupFixtures(league, season.id, groups, fp.turns, season.startDate, season.endDate, rng, "group");
  } else if (fp.kind === "two_turns_with_groups") {
    phase = "turn1_groups";
    groups = assignClubsToGroups(clubIds, fp.groupSizes, clubRepById, "group");
    turn1Groups = groups.map((g) => ({ ...g, standings: createInitialStandings(g.clubIds) }));
    const t1End = addDays(season.startDate, 16);
    fixtures = generateCrossGroupFixtures(league, season.id, turn1Groups, season.startDate, t1End, rng, "turn1_group");
  }

  return {
    season: {
      ...season,
      standings: createInitialStandings(clubIds),
      stateTournament: {
        stateCode: reg.stateCode,
        phase,
        groups,
        turn1Groups,
        secondaryTrophyWinners: {},
        relegatedClubIds: [],
      },
    },
    fixtures,
  };
}

export function recordStateMatchResult(
  season: Season,
  fixture: Fixture,
  homeYellows = 0,
  homeReds = 0,
  awayYellows = 0,
  awayReds = 0,
): Season {
  const st = season.stateTournament;
  if (!st) {
    return {
      ...season,
      standings: applyMatchToStandingsWithCards(
        season.standings,
        fixture.homeClubId,
        fixture.awayClubId,
        fixture.homeGoals ?? 0,
        fixture.awayGoals ?? 0,
        homeYellows,
        homeReds,
        awayYellows,
        awayReds,
      ),
    };
  }

  const stage = fixture.stage;
  if (stage === "relegation_quad" && st.relegationTable) {
    return {
      ...season,
      stateTournament: {
        ...st,
        relegationTable: {
          ...st.relegationTable,
          standings: applyMatchToStandingsWithCards(
            st.relegationTable.standings,
            fixture.homeClubId,
            fixture.awayClubId,
            fixture.homeGoals ?? 0,
            fixture.awayGoals ?? 0,
            homeYellows,
            homeReds,
            awayYellows,
            awayReds,
          ),
        },
      },
    };
  }

  const isPhase1 = stage === "regular" || stage.startsWith("group_");
  const isTurn1 = stage.startsWith("turn1_group");
  const isTurn2 = stage.startsWith("turn2_group");
  const isPhase2 = stage.startsWith("phase2_group");

  if (!isPhase1 && !isTurn1 && !isTurn2 && !isPhase2) return season;

  const updatedOverall = applyMatchToStandingsWithCards(
    season.standings,
    fixture.homeClubId,
    fixture.awayClubId,
    fixture.homeGoals ?? 0,
    fixture.awayGoals ?? 0,
    homeYellows,
    homeReds,
    awayYellows,
    awayReds,
  );

  return {
    ...season,
    standings: isPhase2 ? season.standings : updatedOverall,
    stateTournament: {
      ...st,
      groups: isPhase1
        ? (updateGroupList(st.groups, fixture, homeYellows, homeReds, awayYellows, awayReds) ?? st.groups)
        : st.groups,
      phase2Groups: isPhase2
        ? updateGroupList(st.phase2Groups, fixture, homeYellows, homeReds, awayYellows, awayReds)
        : st.phase2Groups,
      turn1Groups: isTurn1
        ? updateGroupList(st.turn1Groups, fixture, homeYellows, homeReds, awayYellows, awayReds)
        : st.turn1Groups,
      turn2Groups: isTurn2
        ? updateGroupList(st.turn2Groups, fixture, homeYellows, homeReds, awayYellows, awayReds)
        : st.turn2Groups,
    },
  };
}

function buildRelegationFixtures(
  league: League,
  season: Season,
  reg: StateChampionshipRegulation,
  st: StateSeasonState,
  overallSortedIds: readonly string[],
  rankMap: ReadonlyMap<string, number>,
  baseDate: string,
  played: readonly Fixture[],
  rng: SeededRng,
): { fixtures: Fixture[]; table?: StateGroupTable; directRelegated: string[] } {
  const rRule = reg.relegation;
  if (rRule.kind === "direct_bottom_overall") {
    const immune = new Set<string>();
    if (rRule.immuneTurnChampions) {
      if (st.turn1ChampionClubId) immune.add(st.turn1ChampionClubId);
      if (st.turn2ChampionClubId) immune.add(st.turn2ChampionClubId);
    }
    const candidates = [...overallSortedIds].reverse().filter((id) => !immune.has(id));
    return { fixtures: [], directRelegated: candidates.slice(0, rRule.count) };
  }

  if (rRule.kind === "relegation_quadrangular") {
    const sortedGroups = getSortedGroups(st.groups, reg, played);
    const relClubs: string[] = [];
    for (const g of sortedGroups) {
      relClubs.push(...g.standings.slice(-rRule.fromPerGroupBottom).map((r) => r.clubId));
    }
    const table: StateGroupTable = {
      groupId: "relegation_quad",
      name: rRule.name,
      clubIds: relClubs,
      standings: createInitialStandings(relClubs),
    };
    const qFixtures = generateIntraGroupFixtures(
      league,
      season.id,
      [table],
      rRule.turns,
      addDays(baseDate, 4),
      addDays(baseDate, rRule.turns === 2 ? 26 : 14),
      rng,
      "relegation_quad",
    );
    return { fixtures: qFixtures, table, directRelegated: [] };
  }

  // relegation_playoff_pairs (PR Torneio da Morte, MA 6x7, GO 10x11)
  const directRelegated = rRule.directBottomCount > 0 ? overallSortedIds.slice(-rRule.directBottomCount) : [];
  const playoffFixtures: Fixture[] = [];
  for (const [rankA, rankB] of rRule.pairs) {
    const cA = overallSortedIds[rankA - 1];
    const cB = overallSortedIds[rankB - 1];
    if (!cA || !cB) continue;
    playoffFixtures.push(
      ...createTieForPair({
        leagueId: league.id,
        seasonId: season.id,
        rule: {
          stage: "relegation_playoff",
          legs: rRule.legs,
          tieBreaker: rRule.tieBreaker,
          homeAdvantage: rRule.legs === 2 ? "better_campaign_second_leg" : "better_campaign_single",
          pairingMode: "olympic_overall",
          extraTime: false,
          awayGoalsRule: false,
        },
        round: 1,
        date: addDays(baseDate, 4),
        clubA: cA,
        clubB: cB,
        rankMap,
        rng,
        stageOverride: "relegation_playoff",
      }),
    );
  }
  return { fixtures: playoffFixtures, directRelegated };
}

function advanceAmazonense(
  league: League,
  season: Season,
  reg: StateChampionshipRegulation,
  st: StateSeasonState,
  seasonFixtures: readonly Fixture[],
  clubs: readonly Club[],
  upToDate: string,
  rng: SeededRng,
): StateAdvanceResult {
  const news: NewsHeadline[] = [];
  const nextFixtures: Fixture[] = [];
  const clubMap = new Map(clubs.map((c) => [c.id, c]));
  const played = seasonFixtures.filter((f) => f.status === "played");
  const rankMap = buildOverallRankMap(season, reg, played);
  const lastDate = seasonFixtures.reduce((max, f) => (f.matchDate > max ? f.matchDate : max), upToDate);
  const nextDate = addDays(lastDate > upToDate ? lastDate : upToDate, 4);
  const byStage = (s: string) => seasonFixtures.filter((f) => f.stage === s);
  const allPlayed = (list: readonly Fixture[]) => list.length > 0 && list.every((f) => f.status === "played");

  const startTurnKnockout = (turn: 1 | 2, turnGroups: readonly StateGroupTable[]): Fixture[] => {
    const sg = getSortedGroups(turnGroups, reg, played);
    const gA = sg[0]!.standings.map((r) => r.clubId);
    const gB = sg[1]!.standings.map((r) => r.clubId);
    const rule = getStageRule(reg, turn === 1 ? "turn1_playoff" : "turn2_playoff");
    return [
      ...createTieForPair({ leagueId: league.id, seasonId: season.id, rule, round: 1, date: nextDate, clubA: gA[1]!, clubB: gA[2]!, rankMap, rng }),
      ...createTieForPair({ leagueId: league.id, seasonId: season.id, rule, round: 1, date: nextDate, clubA: gB[1]!, clubB: gB[2]!, rankMap, rng }),
    ];
  };

  if (st.phase === "turn1_groups" && allPlayed(byStage("turn1_group"))) {
    nextFixtures.push(...startTurnKnockout(1, st.turn1Groups ?? st.groups));
    return { season: { ...season, stateTournament: { ...st, phase: "turn1_knockout" } }, newFixtures: nextFixtures, updatedClubs: [...clubMap.values()], news };
  }

  const handleTurnKnockout = (turn: 1 | 2): StateAdvanceResult | null => {
    const pStage = turn === 1 ? "turn1_playoff" : "turn2_playoff";
    const sStage = turn === 1 ? "turn1_semi" : "turn2_semi";
    const fStage = turn === 1 ? "turn1_final" : "turn2_final";
    const tGroups = getSortedGroups((turn === 1 ? st.turn1Groups : st.turn2Groups) ?? st.groups, reg, played);
    const playoffs = byStage(pStage);
    const semis = byStage(sStage);
    const finals = byStage(fStage);

    if (finals.length === 0 && semis.length === 0 && allPlayed(playoffs)) {
      const ties = groupFixturesByTie(playoffs);
      const winA = resolveKnockoutTieWinner(ties[0]!, rankMap).winnerId;
      const winB = resolveKnockoutTieWinner(ties[1]!, rankMap).winnerId;
      const leadA = tGroups[0]!.standings[0]!.clubId;
      const leadB = tGroups[1]!.standings[0]!.clubId;
      const rule = getStageRule(reg, sStage);
      nextFixtures.push(
        ...createTieForPair({ leagueId: league.id, seasonId: season.id, rule, round: 2, date: nextDate, clubA: leadA, clubB: winB, rankMap, rng }),
        ...createTieForPair({ leagueId: league.id, seasonId: season.id, rule, round: 2, date: nextDate, clubA: leadB, clubB: winA, rankMap, rng }),
      );
      return { season, newFixtures: nextFixtures, updatedClubs: [...clubMap.values()], news };
    }
    if (finals.length === 0 && allPlayed(semis)) {
      const winners = groupFixturesByTie(semis).map((t) => resolveKnockoutTieWinner(t, rankMap).winnerId);
      const rule = getStageRule(reg, fStage);
      nextFixtures.push(
        ...createTieForPair({ leagueId: league.id, seasonId: season.id, rule, round: 3, date: nextDate, clubA: winners[0]!, clubB: winners[1]!, rankMap, rng }),
      );
      return { season, newFixtures: nextFixtures, updatedClubs: [...clubMap.values()], news };
    }
    if (allPlayed(finals)) {
      const res = resolveKnockoutTieWinner(finals, rankMap);
      const trophyKey = turn === 1 ? "turno_1" : "turno_2";
      const nextWinners = { ...st.secondaryTrophyWinners, [trophyKey]: res.winnerId };
      if (turn === 1) {
        const t2Groups = st.groups.map((g) => ({ ...g, standings: createInitialStandings(g.clubIds) }));
        nextFixtures.push(
          ...generateIntraGroupFixtures(league, season.id, t2Groups, 1, nextDate, addDays(nextDate, 12), rng, "turn2_group"),
        );
        return {
          season: { ...season, stateTournament: { ...st, phase: "turn2_groups", turn2Groups: t2Groups, turn1ChampionClubId: res.winnerId, secondaryTrophyWinners: nextWinners } },
          newFixtures: nextFixtures,
          updatedClubs: [...clubMap.values()],
          news,
        };
      }
      const overallSorted = sortStateStandings(season.standings, reg.tiebreakers, played).map((r) => r.clubId);
      const t1Champ = st.turn1ChampionClubId ?? res.winnerId;
      const immune = new Set([t1Champ, res.winnerId]);
      const relegated = [...overallSorted].reverse().filter((id) => !immune.has(id)).slice(0, 1);

      if (t1Champ === res.winnerId) {
        const champ = clubMap.get(res.winnerId);
        if (champ) clubMap.set(champ.id, { ...champ, reputation: clamp(champ.reputation + 2, 15, 99) });
        const berths = computeStateBerths(reg, res.winnerId, res.loserId, overallSorted, [...clubMap.values()]);
        return {
          season: { ...season, status: "completed", championClubId: res.winnerId, stateTournament: { ...st, phase: "completed", turn2ChampionClubId: res.winnerId, runnerUpClubId: res.loserId, secondaryTrophyWinners: nextWinners, relegatedClubIds: relegated, berths } },
          newFixtures: [],
          updatedClubs: [...clubMap.values()],
          news,
        };
      }
      nextFixtures.push(
        ...createTieForPair({ leagueId: league.id, seasonId: season.id, rule: getStageRule(reg, "overall_final"), round: 4, date: nextDate, clubA: t1Champ, clubB: res.winnerId, rankMap, rng }),
      );
      return {
        season: { ...season, stateTournament: { ...st, phase: "overall_final", turn2ChampionClubId: res.winnerId, secondaryTrophyWinners: nextWinners, relegatedClubIds: relegated } },
        newFixtures: nextFixtures,
        updatedClubs: [...clubMap.values()],
        news,
      };
    }
    return null;
  };

  if (st.phase === "turn1_knockout") {
    return handleTurnKnockout(1) ?? { season, newFixtures: [], updatedClubs: [...clubMap.values()], news };
  }
  if (st.phase === "turn2_groups" && allPlayed(seasonFixtures.filter((f) => f.stage.startsWith("turn2_group")))) {
    nextFixtures.push(...startTurnKnockout(2, st.turn2Groups ?? st.groups));
    return { season: { ...season, stateTournament: { ...st, phase: "turn2_knockout" } }, newFixtures: nextFixtures, updatedClubs: [...clubMap.values()], news };
  }
  if (st.phase === "turn2_knockout") {
    return handleTurnKnockout(2) ?? { season, newFixtures: [], updatedClubs: [...clubMap.values()], news };
  }
  if (st.phase === "overall_final" && allPlayed(byStage("overall_final"))) {
    const res = resolveKnockoutTieWinner(byStage("overall_final"), rankMap);
    const overallSorted = sortStateStandings(season.standings, reg.tiebreakers, played).map((r) => r.clubId);
    const berths = computeStateBerths(reg, res.winnerId, res.loserId, overallSorted, [...clubMap.values()]);
    const champ = clubMap.get(res.winnerId);
    if (champ) clubMap.set(champ.id, { ...champ, reputation: clamp(champ.reputation + 2, 15, 99) });
    return {
      season: { ...season, status: "completed", championClubId: res.winnerId, stateTournament: { ...st, phase: "completed", runnerUpClubId: res.loserId, berths } },
      newFixtures: [],
      updatedClubs: [...clubMap.values()],
      news,
    };
  }
  return { season, newFixtures: [], updatedClubs: [...clubMap.values()], news };
}

export function advanceStateChampionshipSeason(
  league: League,
  season: Season,
  seasonFixtures: readonly Fixture[],
  clubs: readonly Club[],
  upToDate: string,
  rng: SeededRng,
): StateAdvanceResult {
  const st = season.stateTournament;
  const reg = getStateChampionshipRegulation(league.stateCode);
  if (!st || !reg || season.status === "completed") {
    return { season, newFixtures: [], updatedClubs: [...clubs], news: [] };
  }
  if (reg.firstPhase.kind === "two_turns_with_groups") {
    return advanceAmazonense(league, season, reg, st, seasonFixtures, clubs, upToDate, rng);
  }

  const clubMap = new Map(clubs.map((c) => [c.id, c]));
  const played = seasonFixtures.filter((f) => f.status === "played");
  const rankMap = buildOverallRankMap(season, reg, played);
  const overallSorted = sortStateStandings(season.standings, reg.tiebreakers, played).map((r) => r.clubId);
  const lastDate = seasonFixtures.reduce((max, f) => (f.matchDate > max ? f.matchDate : max), upToDate);
  const nextDate = addDays(lastDate > upToDate ? lastDate : upToDate, 4);
  const newFixtures: Fixture[] = [];
  const news: NewsHeadline[] = [];
  const byStage = (stage: string) => seasonFixtures.filter((f) => f.stage === stage);
  const allPlayed = (list: readonly Fixture[]) => list.length > 0 && list.every((f) => f.status === "played");

  let nextSt: StateSeasonState = st;
  let nextChampionId = season.championClubId;

  // Phase 1 -> Phase 2 groups (CE) OR Knockout + Relegation mini-tournaments
  if (st.phase === "phase1") {
    const p1 = seasonFixtures.filter((f) => f.stage === "regular" || f.stage.startsWith("group_"));
    if (!allPlayed(p1)) return { season, newFixtures: [], updatedClubs: [...clubMap.values()], news };

    const rel = buildRelegationFixtures(league, season, reg, st, overallSorted, rankMap, nextDate, played, rng);
    newFixtures.push(...rel.fixtures);
    const trophyWinners = { ...st.secondaryTrophyWinners };
    for (const tr of reg.secondaryTrophies) {
      if (tr.kind === "first_phase_leader" && overallSorted[0]) {
        trophyWinners[tr.id] = overallSorted[0];
      }
      if (tr.kind === "rank_playoff_5_to_8" && overallSorted.length >= 8) {
        const sRule: KnockoutStageRule = { stage: "secondary_semi", legs: 2, tieBreaker: "penalties", homeAdvantage: "better_campaign_second_leg", pairingMode: "olympic_overall", extraTime: false, awayGoalsRule: false };
        newFixtures.push(
          ...createTieForPair({ leagueId: league.id, seasonId: season.id, rule: sRule, round: 1, date: nextDate, clubA: overallSorted[4]!, clubB: overallSorted[7]!, rankMap, rng, stageOverride: "secondary_semi" }),
          ...createTieForPair({ leagueId: league.id, seasonId: season.id, rule: sRule, round: 1, date: nextDate, clubA: overallSorted[5]!, clubB: overallSorted[6]!, rankMap, rng, stageOverride: "secondary_semi" }),
        );
      }
    }

    if (reg.secondGroupPhase?.kind === "cearense_second_phase") {
      const sg = getSortedGroups(st.groups, reg, played);
      const grpC: StateGroupTable = { groupId: "phase2_1", name: "Grupo C", clubIds: sg[0]!.standings.slice(0, 3).map((r) => r.clubId), standings: createInitialStandings(sg[0]!.standings.slice(0, 3).map((r) => r.clubId)) };
      const grpD: StateGroupTable = { groupId: "phase2_2", name: "Grupo D", clubIds: sg[1]!.standings.slice(0, 3).map((r) => r.clubId), standings: createInitialStandings(sg[1]!.standings.slice(0, 3).map((r) => r.clubId)) };
      newFixtures.push(...generateCrossGroupFixtures(league, season.id, [grpC, grpD], nextDate, addDays(nextDate, 10), rng, "phase2_group"));
      nextSt = { ...st, phase: "phase2_groups", phase2Groups: [grpC, grpD], relegationTable: rel.table, relegatedClubIds: rel.directRelegated, secondaryTrophyWinners: trophyWinners };
      return { season: { ...season, stateTournament: nextSt }, newFixtures, updatedClubs: [...clubMap.values()], news };
    }

    const firstKo = reg.knockoutStages[0]!;
    const q = reg.qualification;
    if (q.mode === "top_overall") {
      const top = overallSorted.slice(0, q.count);
      for (let i = 0; i < Math.floor(top.length / 2); i++) {
        newFixtures.push(...createTieForPair({ leagueId: league.id, seasonId: season.id, rule: firstKo, round: 1, date: nextDate, clubA: top[i]!, clubB: top[top.length - 1 - i]!, rankMap, rng }));
      }
    } else if (q.mode === "top_per_group") {
      const sg = getSortedGroups(st.groups, reg, played);
      const gA = sg[0]!.standings.slice(0, q.perGroup).map((r) => r.clubId);
      const gB = sg[1]!.standings.slice(0, q.perGroup).map((r) => r.clubId);
      newFixtures.push(
        ...createTieForPair({ leagueId: league.id, seasonId: season.id, rule: firstKo, round: 1, date: nextDate, clubA: gA[0]!, clubB: gA[3]!, rankMap, rng }),
        ...createTieForPair({ leagueId: league.id, seasonId: season.id, rule: firstKo, round: 1, date: nextDate, clubA: gA[1]!, clubB: gA[2]!, rankMap, rng }),
        ...createTieForPair({ leagueId: league.id, seasonId: season.id, rule: firstKo, round: 1, date: nextDate, clubA: gB[0]!, clubB: gB[3]!, rankMap, rng }),
        ...createTieForPair({ leagueId: league.id, seasonId: season.id, rule: firstKo, round: 1, date: nextDate, clubA: gB[1]!, clubB: gB[2]!, rankMap, rng }),
      );
    } else if (q.mode === "group_leaders_plus_best_runners_up") {
      const sg = getSortedGroups(st.groups, reg, played);
      const leaders = sg.map((g) => g.standings[0]!.clubId);
      const runners = sg.map((g) => g.standings[1]!).sort((a, b) => sortStateStandings([a, b], reg.tiebreakers, played)[0]!.clubId === a.clubId ? -1 : 1);
      const qual = [...leaders, ...runners.slice(0, q.bestRunnersUp).map((r) => r.clubId)].sort(
        (a, b) => (rankMap.get(a) ?? 999) - (rankMap.get(b) ?? 999),
      );
      newFixtures.push(
        ...createTieForPair({ leagueId: league.id, seasonId: season.id, rule: firstKo, round: 1, date: nextDate, clubA: qual[0]!, clubB: qual[3]!, rankMap, rng }),
        ...createTieForPair({ leagueId: league.id, seasonId: season.id, rule: firstKo, round: 1, date: nextDate, clubA: qual[1]!, clubB: qual[2]!, rankMap, rng }),
      );
    } else if (q.mode === "bye_plus_playoff") {
      const pClubs = overallSorted.slice(q.playoffFromRank - 1, q.playoffToRank);
      for (let i = 0; i < Math.floor(pClubs.length / 2); i++) {
        newFixtures.push(...createTieForPair({ leagueId: league.id, seasonId: season.id, rule: firstKo, round: 1, date: nextDate, clubA: pClubs[i]!, clubB: pClubs[pClubs.length - 1 - i]!, rankMap, rng }));
      }
    }

    nextSt = { ...st, phase: "knockout", relegationTable: rel.table, relegatedClubIds: rel.directRelegated, secondaryTrophyWinners: trophyWinners };
    return { season: { ...season, stateTournament: nextSt }, newFixtures, updatedClubs: [...clubMap.values()], news };
  }

  // CE Phase 2 groups -> Semis + 5th place playoff
  if (st.phase === "phase2_groups" && allPlayed(byStage("phase2_group"))) {
    const p2 = getSortedGroups(st.phase2Groups ?? [], reg, played);
    const cTop = p2[0]!.standings.map((r) => r.clubId);
    const dTop = p2[1]!.standings.map((r) => r.clubId);
    const semiRule = getStageRule(reg, "semi");
    newFixtures.push(
      ...createTieForPair({ leagueId: league.id, seasonId: season.id, rule: semiRule, round: 1, date: nextDate, clubA: cTop[0]!, clubB: cTop[1]!, rankMap, rng }),
      ...createTieForPair({ leagueId: league.id, seasonId: season.id, rule: semiRule, round: 1, date: nextDate, clubA: dTop[0]!, clubB: dTop[1]!, rankMap, rng }),
      ...createTieForPair({ leagueId: league.id, seasonId: season.id, rule: { stage: "fifth_place", legs: 1, tieBreaker: "penalties", homeAdvantage: "better_campaign_single", pairingMode: "olympic_overall", extraTime: false, awayGoalsRule: false }, round: 1, date: nextDate, clubA: cTop[2]!, clubB: dTop[2]!, rankMap, rng, stageOverride: "fifth_place" }),
    );
    return { season: { ...season, stateTournament: { ...st, phase: "knockout" } }, newFixtures, updatedClubs: [...clubMap.values()], news };
  }

  // Advance main knockout bracket
  const koStageNames = reg.knockoutStages.map((k) => k.stage);
  const activeStage = [...koStageNames].reverse().find((name) => byStage(name).length > 0);
  if (activeStage && allPlayed(byStage(activeStage))) {
    const stageIdx = koStageNames.indexOf(activeStage);
    const ties = groupFixturesByTie(byStage(activeStage));
    const resolutions = ties.map((t) => resolveKnockoutTieWinner(t, rankMap));

    if (activeStage === "final") {
      const fin = resolutions[0]!;
      nextChampionId = fin.winnerId;
      nextSt = { ...nextSt, runnerUpClubId: fin.loserId };
    } else if (stageIdx < koStageNames.length - 1) {
      const nextRule = reg.knockoutStages[stageIdx + 1]!;
      if (byStage(nextRule.stage).length === 0) {
        let contenders = resolutions.map((r) => r.winnerId);
        if (activeStage === "quarter" && reg.secondaryTrophies.some((t) => t.kind === "qf_losers_cup") && byStage("secondary_semi").length === 0) {
          const losers = resolutions.map((r) => r.loserId);
          const sRule: KnockoutStageRule = { stage: "secondary_semi", legs: 2, tieBreaker: "penalties", homeAdvantage: "better_campaign_second_leg", pairingMode: "olympic_overall", extraTime: false, awayGoalsRule: false };
          newFixtures.push(
            ...createTieForPair({ leagueId: league.id, seasonId: season.id, rule: sRule, round: 1, date: nextDate, clubA: losers[0]!, clubB: losers[3]!, rankMap, rng, stageOverride: "secondary_semi" }),
            ...createTieForPair({ leagueId: league.id, seasonId: season.id, rule: sRule, round: 1, date: nextDate, clubA: losers[1]!, clubB: losers[2]!, rankMap, rng, stageOverride: "secondary_semi" }),
          );
        }
        if (reg.qualification.mode === "bye_plus_playoff" && nextRule.stage === "semi") {
          contenders = [...overallSorted.slice(0, reg.qualification.directToSemi), ...contenders];
          contenders.sort((a, b) => (rankMap.get(a) ?? 999) - (rankMap.get(b) ?? 999));
        } else if (nextRule.pairingMode === "reseed_overall") {
          contenders.sort((a, b) => (rankMap.get(a) ?? 999) - (rankMap.get(b) ?? 999));
        } else if (nextRule.pairingMode === "cross_group" && contenders.length === 4) {
          contenders = [contenders[0]!, contenders[3]!, contenders[2]!, contenders[1]!];
        }
        for (let i = 0; i < Math.floor(contenders.length / 2); i++) {
          const pairA = contenders[i]!;
          const pairB =
            nextRule.pairingMode === "cross_group" && contenders.length === 4
              ? contenders[i + 2]!
              : contenders[contenders.length - 1 - i]!;
          if (nextRule.pairingMode === "cross_group" && contenders.length === 4 && i >= 2) break;
          newFixtures.push(...createTieForPair({ leagueId: league.id, seasonId: season.id, rule: nextRule, round: stageIdx + 2, date: nextDate, clubA: pairA, clubB: pairB, rankMap, rng }));
        }
        if (activeStage === "semi" && reg.thirdPlaceMatch && byStage("third_place").length === 0 && resolutions.length === 2) {
          newFixtures.push(...createTieForPair({ leagueId: league.id, seasonId: season.id, rule: reg.thirdPlaceMatch, round: stageIdx + 2, date: nextDate, clubA: resolutions[0]!.loserId, clubB: resolutions[1]!.loserId, rankMap, rng, stageOverride: "third_place" }));
        }
      }
    }
  }

  // Advance secondary trophy brackets & placement matches
  if (byStage("secondary_semi").length > 0 && allPlayed(byStage("secondary_semi")) && byStage("secondary_final").length === 0) {
    const winners = groupFixturesByTie(byStage("secondary_semi")).map((t) => resolveKnockoutTieWinner(t, rankMap).winnerId);
    newFixtures.push(...createTieForPair({ leagueId: league.id, seasonId: season.id, rule: { stage: "secondary_final", legs: 2, tieBreaker: "penalties", homeAdvantage: "better_campaign_second_leg", pairingMode: "olympic_overall", extraTime: false, awayGoalsRule: false }, round: 2, date: nextDate, clubA: winners[0]!, clubB: winners[1]!, rankMap, rng, stageOverride: "secondary_final" }));
  }
  if (byStage("secondary_final").length > 0 && allPlayed(byStage("secondary_final"))) {
    const secRule = reg.secondaryTrophies.find((t) => t.kind === "rank_playoff_5_to_8" || t.kind === "qf_losers_cup");
    if (secRule && !nextSt.secondaryTrophyWinners[secRule.id]) {
      const w = resolveKnockoutTieWinner(byStage("secondary_final"), rankMap).winnerId;
      nextSt = { ...nextSt, secondaryTrophyWinners: { ...nextSt.secondaryTrophyWinners, [secRule.id]: w } };
    }
  }
  if (byStage("third_place").length > 0 && allPlayed(byStage("third_place")) && !nextSt.thirdPlaceClubId) {
    nextSt = { ...nextSt, thirdPlaceClubId: resolveKnockoutTieWinner(byStage("third_place"), rankMap).winnerId };
  }
  if (byStage("fifth_place").length > 0 && allPlayed(byStage("fifth_place")) && !nextSt.fifthPlaceClubId) {
    nextSt = { ...nextSt, fifthPlaceClubId: resolveKnockoutTieWinner(byStage("fifth_place"), rankMap).winnerId };
  }

  // Finalize relegation mini-tournaments when completed
  const relFixtures = seasonFixtures.filter((f) => isRelegationStage(f.stage));
  const relPending = relFixtures.some((f) => f.status !== "played");
  if (!relPending && relFixtures.length > 0 && nextSt.relegatedClubIds.length < (reg.relegation.kind === "relegation_quadrangular" ? reg.relegation.relegatedCount : reg.relegation.kind === "relegation_playoff_pairs" ? reg.relegation.directBottomCount + reg.relegation.pairs.length : 0)) {
    if (reg.relegation.kind === "relegation_quadrangular" && nextSt.relegationTable) {
      const sortedQuad = sortStateStandings(nextSt.relegationTable.standings, reg.tiebreakers, relFixtures);
      nextSt = { ...nextSt, relegatedClubIds: sortedQuad.slice(-reg.relegation.relegatedCount).map((r) => r.clubId) };
    } else if (reg.relegation.kind === "relegation_playoff_pairs") {
      const losers = groupFixturesByTie(relFixtures).map((t) => resolveKnockoutTieWinner(t, rankMap).loserId);
      nextSt = { ...nextSt, relegatedClubIds: [...new Set([...nextSt.relegatedClubIds, ...losers])] };
    }
  }

  // Check completion (title decided + all secondary/relegation matches played)
  const secondaryPending = seasonFixtures.some((f) => isSecondaryStage(f.stage) && f.status !== "played");
  const allComplete = nextChampionId !== null && !relPending && !secondaryPending && newFixtures.length === 0;
  if (allComplete) {
    const champ = clubMap.get(nextChampionId!);
    if (champ) {
      clubMap.set(champ.id, { ...champ, reputation: clamp(champ.reputation + 2, 15, 99), finances: { ...champ.finances, balance: champ.finances.balance + 2_500_000 } });
      news.push({ id: rng.uuid(), publishedDate: upToDate, category: "award", title: `CAMPEÃO! ${champ.name} conquista o ${reg.name}!`, body: `${champ.name} levantou a taça estadual de 2026 (${reg.federation}).`, relatedClubId: champ.id });
    }
    const berths = computeStateBerths(reg, nextChampionId, nextSt.runnerUpClubId ?? null, overallSorted, [...clubMap.values()], nextSt.fifthPlaceClubId);
    nextSt = { ...nextSt, phase: "completed", berths };
    return { season: { ...season, status: "completed", championClubId: nextChampionId, stateTournament: nextSt }, newFixtures, updatedClubs: [...clubMap.values()], news };
  }

  return { season: { ...season, championClubId: nextChampionId, stateTournament: nextSt }, newFixtures, updatedClubs: [...clubMap.values()], news };
}

/**
 * Pure standalone simulator for testing any of the 27 state championships end-to-end.
 */
export function simulateFullStateChampionship(
  stateCode: StateCode,
  clubsInput: readonly Club[],
  seed = 202601,
  baseYear = 2026,
): { readonly season: Season; readonly fixtures: readonly Fixture[]; readonly regulation: StateChampionshipRegulation } {
  const reg = getStateChampionshipRegulation(stateCode)!;
  const rng = createSeededRng(seed);
  const clubs = clubsInput.slice(0, reg.clubCount);
  const clubRepById = new Map(clubs.map((c) => [c.id, c.reputation]));
  const clubById = new Map(clubs.map((c) => [c.id, c]));
  const league: League = {
    id: rng.uuid(),
    regionId: clubs[0]?.regionId ?? rng.uuid(),
    name: reg.name,
    competitionType: "state_cup",
    division: 1,
    tier: 1,
    clubCount: clubs.length,
    promotedCount: 0,
    qualifyCount: getOfficialStateQualifyCount(reg),
    relegatedCount: reg.relegation.kind === "direct_bottom_overall" ? reg.relegation.count : reg.relegation.kind === "relegation_quadrangular" ? reg.relegation.relegatedCount : reg.relegation.directBottomCount + reg.relegation.pairs.length,
    doubleRoundRobin: reg.firstPhase.kind === "single_table_rr" && reg.firstPhase.turns === 2,
    stateCode,
    seasonStartMonth: 1,
    seasonEndMonth: 4,
    ruleLabel: reg.summaryLabel,
  };
  const emptyPlayersByClub = new Map<string, Player[]>();
  for (const c of clubs) {
    emptyPlayersByClub.set(c.id, Array.from({ length: 11 }, (_, i) => ({
      id: rng.uuid(), clubId: c.id, name: `${c.name}-${i}`, age: 24, nationalityCode: "BRA",
      primaryPosition: i === 0 ? "GOL" : i < 5 ? "ZAG" : i < 9 ? "MC" : "ATA",
      secondaryPositions: [], preferredFoot: "right",
      attributes: i === 0 ? { kind: "goalkeeper", diving: 65, handling: 65, kicking: 60, reflexes: 65, speed: 45, positioning: 65 } : { kind: "outfield", pace: 65, shooting: 64, passing: 64, dribbling: 64, defending: 64, physical: 64 },
      overall: clamp(c.reputation, 50, 88), potential: clamp(c.reputation + 5, 55, 92), playStyles: [],
      marketValue: 500_000, wage: 20_000, contractEndDate: `${baseYear + 2}-12-31`,
      releaseClauseDomestic: null, releaseClauseInternational: null, morale: 75, stamina: 100,
      injuredUntil: null, suspendedMatches: 0, isYouth: false, isStarter: true, seasonsAtClub: 1,
      seasonStats: createEmptySeasonStats(), loanFromClubId: null,
    })));
  }

  let { season, fixtures } = initializeStateChampionshipSeason(
    league,
    { id: rng.uuid(), leagueId: league.id, seasonNumber: 1, label: String(baseYear), startDate: `${baseYear}-01-10`, endDate: `${baseYear}-03-15`, status: "active", championClubId: null, standings: [] },
    clubs.map((c) => c.id),
    clubRepById,
    rng,
  );

  for (let step = 0; step < 30 && season.status !== "completed"; step++) {
    let simulatedAny = false;
    const playedByTie = new Map<string, Fixture>();
    fixtures = fixtures.map((fx) => {
      if (fx.status === "played") {
        if (fx.tieId && fx.leg === 1) playedByTie.set(fx.tieId, fx);
        return fx;
      }
      simulatedAny = true;
      const home = clubById.get(fx.homeClubId)!;
      const away = clubById.get(fx.awayClubId)!;
      const firstLeg = fx.tieId && fx.leg === 2 ? playedByTie.get(fx.tieId) : undefined;
      const out = simulateMatch({ fixture: fx, homeClub: home, awayClub: away, homeSquad: emptyPlayersByClub.get(home.id) ?? [], awaySquad: emptyPlayersByClub.get(away.id) ?? [], climateZone: "tropical", hemisphere: "south", rng, firstLegFixture: firstLeg });
      let hy = 0; let hr = 0; let ay = 0; let ar = 0;
      for (const ev of out.matchLog.events) {
        if (ev.type === "yellow_card") { if (ev.clubId === home.id) hy += 1; else if (ev.clubId === away.id) ay += 1; }
        if (ev.type === "red_card") { if (ev.clubId === home.id) hr += 1; else if (ev.clubId === away.id) ar += 1; }
      }
      season = recordStateMatchResult(season, out.updatedFixture, hy, hr, ay, ar);
      if (out.updatedFixture.tieId && out.updatedFixture.leg === 1) playedByTie.set(out.updatedFixture.tieId, out.updatedFixture);
      return out.updatedFixture;
    });

    const adv = advanceStateChampionshipSeason(league, season, fixtures, clubs, `${baseYear}-03-15`, rng);
    season = adv.season;
    if (adv.newFixtures.length > 0) fixtures = [...fixtures, ...adv.newFixtures];
    if (!simulatedAny && adv.newFixtures.length === 0) break;
  }

  return { season, fixtures, regulation: reg };
}
