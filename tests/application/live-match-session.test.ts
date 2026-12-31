import { describe, expect, it } from "vitest";
import { commitLiveMatch } from "@/application/use-cases/commit-live-match.use-case";
import { prepareLiveMatch } from "@/application/use-cases/prepare-live-match.use-case";
import type { Club } from "@/domain/entities/club";
import type { League, Region, Season } from "@/domain/entities/competition";
import { createEmptySeasonStats, type Player } from "@/domain/entities/player";
import type { GameSave } from "@/domain/entities/save";
import { simulateMatch } from "@/domain/services/match-simulator";
import { createSeededRng } from "@/domain/services/seeded-rng";

function makeRegion(id: string): Region {
  return {
    id,
    countryCode: "BRA",
    name: "Brasil",
    confederation: "CONMEBOL",
    calendarType: "annual",
    climateZone: "tropical",
    hemisphere: "south",
  };
}

function makeLeague(
  id: string,
  regionId: string,
  name: string,
  division: number,
  clubCount: number,
): League {
  return {
    id,
    regionId,
    name,
    competitionType: "league",
    division,
    clubCount,
    promotedCount: 0,
    relegatedCount: 0,
    doubleRoundRobin: true,
    stateCode: "SP",
    seasonStartMonth: 1,
    seasonEndMonth: 12,
  };
}

function makeSeason(id: string, leagueId: string, clubIds: readonly string[]): Season {
  return {
    id,
    leagueId,
    seasonNumber: 1,
    label: "2026",
    startDate: "2026-01-01",
    endDate: "2026-12-31",
    status: "active",
    championClubId: null,
    standings: clubIds.map((clubId) => ({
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
}

function makeClub(
  id: string,
  name: string,
  formation: Club["tactics"]["formation"],
  leagueId = "l1",
  regionId = "r1",
): Club {
  return {
    id,
    regionId,
    leagueId,
    stateCode: "SP",
    slug: name.toLowerCase(),
    name,
    primaryColor: "#16a34a",
    secondaryColor: "#ffffff",
    stadiumName: "Estádio",
    stadiumCapacity: 20_000,
    stadiumNamingRights: null,
    pitchCondition: 95,
    coachName: "Técnico",
    reputation: 70,
    youthLevel: 60,
    cohesion: 70,
    finances: {
      balance: 5_000_000,
      totalDebt: 0,
      monthlyWageBill: 200_000,
      missedPayments: 0,
      transferbanUntil: null,
      ffpPointsDeducted: 0,
    },
    tactics: { formation, mentality: "balanced", starterIds: [], captainId: null },
  };
}

function makeStarters(clubId: string, prefix: string): Player[] {
  const positions: Player["primaryPosition"][] = [
    "GOL",
    "LD",
    "ZAG",
    "ZAG",
    "LE",
    "VOL",
    "MC",
    "MEI",
    "PD",
    "PE",
    "ATA",
  ];
  return positions.map((pos, idx) => ({
    id: `${clubId}-p-${idx + 1}`,
    clubId,
    name: `${prefix} Jogador ${idx + 1}`,
    age: 24,
    nationalityCode: "BRA",
    primaryPosition: pos,
    secondaryPositions: [],
    preferredFoot: "right",
    attributes:
      pos === "GOL"
        ? { kind: "goalkeeper", diving: 75, handling: 74, kicking: 70, reflexes: 76, speed: 50, positioning: 74 }
        : { kind: "outfield", pace: 75, shooting: 72, passing: 73, dribbling: 74, defending: 65, physical: 73 },
    overall: 74,
    potential: 80,
    playStyles: [],
    marketValue: 1_000_000,
    wage: 30_000,
    contractEndDate: "2028-12-31",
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
}

describe("Live Match Session Use Cases", () => {
  it("commits live formation, mentality, and exact outPlayerId -> playerId substitutions", () => {
    const home = makeClub("home", "Juventus-SP", "4-4-2");
    const away = makeClub("away", "Portuguesa", "4-4-2");
    const starters = makeStarters(home.id, "JUV");
    const outPlayer = { ...starters[9]!, stamina: 50 };
    const inPlayer = { ...starters[9]!, id: "home-sub-12", name: "Jovem Promessa", stamina: 100 };
    const fixtureId = "fx-1";

    const save: GameSave = {
      id: "save-1",
      name: "Teste",
      gameMode: "classic",
      currentDate: "2026-02-01",
      userClubId: home.id,
      boardConfidence: 70,
      activeCountryCodes: ["BRA"],
      rngState: 123,
      snapshotVersion: 1,
      world: {
        regions: [],
        leagues: [],
        seasons: [],
        clubs: [home, away],
        players: [...starters.slice(0, 9), outPlayer, starters[10]!, inPlayer],
        playerHistory: [],
        contracts: [],
        sponsorships: [],
        loans: [],
        stadiumEvents: [],
        fixtures: [
          {
            id: fixtureId,
            leagueId: "l1",
            seasonId: "s1",
            round: 1,
            stage: "regular",
            matchDate: "2026-02-01",
            homeClubId: home.id,
            awayClubId: away.id,
            homeGoals: 1,
            awayGoals: 0,
            weather: null,
            status: "played",
          },
        ],
        matchLogs: [
          {
            id: "log-1",
            fixtureId,
            homeXg: 1.2,
            awayXg: 0.7,
            homePossession: 53,
            homeShots: 10,
            awayShots: 6,
            events: [],
            playerRatings: {},
            attendance: 3000,
            gateRevenue: 90_000,
          },
        ],
        awards: [],
        news: [],
      },
    };

    const result = commitLiveMatch(
      {
        fixture: save.world.fixtures[0]!,
        homeClub: home,
        awayClub: away,
        targetDate: "2026-02-01",
        finalHomeGoals: 1,
        finalAwayGoals: 0,
        penaltyHomeGoals: null,
        penaltyAwayGoals: null,
        homePossession: 53,
        homeShots: 10,
        awayShots: 6,
        homeXg: 1.2,
        awayXg: 0.7,
        stage: "regular",
        weather: {
          type: "clear",
          temperatureC: 24,
          windKmh: 8,
          visibility: 100,
          timeOfDay: "day",
          modifiers: {
            ballSpeed: 1,
            passAccuracyDelta: 0,
            longShotBonus: 0,
            gkErrorDelta: 0,
            staminaDrainMultiplier: 1,
            physicalWeightMultiplier: 1,
            crossAccuracyDelta: 0,
          },
        },
        events: [],
        competitionName: "Paulistão A2",
        isUserHome: true,
        simulatedRoundSave: save,
        roundSummary: [],
      },
      "attacking",
      [{ playerId: inPlayer.id, outPlayerId: outPlayer.id, minute: 46 }],
      new Map(),
      "4-3-3",
    );

    const updatedClub = result.save.world.clubs.find((c) => c.id === home.id)!;
    expect(updatedClub.tactics.formation).toBe("4-3-3");
    expect(updatedClub.tactics.mentality).toBe("attacking");

    const updatedOut = result.save.world.players.find((p) => p.id === outPlayer.id)!;
    const updatedIn = result.save.world.players.find((p) => p.id === inPlayer.id)!;
    expect(updatedOut.stamina).toBe(58);
    expect(updatedIn.seasonStats.appearances).toBe(1);

    const subEvent = result.save.world.matchLogs[0]!.events.find((e) => e.type === "substitution");
    expect(subEvent?.secondaryPlayerId).toBe(outPlayer.id);
    expect(subEvent?.description).toContain(inPlayer.name);
    expect(subEvent?.description).toContain(outPlayer.name);
  });

  it("populates roundSummary with timed goalEvents matching final scores for same-day matches", () => {
    const region = makeRegion("r1");
    const leagueA = makeLeague("l1", region.id, "Paulistão A2", 2, 4);
    const leagueB = makeLeague("l2", region.id, "Paulistão A1", 1, 2);

    const home = makeClub("c-juv", "Juventus-SP", "4-4-2", leagueA.id, region.id);
    const away = makeClub("c-por", "Portuguesa", "4-4-2", leagueA.id, region.id);
    const otherH = makeClub("c-sbe", "São Bento", "4-3-3", leagueA.id, region.id);
    const otherA = makeClub("c-itu", "Ituano", "4-4-2", leagueA.id, region.id);
    const regH = makeClub("c-pal", "Palmeiras", "4-3-3", leagueB.id, region.id);
    const regA = makeClub("c-cor", "Corinthians", "4-4-2", leagueB.id, region.id);

    const clubs = [home, away, otherH, otherA, regH, regA];
    const players = clubs.flatMap((c) => makeStarters(c.id, c.name.slice(0, 3).toUpperCase()));

    const save: GameSave = {
      id: "save-2",
      name: "Teste Rodada",
      gameMode: "classic",
      currentDate: "2026-02-01",
      userClubId: home.id,
      boardConfidence: 70,
      activeCountryCodes: ["BRA"],
      rngState: 98765,
      snapshotVersion: 1,
      world: {
        regions: [region],
        leagues: [leagueA, leagueB],
        seasons: [
          makeSeason("s1", leagueA.id, [home.id, away.id, otherH.id, otherA.id]),
          makeSeason("s2", leagueB.id, [regH.id, regA.id]),
        ],
        clubs,
        players,
        playerHistory: [],
        contracts: [],
        sponsorships: [],
        loans: [],
        stadiumEvents: [],
        fixtures: [
          {
            id: "fx-user",
            leagueId: leagueA.id,
            seasonId: "s1",
            round: 1,
            stage: "regular",
            matchDate: "2026-02-01",
            homeClubId: home.id,
            awayClubId: away.id,
            homeGoals: null,
            awayGoals: null,
            weather: null,
            status: "scheduled",
          },
          {
            id: "fx-same-league",
            leagueId: leagueA.id,
            seasonId: "s1",
            round: 1,
            stage: "regular",
            matchDate: "2026-02-01",
            homeClubId: otherH.id,
            awayClubId: otherA.id,
            homeGoals: null,
            awayGoals: null,
            weather: null,
            status: "scheduled",
          },
          {
            id: "fx-same-region",
            leagueId: leagueB.id,
            seasonId: "s2",
            round: 1,
            stage: "regular",
            matchDate: "2026-02-01",
            homeClubId: regH.id,
            awayClubId: regA.id,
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

    const prepared = prepareLiveMatch(save);
    expect(prepared.kind).toBe("ready");
    if (prepared.kind !== "ready") return;

    const { roundSummary } = prepared.session;
    expect(roundSummary).toHaveLength(3);

    // Same competition sorted first, user match pinned at index 0
    expect(roundSummary[0]?.fixtureId).toBe("fx-user");
    expect(roundSummary[0]?.isUserMatch).toBe(true);
    expect(roundSummary[0]?.isSameCompetition).toBe(true);

    expect(roundSummary[1]?.fixtureId).toBe("fx-same-league");
    expect(roundSummary[1]?.isUserMatch).toBe(false);
    expect(roundSummary[1]?.isSameCompetition).toBe(true);

    expect(roundSummary[2]?.fixtureId).toBe("fx-same-region");
    expect(roundSummary[2]?.isUserMatch).toBe(false);
    expect(roundSummary[2]?.isSameCompetition).toBe(false);
    expect(roundSummary[2]?.competitionName).toBe("Paulistão A1");

    for (const match of roundSummary) {
      const homeGoalEvents = match.goalEvents.filter((g) => g.side === "home").length;
      const awayGoalEvents = match.goalEvents.filter((g) => g.side === "away").length;
      expect(homeGoalEvents).toBe(match.homeGoals);
      expect(awayGoalEvents).toBe(match.awayGoals);
      for (let i = 1; i < match.goalEvents.length; i++) {
        expect(match.goalEvents[i]!.minute).toBeGreaterThanOrEqual(match.goalEvents[i - 1]!.minute);
      }
      for (const g of match.goalEvents) {
        expect(g.scorerName.length).toBeGreaterThan(0);
      }
    }
  });

  it("respects club.tactics.starterIds in simulateMatch so bench players never play or score", () => {
    const homeStarters = makeStarters("home", "TIT");
    const awayStarters = makeStarters("away", "ADV");
    const benchStar: Player = {
      ...homeStarters[10]!,
      id: "home-bench-99",
      name: "Reserva Craque",
      overall: 99,
      attributes: {
        kind: "outfield",
        pace: 99,
        shooting: 99,
        passing: 99,
        dribbling: 99,
        defending: 90,
        physical: 99,
      },
      isStarter: false,
    };

    const homeClub: Club = {
      ...makeClub("home", "Juventus-SP", "4-3-3"),
      tactics: {
        formation: "4-3-3",
        mentality: "attacking",
        starterIds: homeStarters.map((p) => p.id),
        captainId: homeStarters[0]!.id,
      },
    };
    const awayClub: Club = {
      ...makeClub("away", "Linense", "4-3-3"),
      tactics: {
        formation: "4-3-3",
        mentality: "balanced",
        starterIds: awayStarters.map((p) => p.id),
        captainId: awayStarters[0]!.id,
      },
    };

    for (let seed = 101; seed <= 120; seed++) {
      const out = simulateMatch({
        fixture: {
          id: `fx-starters-${seed}`,
          leagueId: "l1",
          seasonId: "s1",
          round: 1,
          stage: "regular",
          matchDate: "2026-02-01",
          homeClubId: homeClub.id,
          awayClubId: awayClub.id,
          homeGoals: null,
          awayGoals: null,
          weather: null,
          status: "scheduled",
        },
        homeClub,
        awayClub,
        homeSquad: [benchStar, ...homeStarters],
        awaySquad: awayStarters,
        climateZone: "tropical",
        hemisphere: "south",
        rng: createSeededRng(seed),
      });

      expect(out.playerDeltas.some((d) => d.playerId === benchStar.id)).toBe(false);
      expect(out.matchLog.events.some((e) => e.playerId === benchStar.id)).toBe(false);
      expect(out.matchLog.events.some((e) => e.secondaryPlayerId === benchStar.id)).toBe(false);
    }
  });

  it("varies matchday outcomes dynamically when given different runtimeSeed values", () => {
    const region = makeRegion("r1");
    const league = makeLeague("l1", region.id, "Paulistão A2", 2, 4);
    const home = makeClub("c-juv", "Juventus-SP", "4-3-3", league.id, region.id);
    const away = makeClub("c-lin", "Linense", "4-3-3", league.id, region.id);
    const otherH = makeClub("c-sbe", "São Bento", "4-3-3", league.id, region.id);
    const otherA = makeClub("c-itu", "Ituano", "4-4-2", league.id, region.id);
    const clubs = [home, away, otherH, otherA];
    const players = clubs.flatMap((c) => makeStarters(c.id, c.name.slice(0, 3).toUpperCase()));

    const save: GameSave = {
      id: "save-rng",
      name: "Teste RNG",
      gameMode: "classic",
      currentDate: "2026-02-01",
      userClubId: home.id,
      boardConfidence: 70,
      activeCountryCodes: ["BRA"],
      rngState: 424242,
      snapshotVersion: 1,
      world: {
        regions: [region],
        leagues: [league],
        seasons: [makeSeason("s1", league.id, [home.id, away.id, otherH.id, otherA.id])],
        clubs,
        players,
        playerHistory: [],
        contracts: [],
        sponsorships: [],
        loans: [],
        stadiumEvents: [],
        fixtures: [
          {
            id: "fx-u",
            leagueId: league.id,
            seasonId: "s1",
            round: 1,
            stage: "regular",
            matchDate: "2026-02-01",
            homeClubId: home.id,
            awayClubId: away.id,
            homeGoals: null,
            awayGoals: null,
            weather: null,
            status: "scheduled",
          },
          {
            id: "fx-o",
            leagueId: league.id,
            seasonId: "s1",
            round: 1,
            stage: "regular",
            matchDate: "2026-02-01",
            homeClubId: otherH.id,
            awayClubId: otherA.id,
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

    const signatures = new Set<string>();
    const seeds = [11111, 22222, 33333, 44444, 55555, 66666];
    for (const s of seeds) {
      const res = prepareLiveMatch(save, s);
      expect(res.kind).toBe("ready");
      if (res.kind !== "ready") continue;
      signatures.add(
        JSON.stringify({
          h: res.session.finalHomeGoals,
          a: res.session.finalAwayGoals,
          ev: res.session.events.map((e) => `${e.minute}:${e.type}:${e.playerId}`),
          round: res.session.roundSummary.map((r) => `${r.homeGoals}-${r.awayGoals}`),
        }),
      );
    }

    // Different runtime seeds produce varied dynamic matchdays
    expect(signatures.size).toBeGreaterThan(2);

    // Same runtime seed stays deterministic for unit/replay consistency
    const repA = prepareLiveMatch(save, 777777);
    const repB = prepareLiveMatch(save, 777777);
    expect(repA.kind).toBe("ready");
    expect(repB.kind).toBe("ready");
    if (repA.kind === "ready" && repB.kind === "ready") {
      expect(repA.session.finalHomeGoals).toBe(repB.session.finalHomeGoals);
      expect(repA.session.finalAwayGoals).toBe(repB.session.finalAwayGoals);
      expect(repA.session.events).toEqual(repB.session.events);
    }
  });
});

