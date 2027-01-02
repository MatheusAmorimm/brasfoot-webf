import { describe, expect, it } from "vitest";
import { commitLiveMatch } from "@/application/use-cases/commit-live-match.use-case";
import { prepareLiveMatch } from "@/application/use-cases/prepare-live-match.use-case";
import type { Club, CustomPitchSlot } from "@/domain/entities/club";
import type { League, Region, Season } from "@/domain/entities/competition";
import { createEmptySeasonStats, type Player } from "@/domain/entities/player";
import type { GameSave } from "@/domain/entities/save";
import { simulateMatch } from "@/domain/services/match-simulator";
import { createSeededRng } from "@/domain/services/seeded-rng";

function makeCustomSlots(): CustomPitchSlot[] {
  return [
    { index: 0, zoneId: "gol", roleLabel: "GOL", sector: "GK", xPercent: 50, yPercent: 88, defaultNumber: 1 },
    { index: 1, zoneId: "le", roleLabel: "LE", sector: "DEF", xPercent: 13, yPercent: 72, defaultNumber: 6 },
    { index: 2, zoneId: "zag_l", roleLabel: "ZAG", sector: "DEF", xPercent: 30, yPercent: 68, defaultNumber: 3 },
    { index: 3, zoneId: "zag_r", roleLabel: "ZAG", sector: "DEF", xPercent: 70, yPercent: 68, defaultNumber: 4 },
    { index: 4, zoneId: "ld", roleLabel: "LD", sector: "DEF", xPercent: 87, yPercent: 72, defaultNumber: 2 },
    { index: 5, zoneId: "vol_c", roleLabel: "VOL", sector: "MID", xPercent: 50, yPercent: 52, defaultNumber: 5 },
    { index: 6, zoneId: "mei_c", roleLabel: "MEI", sector: "MID", xPercent: 50, yPercent: 38, defaultNumber: 10 },
    { index: 7, zoneId: "mc_r", roleLabel: "MC", sector: "MID", xPercent: 72, yPercent: 52, defaultNumber: 8 },
    { index: 8, zoneId: "pe", roleLabel: "PE", sector: "ATT", xPercent: 12, yPercent: 18, defaultNumber: 11 },
    { index: 9, zoneId: "ca", roleLabel: "ATA", sector: "ATT", xPercent: 50, yPercent: 13, defaultNumber: 9 },
    { index: 10, zoneId: "pd", roleLabel: "PD", sector: "ATT", xPercent: 88, yPercent: 18, defaultNumber: 7 },
  ];
}

function buildScenario(customSlots?: readonly CustomPitchSlot[]): GameSave {
  const region: Region = {
    id: "r1",
    countryCode: "BRA",
    name: "Brasil",
    confederation: "CONMEBOL",
    calendarType: "annual",
    climateZone: "tropical",
    hemisphere: "south",
  };
  const league: League = {
    id: "l1",
    regionId: "r1",
    name: "Paulistão A1",
    competitionType: "league",
    division: 1,
    clubCount: 2,
    promotedCount: 0,
    relegatedCount: 0,
    doubleRoundRobin: false,
    stateCode: "SP",
    seasonStartMonth: 1,
    seasonEndMonth: 4,
  };
  const season: Season = {
    id: "s1",
    leagueId: "l1",
    seasonNumber: 1,
    label: "2027",
    startDate: "2027-01-01",
    endDate: "2027-04-30",
    status: "active",
    championClubId: null,
    standings: ["home", "away"].map((clubId) => ({
      clubId,
      played: 0,
      won: 0,
      drawn: 0,
      lost: 0,
      goalsFor: 0,
      goalsAgainst: 0,
      points: 0,
      pointDeduction: 0,
    })),
  };

  const makeSquad = (clubId: string, prefix: string): Player[] => {
    const positions: Player["primaryPosition"][] = [
      "GOL",
      "LE",
      "ZAG",
      "ZAG",
      "LD",
      "VOL",
      "MEI",
      "MC",
      "PE",
      "ATA",
      "PD",
    ];
    return positions.map((pos, idx) => ({
      id: `${clubId}-p-${idx + 1}`,
      clubId,
      name: `${prefix} ${idx + 1}`,
      age: 24,
      nationalityCode: "BRA",
      primaryPosition: pos,
      secondaryPositions: [],
      preferredFoot: "right",
      attributes:
        pos === "GOL"
          ? { kind: "goalkeeper", diving: 72, handling: 72, kicking: 70, reflexes: 74, speed: 50, positioning: 72 }
          : { kind: "outfield", pace: 74, shooting: 72, passing: 72, dribbling: 73, defending: 66, physical: 72 },
      overall: 72,
      potential: 78,
      playStyles: [],
      marketValue: 800_000,
      wage: 25_000,
      contractEndDate: "2029-12-31",
      releaseClauseDomestic: null,
      releaseClauseInternational: null,
      morale: 80,
      stamina: 100,
      injuredUntil: null,
      suspendedMatches: 0,
      isYouth: false,
      isStarter: true,
      seasonsAtClub: 1,
      seasonStats: createEmptySeasonStats(),
      loanFromClubId: null,
    }));
  };

  const homePlayers = makeSquad("home", "JUV");
  const awayPlayers = makeSquad("away", "ADV");

  const home: Club = {
    id: "home",
    regionId: "r1",
    leagueId: "l1",
    stateCode: "SP",
    slug: "juventus-sp",
    name: "Juventus-SP",
    primaryColor: "#6b1f2e",
    secondaryColor: "#ffffff",
    stadiumName: "Arena Javari",
    stadiumCapacity: 3_800,
    stadiumNamingRights: null,
    pitchCondition: 95,
    coachName: "Treinador",
    reputation: 45,
    youthLevel: 60,
    cohesion: 70,
    finances: {
      balance: 1_500_000,
      totalDebt: 0,
      monthlyWageBill: 250_000,
      missedPayments: 0,
      transferbanUntil: null,
      ffpPointsDeducted: 0,
    },
    tactics: {
      formation: "4-3-3",
      mentality: "balanced",
      starterIds: homePlayers.map((p) => p.id),
      captainId: homePlayers[0]?.id ?? null,
      customSlots,
    },
  };

  const away: Club = {
    ...home,
    id: "away",
    slug: "linense",
    name: "Linense",
    tactics: {
      formation: "4-4-2",
      mentality: "balanced",
      starterIds: awayPlayers.map((p) => p.id),
      captainId: awayPlayers[0]?.id ?? null,
    },
  };

  return {
    id: "save-custom",
    name: "Custom Tactics Save",
    gameMode: "classic",
    currentDate: "2027-01-10",
    userClubId: "home",
    boardConfidence: 75,
    activeCountryCodes: ["BRA"],
    rngState: 2027,
    snapshotVersion: 1,
    world: {
      regions: [region],
      leagues: [league],
      seasons: [season],
      clubs: [home, away],
      players: [...homePlayers, ...awayPlayers],
      playerHistory: [],
      contracts: [],
      sponsorships: [],
      loans: [],
      stadiumEvents: [],
      fixtures: [
        {
          id: "fx-1",
          leagueId: "l1",
          seasonId: "s1",
          round: 1,
          matchDate: "2027-01-14",
          stage: "regular",
          homeClubId: "home",
          awayClubId: "away",
          homeGoals: null,
          awayGoals: null,
          weather: null,
          status: "scheduled",
        },
        {
          id: "fx-2",
          leagueId: "l1",
          seasonId: "s1",
          round: 2,
          matchDate: "2027-01-21",
          stage: "regular",
          homeClubId: "away",
          awayClubId: "home",
          homeGoals: null,
          awayGoals: null,
          weather: null,
          status: "scheduled",
        },
      ],
      matchLogs: [],
      awards: [],
      news: [],
    },
  };
}

describe("Live match custom tactics & expanded play-by-play", () => {
  it("preserves customSlots in prepareLiveMatch and persists updates in commitLiveMatch", () => {
    const customSlots = makeCustomSlots();
    const save = buildScenario(customSlots);

    const prepared = prepareLiveMatch(save, 12345);
    expect(prepared.kind).toBe("ready");
    if (prepared.kind !== "ready") return;

    expect(prepared.session.userLineup?.isCustomFormation).toBe(true);
    expect(prepared.session.userLineup?.slots[6]?.xPercent).toBe(50);
    expect(prepared.session.userLineup?.slots[6]?.yPercent).toBe(38);

    // Move slot 6 (MEI) to ataque (sa_c) during live match and commit
    const updatedSlots = customSlots.map((s) =>
      s.index === 6
        ? { ...s, zoneId: "sa_c", roleLabel: "SA" as const, sector: "ATT" as const, xPercent: 50, yPercent: 28 }
        : s,
    );
    const committed = commitLiveMatch(
      prepared.session,
      "attacking",
      undefined,
      new Map(),
      "4-3-3",
      undefined,
      undefined,
      undefined,
      updatedSlots,
    );
    const savedClub = committed.save.world.clubs.find((c) => c.id === "home");
    expect(savedClub?.tactics.customSlots?.[6]?.zoneId).toBe("sa_c");
    expect(savedClub?.tactics.customSlots?.[6]?.sector).toBe("ATT");

    // Passing null explicitly clears customSlots (back to preset formation)
    const cleared = commitLiveMatch(
      prepared.session,
      "balanced",
      undefined,
      new Map(),
      "4-4-2",
      undefined,
      undefined,
      undefined,
      null,
    );
    const clearedClub = cleared.save.world.clubs.find((c) => c.id === "home");
    expect(clearedClub?.tactics.customSlots).toBeUndefined();
    expect(clearedClub?.tactics.formation).toBe("4-4-2");
  });

  it("generates richer play-by-play big_chance events deterministically", () => {
    const save = buildScenario();
    const home = save.world.clubs[0]!;
    const away = save.world.clubs[1]!;
    const fixture = save.world.fixtures[0]!;
    const homeSquad = save.world.players.filter((p) => p.clubId === "home");
    const awaySquad = save.world.players.filter((p) => p.clubId === "away");

    const sim1 = simulateMatch({
      fixture,
      homeClub: home,
      awayClub: away,
      homeSquad,
      awaySquad,
      climateZone: "tropical",
      hemisphere: "south",
      rng: createSeededRng(4242),
    });
    const sim2 = simulateMatch({
      fixture,
      homeClub: home,
      awayClub: away,
      homeSquad,
      awaySquad,
      climateZone: "tropical",
      hemisphere: "south",
      rng: createSeededRng(4242),
    });

    const chances1 = sim1.matchLog.events.filter((e) => e.type === "big_chance");
    expect(chances1.length).toBeGreaterThanOrEqual(13);
    expect(chances1.length).toBeLessThanOrEqual(19);
    expect(sim1.matchLog.events).toEqual(sim2.matchLog.events);
  });
});

