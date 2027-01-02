import { describe, expect, it } from "vitest";
import { executeGameCommand } from "@/application/use-cases/execute-game-command.use-case";
import { updateClubTactics } from "@/application/use-cases/update-club-tactics.use-case";
import type { Club } from "@/domain/entities/club";
import type { League, Region, Season } from "@/domain/entities/competition";
import type { Fixture } from "@/domain/entities/fixture";
import { createEmptySeasonStats, type Player } from "@/domain/entities/player";
import type { GameSave } from "@/domain/entities/save";
import { calculateBrasfootRankings } from "@/domain/services/brasfoot-rankings-service";
import {
  generateRoundRobinFixtures,
  getCompetitionDateRange,
  resolveFixtureDateConflicts,
} from "@/domain/services/calendar-scheduler";
import { createSeededRng } from "@/domain/services/seeded-rng";

function makeSquad(clubId: string): Player[] {
  const positions: Player["primaryPosition"][] = [
    "GOL", "LD", "ZAG", "ZAG", "LE", "VOL", "MC", "MEI", "PD", "PE", "ATA", "ATA",
  ];
  return positions.map((pos, idx) => ({
    id: `${clubId}-p-${idx + 1}`,
    clubId,
    name: idx === 10 ? "Veterano Silva" : `Atleta ${idx + 1}`,
    age: idx === 10 ? 34 : 24,
    nationalityCode: "BRA",
    primaryPosition: pos,
    secondaryPositions: [],
    preferredFoot: "right",
    attributes:
      pos === "GOL"
        ? { kind: "goalkeeper", diving: 70, handling: 70, kicking: 68, reflexes: 72, speed: 50, positioning: 70 }
        : { kind: "outfield", pace: 72, shooting: 70, passing: 70, dribbling: 70, defending: 64, physical: 70 },
    overall: 70,
    potential: 78,
    playStyles: [],
    marketValue: 800_000,
    wage: 20_000,
    contractEndDate: "2029-12-31",
    releaseClauseDomestic: null,
    releaseClauseInternational: null,
    morale: 80,
    stamina: 100,
    injuredUntil: null,
    suspendedMatches: 0,
    isYouth: false,
    isStarter: idx < 11,
    seasonsAtClub: 2,
    seasonStats: createEmptySeasonStats(),
    loanFromClubId: null,
  }));
}

function makeTestSave(): GameSave {
  const region: Region = {
    id: "r-bra",
    countryCode: "BRA",
    name: "Brasil",
    confederation: "CONMEBOL",
    calendarType: "annual",
    climateZone: "tropical",
    hemisphere: "south",
  };
  const league: League = {
    id: "l-a",
    regionId: region.id,
    name: "Brasileirão Série A",
    competitionType: "league",
    division: 1,
    clubCount: 2,
    promotedCount: 0,
    relegatedCount: 0,
    doubleRoundRobin: true,
    stateCode: null,
    seasonStartMonth: 3,
    seasonEndMonth: 12,
  };
  const stateLeague: League = {
    id: "l-sp",
    regionId: region.id,
    name: "Paulistão A1",
    competitionType: "state_cup",
    division: 1,
    tier: 1,
    clubCount: 2,
    promotedCount: 0,
    relegatedCount: 0,
    doubleRoundRobin: false,
    stateCode: "SP",
    seasonStartMonth: 1,
    seasonEndMonth: 3,
  };
  const mkClub = (id: string, name: string, coachName: string): Club => ({
    id,
    regionId: region.id,
    leagueId: league.id,
    stateLeagueId: stateLeague.id,
    stateCode: "SP",
    slug: id,
    name,
    primaryColor: "#16a34a",
    secondaryColor: "#ffffff",
    stadiumName: `Estádio ${name}`,
    stadiumCapacity: 25_000,
    stadiumNamingRights: null,
    pitchCondition: 90,
    coachName,
    reputation: 70,
    youthLevel: 65,
    cohesion: 70,
    finances: {
      balance: 5_000_000,
      totalDebt: 0,
      monthlyWageBill: 240_000,
      missedPayments: 0,
      transferbanUntil: null,
      ffpPointsDeducted: 0,
    },
    tactics: {
      formation: "4-3-3",
      mentality: "balanced",
      starterIds: [],
      captainId: null,
    },
  });

  const c1 = mkClub("c1", "Palmeiras", "Matheus Amorim");
  const c2 = mkClub("c2", "Corinthians", "Rival");
  const p1 = makeSquad("c1");
  const p2 = makeSquad("c2");
  const c1Ready: Club = { ...c1, tactics: { ...c1.tactics, starterIds: p1.slice(0, 11).map((p) => p.id) } };
  const c2Ready: Club = { ...c2, tactics: { ...c2.tactics, starterIds: p2.slice(0, 11).map((p) => p.id) } };

  const seasonA: Season = {
    id: "s-a",
    leagueId: league.id,
    seasonNumber: 1,
    label: "2027",
    startDate: "2027-03-28",
    endDate: "2027-12-05",
    status: "active",
    championClubId: null,
    standings: [
      { clubId: "c1", played: 1, won: 1, drawn: 0, lost: 0, goalsFor: 2, goalsAgainst: 0, points: 3, pointDeduction: 0 },
      { clubId: "c2", played: 1, won: 0, drawn: 0, lost: 1, goalsFor: 0, goalsAgainst: 2, points: 0, pointDeduction: 0 },
    ],
  };

  const fixtures: Fixture[] = [
    {
      id: "fx-1",
      leagueId: league.id,
      seasonId: seasonA.id,
      round: 1,
      stage: "regular",
      matchDate: "2027-03-28",
      homeClubId: "c1",
      awayClubId: "c2",
      homeGoals: 2,
      awayGoals: 0,
      weather: null,
      status: "played",
    },
  ];

  return {
    id: "save-2027",
    name: "Teste 2027",
    managerName: "Matheus Amorim",
    gameMode: "classic",
    currentDate: "2027-01-10",
    userClubId: "c1",
    boardConfidence: 75,
    activeCountryCodes: ["BRA"],
    rngState: 202701,
    snapshotVersion: 1,
    world: {
      regions: [region],
      leagues: [league, stateLeague],
      seasons: [seasonA],
      clubs: [c1Ready, c2Ready],
      players: [...p1, ...p2],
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

describe("2027 Official Calendar & Classic Brasfoot Mechanics", () => {
  it("separates Brazilian state championships from Brasileirão and respects 2027 World Cup break", () => {
    const spRange = getCompetitionDateRange({
      countryCode: "BRA",
      competitionType: "state_cup",
      division: 1,
      calendarType: "annual",
      baseYear: 2027,
    });
    const brARange = getCompetitionDateRange({
      countryCode: "BRA",
      competitionType: "league",
      division: 1,
      calendarType: "annual",
      baseYear: 2027,
    });
    const brBRange = getCompetitionDateRange({
      countryCode: "BRA",
      competitionType: "league",
      division: 2,
      calendarType: "annual",
      baseYear: 2027,
    });
    const copaRange = getCompetitionDateRange({
      countryCode: "BRA",
      competitionType: "national_cup",
      division: 1,
      calendarType: "annual",
      baseYear: 2027,
    });
    const libRange = getCompetitionDateRange({
      countryCode: "BRA",
      competitionType: "continental_cup",
      division: 1,
      calendarType: "annual",
      baseYear: 2027,
      competitionName: "Copa Libertadores",
    });
    const sudaRange = getCompetitionDateRange({
      countryCode: "BRA",
      competitionType: "continental_cup",
      division: 1,
      calendarType: "annual",
      baseYear: 2027,
      competitionName: "Copa Sul-Americana",
    });
    expect(spRange.startDate).toBe("2027-01-10");
    expect(spRange.endDate).toBe("2027-03-07");
    expect(brARange.startDate).toBe("2027-01-27");
    expect(brARange.endDate).toBe("2027-12-01");
    expect(brBRange.startDate).toBe("2027-03-20");
    expect(brBRange.endDate).toBe("2027-11-27");
    expect(copaRange.startDate).toBe("2027-01-06");
    expect(copaRange.endDate).toBe("2027-12-05");
    expect(libRange.startDate).toBe("2027-02-02");
    expect(libRange.endDate).toBe("2027-11-27");
    expect(sudaRange.startDate).toBe("2027-02-23");
    expect(sudaRange.endDate).toBe("2027-11-20");

    const league: League = {
      id: "l-br-a",
      regionId: "r-bra",
      name: "Série A",
      competitionType: "league",
      division: 1,
      clubCount: 4,
      promotedCount: 0,
      relegatedCount: 0,
      doubleRoundRobin: true,
      stateCode: null,
      seasonStartMonth: 3,
      seasonEndMonth: 12,
    };
    const fixtures = generateRoundRobinFixtures(
      league,
      "s-1",
      ["c1", "c2", "c3", "c4"],
      brARange.startDate,
      brARange.endDate,
      createSeededRng(42),
      brARange.blockedRanges,
    );
    const inBreak = fixtures.filter((f) => f.matchDate >= "2027-06-24" && f.matchDate <= "2027-07-25");
    expect(inBreak).toHaveLength(0);

    // Europe 2027/28 top-5 windows + Bundesliga winter break respected
    const bundesRange = getCompetitionDateRange({
      countryCode: "ALE",
      competitionType: "league",
      division: 1,
      calendarType: "european",
      baseYear: 2027,
    });
    const espRange = getCompetitionDateRange({
      countryCode: "ESP",
      competitionType: "league",
      division: 1,
      calendarType: "european",
      baseYear: 2027,
    });
    const itaRange = getCompetitionDateRange({
      countryCode: "ITA",
      competitionType: "league",
      division: 1,
      calendarType: "european",
      baseYear: 2027,
    });
    const fraRange = getCompetitionDateRange({
      countryCode: "FRA",
      competitionType: "league",
      division: 1,
      calendarType: "european",
      baseYear: 2027,
    });
    const uclRange = getCompetitionDateRange({
      countryCode: "ING",
      competitionType: "continental_cup",
      division: 1,
      calendarType: "european",
      baseYear: 2027,
      competitionName: "UEFA Champions League",
    });
    expect(bundesRange.startDate).toBe("2027-08-20");
    expect(bundesRange.endDate).toBe("2028-05-13");
    expect(bundesRange.blockedRanges?.length).toBeGreaterThan(0);
    expect(espRange.startDate).toBe("2027-08-15");
    expect(espRange.endDate).toBe("2028-05-28");
    expect(itaRange.startDate).toBe("2027-08-22");
    expect(itaRange.endDate).toBe("2028-05-28");
    expect(fraRange.startDate).toBe("2027-08-20");
    expect(fraRange.endDate).toBe("2028-05-27");
    expect(uclRange.startDate).toBe("2027-09-08");
    expect(uclRange.endDate).toBe("2028-06-05");
  });

  it("resolves same-day and back-to-back fixture clashes across competitions", () => {
    const save = makeTestSave();
    const leagueById = new Map(save.world.leagues.map((l) => [l.id, l]));
    const clashing: Fixture[] = [
      {
        id: "f-sp",
        leagueId: "l-sp",
        seasonId: "s-sp",
        round: 1,
        stage: "regular",
        matchDate: "2027-03-14",
        homeClubId: "c1",
        awayClubId: "c2",
        homeGoals: null,
        awayGoals: null,
        weather: null,
        status: "scheduled",
      },
      {
        id: "f-br",
        leagueId: "l-a",
        seasonId: "s-a",
        round: 1,
        stage: "regular",
        matchDate: "2027-03-14",
        homeClubId: "c1",
        awayClubId: "c2",
        homeGoals: null,
        awayGoals: null,
        weather: null,
        status: "scheduled",
      },
    ];
    const resolved = resolveFixtureDateConflicts(clashing, leagueById);
    const sp = resolved.find((f) => f.id === "f-sp")!;
    const br = resolved.find((f) => f.id === "f-br")!;
    const diffDays = Math.abs(
      (Date.parse(`${br.matchDate}T00:00:00Z`) - Date.parse(`${sp.matchDate}T00:00:00Z`)) / 86_400_000,
    );
    expect(diffDays).toBeGreaterThanOrEqual(2);
  });

  it("supports free tactical positioning, saved tactic presets, default lineup toggle, and training focus", () => {
    const save = makeTestSave();
    const club = save.world.clubs[0]!;
    const squad = save.world.players.filter((p) => p.clubId === club.id);

    const moved = updateClubTactics({
      club,
      squad,
      currentDate: save.currentDate,
      command: { type: "move_slot_zone", slotIndex: 9, zoneId: "sa_l" },
    });
    expect(moved.squadLineup.isCustomFormation).toBe(true);
    expect(moved.tactics.customSlots?.[9]?.zoneId).toBe("sa_l");

    const saved = updateClubTactics({
      club: { ...club, tactics: moved.tactics },
      squad,
      currentDate: save.currentDate,
      command: { type: "save_tactic_preset", name: "Pressão Total" },
    });
    expect(saved.tactics.savedTactics).toHaveLength(1);
    const presetId = saved.tactics.savedTactics![0]!.id;

    const toggled = updateClubTactics({
      club: { ...club, tactics: saved.tactics },
      squad,
      currentDate: save.currentDate,
      command: { type: "toggle_default_lineup", enabled: false },
    });
    expect(toggled.tactics.useDefaultLineup).toBe(false);

    const trained = updateClubTactics({
      club: { ...club, tactics: toggled.tactics },
      squad,
      currentDate: save.currentDate,
      command: { type: "update_training_focus", focus: "primary" },
    });
    expect(trained.trainingFocus).toBe("primary");

    const loaded = updateClubTactics({
      club: { ...club, tactics: { ...trained.tactics, customSlots: undefined, formation: "5-4-1" } },
      squad,
      currentDate: save.currentDate,
      command: { type: "load_tactic_preset", presetId },
    });
    expect(loaded.squadLineup.isCustomFormation).toBe(true);
    expect(loaded.tactics.customSlots?.[9]?.zoneId).toBe("sa_l");
  });

  it("supports ticket pricing, friendlies with clash guard, retire_and_promote, transfer listing, and rankings", () => {
    const save = makeTestSave();

    const priceRes = executeGameCommand(save, { type: "set_ticket_price", tier: "final" });
    expect(priceRes.ok).toBe(true);
    expect(priceRes.save.world.clubs.find((c) => c.id === "c1")?.ticketPriceTier).toBe("final");

    // Clash with played 2027-03-28 match rejected
    const clashFriendly = executeGameCommand(priceRes.save, {
      type: "schedule_friendly",
      opponentClubId: "c2",
      matchDate: "2027-03-28",
    });
    expect(clashFriendly.ok).toBe(false);

    const friendlyRes = executeGameCommand(priceRes.save, {
      type: "schedule_friendly",
      opponentClubId: "c2",
      matchDate: "2027-01-20",
    });
    expect(friendlyRes.ok).toBe(true);
    expect(friendlyRes.save.world.fixtures.some((f) => f.stage === "friendly")).toBe(true);

    const listRes = executeGameCommand(friendlyRes.save, {
      type: "set_player_transfer_status",
      playerId: "c1-p-2",
      listing: "loan",
    });
    expect(listRes.ok).toBe(true);
    expect(listRes.save.world.players.find((p) => p.id === "c1-p-2")?.transferListing).toBe("loan");

    const retireRes = executeGameCommand(listRes.save, {
      type: "retire_and_promote",
      playerId: "c1-p-11",
      youthName: "Nova Joia",
    });
    expect(retireRes.ok).toBe(true);
    expect(retireRes.save.world.players.some((p) => p.id === "c1-p-11")).toBe(false);
    expect(retireRes.save.world.players.some((p) => p.name === "Nova Joia" && p.age <= 20)).toBe(true);

    const rankings = calculateBrasfootRankings(retireRes.save);
    expect(rankings.managerRanking.managerName).toBe("Matheus Amorim");
    expect(rankings.managerRanking.rankingPosition).toBe(1);
    expect(rankings.managerRanking.points).toBeGreaterThan(0);
    expect(rankings.clubRankings.byPoints[0]?.clubId).toBe("c1");
  });
});

