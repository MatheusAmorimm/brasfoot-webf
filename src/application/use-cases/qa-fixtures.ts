import type { Club, TicketPriceTier, TrainingFocus } from "@/domain/entities/club";
import type { League, Region, Season } from "@/domain/entities/competition";
import type { Fixture } from "@/domain/entities/fixture";
import { createEmptySeasonStats, type Player } from "@/domain/entities/player";
import type { GameSave } from "@/domain/entities/save";
import {
  createInitialStandings,
  generateRoundRobinFixtures,
  getCompetitionDateRange,
  resolveFixtureDateConflicts,
} from "@/domain/services/calendar-scheduler";
import { calculateOverall } from "@/domain/services/overall-calculator";
import { clamp, type SeededRng } from "@/domain/services/seeded-rng";
import type { PlayStyle, Position } from "@/domain/types/enums";

export function createQaPlayer(params: {
  readonly clubId: string;
  readonly name: string;
  readonly position: Position;
  readonly baseOvr: number;
  readonly age?: number;
  readonly playStyles?: readonly PlayStyle[];
  readonly transferListing?: "none" | "sale" | "loan";
  readonly rng: SeededRng;
}): Player {
  const { clubId, name, position, baseOvr, age = 24, playStyles = [], transferListing = "none", rng } = params;
  const ovr = clamp(Math.round(baseOvr), 40, 96);
  const attributes =
    position === "GOL"
      ? ({
          kind: "goalkeeper",
          diving: clamp(ovr + 1, 35, 99),
          handling: clamp(ovr - 1, 35, 99),
          kicking: clamp(ovr - 4, 35, 99),
          reflexes: clamp(ovr + 2, 35, 99),
          speed: clamp(50, 30, 90),
          positioning: clamp(ovr, 35, 99),
        } as const)
      : ({
          kind: "outfield",
          pace: clamp(ovr + (position === "PD" || position === "PE" ? 4 : 0), 35, 99),
          shooting: clamp(ovr + (position === "ATA" || position === "SA" ? 4 : -4), 30, 99),
          passing: clamp(ovr + (position === "MC" || position === "MEI" ? 4 : -2), 30, 99),
          dribbling: clamp(ovr + (position === "PD" || position === "PE" || position === "MEI" ? 3 : -2), 30, 99),
          defending: clamp(position === "ZAG" || position === "VOL" ? ovr + 4 : ovr - 18, 25, 99),
          physical: clamp(ovr + (position === "ZAG" || position === "ATA" ? 2 : -1), 35, 99),
        } as const);

  const overall = calculateOverall(position, attributes);
  return {
    id: rng.uuid(),
    clubId,
    name,
    age,
    nationalityCode: "BRA",
    primaryPosition: position,
    secondaryPositions: [],
    preferredFoot: position === "LE" || position === "PE" ? "left" : "right",
    attributes,
    overall,
    potential: clamp(overall + (age <= 22 ? 8 : 2), overall, 99),
    playStyles,
    marketValue: Math.max(250_000, overall * overall * 1_800),
    wage: Math.max(12_000, overall * 1_600),
    contractEndDate: "2029-12-31",
    releaseClauseDomestic: Math.max(800_000, overall * overall * 3_200),
    releaseClauseInternational: Math.max(1_200_000, overall * overall * 4_500),
    morale: 80,
    stamina: 94,
    injuredUntil: null,
    suspendedMatches: 0,
    isYouth: false,
    isStarter: true,
    seasonsAtClub: 2,
    transferListing,
    seasonStats: createEmptySeasonStats(),
    loanFromClubId: null,
  };
}

export function createQaClub(params: {
  readonly regionId: string;
  readonly leagueId: string | null;
  readonly name: string;
  readonly slug: string;
  readonly assetKey?: string;
  readonly primaryColor?: string;
  readonly secondaryColor?: string;
  readonly reputation?: number;
  readonly stadiumCapacity?: number;
  readonly pitchCondition?: number;
  readonly balance?: number;
  readonly ticketPriceTier?: TicketPriceTier;
  readonly trainingFocus?: TrainingFocus;
  readonly rng: SeededRng;
}): Club {
  return {
    id: params.rng.uuid(),
    regionId: params.regionId,
    leagueId: params.leagueId,
    stateLeagueId: null,
    stateCode: "SP",
    slug: params.slug,
    assetKey: params.assetKey ?? params.slug,
    name: params.name,
    primaryColor: params.primaryColor ?? "#6d1b3b",
    secondaryColor: params.secondaryColor ?? "#ffffff",
    stadiumName: `Estádio ${params.name}`,
    stadiumCapacity: params.stadiumCapacity ?? 24_000,
    stadiumNamingRights: null,
    pitchCondition: params.pitchCondition ?? 92,
    coachName: "Técnico QA",
    reputation: params.reputation ?? 72,
    youthLevel: 70,
    cohesion: 74,
    ticketPriceTier: params.ticketPriceTier ?? "normal",
    trainingFocus: params.trainingFocus ?? "assistant",
    finances: {
      balance: params.balance ?? 12_000_000,
      totalDebt: 0,
      monthlyWageBill: 450_000,
      missedPayments: 0,
      transferbanUntil: null,
      ffpPointsDeducted: 0,
    },
    tactics: {
      formation: "4-3-3",
      mentality: "balanced",
      markingStyle: "heavy",
      attackFocus: "wings",
      starterIds: [],
      captainId: null,
    },
  };
}

export function createQaSquad(
  clubId: string,
  baseOvr: number,
  prefix: string,
  keeperSaver: boolean,
  rng: SeededRng,
): Player[] {
  const positions: readonly Position[] = [
    "GOL", "GOL", "LD", "ZAG", "ZAG", "LE", "VOL", "MC", "MEI", "PD", "PE", "ATA", "ATA", "MC", "ZAG", "LD",
  ];
  return positions.map((pos, idx) =>
    createQaPlayer({
      clubId,
      name: `${prefix} ${pos} ${idx + 1}`,
      position: pos,
      baseOvr: idx < 11 ? baseOvr : Math.max(48, baseOvr - 6),
      age: idx === 11 ? 34 : 20 + (idx % 10),
      playStyles:
        idx === 0 && keeperSaver
          ? ["penalty_saver"]
          : idx === 11
            ? ["clinical_finisher", "dead_ball"]
            : idx === 3
              ? ["leader"]
              : [],
      rng,
    }),
  );
}

export function createQaSandboxSave(baseYear: number, rng: SeededRng): GameSave {
  const braRegion: Region = {
    id: rng.uuid(),
    countryCode: "BRA",
    name: "Brasil",
    confederation: "CONMEBOL",
    calendarType: "annual",
    climateZone: "tropical",
    hemisphere: "south",
  };
  const stateLeague: League = {
    id: rng.uuid(),
    regionId: braRegion.id,
    name: "Paulistão A2",
    competitionType: "state_cup",
    division: 2,
    clubCount: 4,
    promotedCount: 0,
    relegatedCount: 0,
    doubleRoundRobin: false,
    stateCode: "SP",
    seasonStartMonth: 1,
    seasonEndMonth: 3,
  };
  const div1: League = {
    id: rng.uuid(),
    regionId: braRegion.id,
    name: "Brasileirão Série A",
    competitionType: "league",
    division: 1,
    clubCount: 4,
    promotedCount: 0,
    relegatedCount: 2,
    doubleRoundRobin: true,
    stateCode: null,
    seasonStartMonth: 3,
    seasonEndMonth: 12,
  };
  const div2: League = {
    id: rng.uuid(),
    regionId: braRegion.id,
    name: "Brasileirão Série B",
    competitionType: "league",
    division: 2,
    clubCount: 4,
    promotedCount: 2,
    relegatedCount: 0,
    doubleRoundRobin: true,
    stateCode: null,
    seasonStartMonth: 3,
    seasonEndMonth: 11,
  };

  const clubs: Club[] = [];
  const players: Player[] = [];
  const div1ClubIds: string[] = [];
  const div2ClubIds: string[] = [];

  for (let i = 0; i < 4; i++) {
    const c1 = createQaClub({
      regionId: braRegion.id,
      leagueId: div1.id,
      name: i === 0 ? "Juventus-SP" : `Série A #${i + 1}`,
      slug: i === 0 ? "juventus-sp" : `serie-a-${i + 1}`,
      assetKey: i === 0 ? "juventussp_bra" : `qa-a-${i + 1}`,
      reputation: 78 - i * 3,
      stadiumCapacity: 32_000 - i * 2_000,
      balance: 18_000_000,
      rng,
    });
    const squad = createQaSquad(c1.id, 78 - i, c1.name.slice(0, 3), i === 0, rng);
    const starterIds = squad.slice(0, 11).map((p) => p.id);
    clubs.push({ ...c1, stateLeagueId: stateLeague.id, tactics: { ...c1.tactics, starterIds } });
    players.push(...squad);
    div1ClubIds.push(c1.id);

    const c2 = createQaClub({
      regionId: braRegion.id,
      leagueId: div2.id,
      name: `Série B #${i + 1}`,
      slug: `serie-b-${i + 1}`,
      assetKey: `qa-b-${i + 1}`,
      reputation: 64 - i * 2,
      stadiumCapacity: 14_000,
      balance: 6_000_000,
      rng,
    });
    const squad2 = createQaSquad(c2.id, 68 - i, `B${i + 1}`, false, rng);
    clubs.push({ ...c2, tactics: { ...c2.tactics, starterIds: squad2.slice(0, 11).map((p) => p.id) } });
    players.push(...squad2);
    div2ClubIds.push(c2.id);
  }

  const stateWin = getCompetitionDateRange({
    countryCode: "BRA",
    competitionType: "state_cup",
    division: 2,
    calendarType: "annual",
    baseYear,
  });
  const aWin = getCompetitionDateRange({
    countryCode: "BRA",
    competitionType: "league",
    division: 1,
    calendarType: "annual",
    baseYear,
  });
  const bWin = getCompetitionDateRange({
    countryCode: "BRA",
    competitionType: "league",
    division: 2,
    calendarType: "annual",
    baseYear,
  });

  const seasons: Season[] = [
    {
      id: rng.uuid(),
      leagueId: stateLeague.id,
      seasonNumber: 1,
      label: stateWin.label,
      startDate: stateWin.startDate,
      endDate: stateWin.endDate,
      status: "active",
      championClubId: null,
      standings: createInitialStandings(div1ClubIds),
    },
    {
      id: rng.uuid(),
      leagueId: div1.id,
      seasonNumber: 1,
      label: aWin.label,
      startDate: aWin.startDate,
      endDate: aWin.endDate,
      status: "active",
      championClubId: null,
      standings: createInitialStandings(div1ClubIds),
    },
    {
      id: rng.uuid(),
      leagueId: div2.id,
      seasonNumber: 1,
      label: bWin.label,
      startDate: bWin.startDate,
      endDate: bWin.endDate,
      status: "active",
      championClubId: null,
      standings: createInitialStandings(div2ClubIds),
    },
  ];

  const rawFixtures: Fixture[] = [
    ...generateRoundRobinFixtures(stateLeague, seasons[0]!.id, div1ClubIds, stateWin.startDate, stateWin.endDate, rng, stateWin.blockedRanges),
    ...generateRoundRobinFixtures(div1, seasons[1]!.id, div1ClubIds, aWin.startDate, aWin.endDate, rng, aWin.blockedRanges),
    ...generateRoundRobinFixtures(div2, seasons[2]!.id, div2ClubIds, bWin.startDate, bWin.endDate, rng, bWin.blockedRanges),
  ];
  const leagueById = new Map([stateLeague, div1, div2].map((l) => [l.id, l]));
  const fixtures = resolveFixtureDateConflicts(rawFixtures, leagueById);

  return {
    id: rng.uuid(),
    name: "QA Sandbox",
    managerName: "Treinador QA",
    gameMode: "realistic",
    currentDate: `${baseYear}-01-05`,
    userClubId: clubs[0]!.id,
    boardConfidence: 74,
    activeCountryCodes: ["BRA"],
    rngState: rng.state,
    snapshotVersion: 1,
    world: {
      regions: [braRegion],
      leagues: [stateLeague, div1, div2],
      seasons,
      clubs,
      players,
      playerHistory: [],
      contracts: [],
      sponsorships: [],
      loans: [],
      stadiumEvents: [],
      fixtures,
      matchLogs: [],
      awards: [],
      news: [],
    },
  };
}

