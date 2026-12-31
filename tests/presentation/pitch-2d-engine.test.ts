import { describe, expect, it } from "vitest";
import { commitLiveMatch } from "@/application/use-cases/commit-live-match.use-case";
import type { Club } from "@/domain/entities/club";
import type { MatchEvent } from "@/domain/entities/fixture";
import { createEmptySeasonStats, type Player } from "@/domain/entities/player";
import type { GameSave } from "@/domain/entities/save";
import {
  createPitchSimState,
  PITCH_HEIGHT,
  PITCH_PAD_X,
  PITCH_PAD_Y,
  PITCH_WIDTH,
  stepPitchSim,
  syncPitchLineupAndFormation,
} from "@/presentation/lib/pitch-2d-engine";

function makeClub(id: string, name: string, formation: Club["tactics"]["formation"]): Club {
  return {
    id,
    regionId: "r1",
    leagueId: "l1",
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

describe("2D Football Manager Pitch Simulation Engine", () => {
  it("initializes 22 players inside pitch bounds in real formations", () => {
    const home = makeClub("home", "Palmeiras", "4-3-3");
    const away = makeClub("away", "Juventus-SP", "4-4-2");
    const sim = createPitchSimState({
      homeClub: home,
      awayClub: away,
      homeStarters: makeStarters(home.id, "PAL"),
      awayStarters: makeStarters(away.id, "JUV"),
      homePossession: 58,
    });

    expect(sim.players).toHaveLength(22);
    expect(sim.players.filter((p) => p.team === "home")).toHaveLength(11);
    expect(sim.players.filter((p) => p.team === "away")).toHaveLength(11);
    expect(sim.players.filter((p) => p.role === "gk")).toHaveLength(2);
    for (const p of sim.players) {
      expect(p.x).toBeGreaterThanOrEqual(PITCH_PAD_X);
      expect(p.x).toBeLessThanOrEqual(PITCH_WIDTH - PITCH_PAD_X);
      expect(p.y).toBeGreaterThanOrEqual(PITCH_PAD_Y);
      expect(p.y).toBeLessThanOrEqual(PITCH_HEIGHT - PITCH_PAD_Y);
    }
  });

  it("keeps the ball pinned to the carrier's feet during dribble and executes real passes", () => {
    const home = makeClub("home", "Palmeiras", "4-3-3");
    const away = makeClub("away", "Corinthians", "4-4-2");
    const sim = createPitchSimState({
      homeClub: home,
      awayClub: away,
      homeStarters: makeStarters(home.id, "PAL"),
      awayStarters: makeStarters(away.id, "COR"),
      homePossession: 55,
    });

    let sawDribbleClose = false;
    let sawPass = false;
    for (let i = 0; i < 160; i++) {
      stepPitchSim(sim, 0.03, 1, [], home.id, away.id);
      if (sim.ball.state === "pass") {
        sawPass = true;
      }
      if (sim.ball.state === "dribble" && sim.ball.ownerId) {
        const owner = sim.players.find((p) => p.id === sim.ball.ownerId);
        if (owner) {
          const d = Math.hypot(sim.ball.x - owner.x, sim.ball.y - owner.y);
          expect(d).toBeLessThan(20);
          sawDribbleClose = true;
        }
      }
    }

    expect(sawPass).toBe(true);
    expect(sawDribbleClose).toBe(true);
  });

  it("choreographs a goal shot, shakes the opponent net, and shows GOL banner", () => {
    const home = makeClub("home", "Palmeiras", "4-3-3");
    const away = makeClub("away", "Santos", "4-4-2");
    const homeStarters = makeStarters(home.id, "PAL");
    const scorer = homeStarters[10]!;

    const sim = createPitchSimState({
      homeClub: home,
      awayClub: away,
      homeStarters,
      awayStarters: makeStarters(away.id, "SAN"),
      homePossession: 54,
    });

    const events: MatchEvent[] = [
      {
        minute: 12,
        type: "goal",
        clubId: home.id,
        playerId: scorer.id,
        secondaryPlayerId: homeStarters[7]!.id,
        description: `Gol de ${scorer.name}!`,
      },
    ];

    // Step through buildup (min 11) and goal (min 12)
    for (let i = 0; i < 10; i++) {
      stepPitchSim(sim, 0.03, 11, events, home.id, away.id);
    }
    let sawShot = false;
    let sawNetShake = false;
    let sawGoalBanner = false;

    for (let i = 0; i < 80; i++) {
      stepPitchSim(sim, 0.03, 12, events, home.id, away.id);
      if (sim.ball.state === "shot" && sim.ball.isGoalShot) sawShot = true;
      if (sim.netShakeSide === "right") sawNetShake = true;
      if (sim.activeBanner?.tone === "goal") sawGoalBanner = true;
    }

    expect(sawShot).toBe(true);
    expect(sawNetShake).toBe(true);
    expect(sawGoalBanner).toBe(true);
  });

  it("syncs formation coordinates and live substitutions in-place without resetting the ball", () => {
    const home = makeClub("home", "Palmeiras", "4-4-2");
    const away = makeClub("away", "Flamengo", "4-4-2");
    const homeStarters = makeStarters(home.id, "PAL");
    const sim = createPitchSimState({
      homeClub: home,
      awayClub: away,
      homeStarters,
      awayStarters: makeStarters(away.id, "FLA"),
      homePossession: 52,
    });

    const ballBeforeX = sim.ball.x;
    const ballBeforeY = sim.ball.y;
    const outgoing = homeStarters[10]!;
    const subIn: Player = { ...outgoing, id: "home-sub-99", name: "Reserva Estrela" };
    const nextStarters = homeStarters.map((p) => (p.id === outgoing.id ? subIn : p));

    // Suppose outgoing striker currently holds the ball
    sim.ball.ownerId = outgoing.id;

    syncPitchLineupAndFormation(sim, "home", "3-5-2", nextStarters);

    // Ball position preserved, owner updated to incoming sub
    expect(sim.ball.x).toBe(ballBeforeX);
    expect(sim.ball.y).toBe(ballBeforeY);
    expect(sim.ball.ownerId).toBe("home-sub-99");
    expect(sim.players.some((p) => p.id === "home-sub-99" && p.name === "Reserva Estrela")).toBe(true);
    // 3-5-2 has 3 defenders on home side
    expect(sim.players.filter((p) => p.team === "home" && p.role === "def")).toHaveLength(3);
    expect(sim.players.filter((p) => p.team === "home" && p.role === "mid")).toHaveLength(5);
  });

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
});

