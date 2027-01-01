import { describe, expect, it } from "vitest";
import { commitLiveMatch } from "@/application/use-cases/commit-live-match.use-case";
import { executeGameCommand } from "@/application/use-cases/execute-game-command.use-case";
import type { Club } from "@/domain/entities/club";
import { createEmptySeasonStats, type Player } from "@/domain/entities/player";
import type { GameSave } from "@/domain/entities/save";
import { resolveEffectiveRoles } from "@/domain/services/lineup-service";
import {
  PENALTY_TARGET_ZONES,
  calculatePenaltyConversionChance,
  resolvePenaltyKick,
} from "@/domain/services/penalty-service";
import type { Position } from "@/domain/types/enums";

function makePlayer(
  id: string,
  clubId: string,
  name: string,
  pos: Position,
  overall: number,
  overrides: Partial<Player> = {},
): Player {
  return {
    id,
    clubId,
    name,
    age: 26,
    nationalityCode: "BRA",
    primaryPosition: pos,
    secondaryPositions: [],
    preferredFoot: "right",
    attributes:
      pos === "GOL"
        ? {
            kind: "goalkeeper",
            diving: overall,
            handling: overall,
            kicking: overall,
            reflexes: overall,
            speed: 55,
            positioning: overall,
          }
        : {
            kind: "outfield",
            pace: overall,
            shooting: overall,
            passing: overall,
            dribbling: overall,
            defending: overall,
            physical: overall,
          },
    overall,
    potential: overall + 2,
    playStyles: [],
    marketValue: 1_000_000,
    wage: 30_000,
    contractEndDate: "2028-12-31",
    releaseClauseDomestic: null,
    releaseClauseInternational: null,
    morale: 75,
    stamina: 95,
    injuredUntil: null,
    suspendedMatches: 0,
    isYouth: false,
    isStarter: true,
    seasonsAtClub: 2,
    seasonStats: createEmptySeasonStats(),
    loanFromClubId: null,
    ...overrides,
  };
}

function makeClub(id: string, name: string, starterIds: readonly string[] = []): Club {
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
      monthlyWageBill: 250_000,
      missedPayments: 0,
      transferbanUntil: null,
      ffpPointsDeducted: 0,
    },
    tactics: {
      formation: "4-3-3",
      mentality: "balanced",
      starterIds,
      captainId: null,
    },
  };
}

describe("Set-Piece Roles & Live Penalties", () => {
  it("picks smart defaults and respects custom captain, free-kick, and corner roles", () => {
    const gk = makePlayer("p-gk", "c1", "Goleiro", "GOL", 78);
    const leaderCb = makePlayer("p-cb", "c1", "Xerife", "ZAG", 79, {
      age: 32,
      playStyles: ["leader"],
    });
    const deadBallMid = makePlayer("p-fk", "c1", "Batedor", "MEI", 80, {
      playStyles: ["dead_ball"],
      attributes: {
        kind: "outfield",
        pace: 74,
        shooting: 88,
        passing: 86,
        dribbling: 82,
        defending: 55,
        physical: 70,
      },
    });
    const playmaker = makePlayer("p-ck", "c1", "Garçom", "MC", 78, {
      playStyles: ["playmaker"],
      attributes: {
        kind: "outfield",
        pace: 72,
        shooting: 70,
        passing: 92,
        dribbling: 86,
        defending: 62,
        physical: 72,
      },
    });
    const striker = makePlayer("p-st", "c1", "Matador", "ATA", 82);

    const starters = [gk, leaderCb, deadBallMid, playmaker, striker];
    const defaultClub = makeClub("c1", "Juventus-SP", starters.map((p) => p.id));
    const defaults = resolveEffectiveRoles(defaultClub, starters);

    expect(defaults.captainId).toBe("p-cb");
    expect(defaults.freeKickTakerId).toBe("p-fk");
    expect(defaults.cornerTakerId).toBe("p-fk"); // dead_ball + passing 86

    const customClub: Club = {
      ...defaultClub,
      tactics: {
        ...defaultClub.tactics,
        captainId: "p-st",
        freeKickTakerId: "p-st",
        cornerTakerId: "p-ck",
      },
    };
    const custom = resolveEffectiveRoles(customClub, starters);
    expect(custom.captainId).toBe("p-st");
    expect(custom.freeKickTakerId).toBe("p-st");
    expect(custom.cornerTakerId).toBe("p-ck");
  });

  it("computes realistic penalty conversion odds and resolves kicks deterministically", () => {
    const elite = makePlayer("p-el", "c1", "Cobrador", "ATA", 88, {
      playStyles: ["clinical_finisher", "dead_ball"],
      morale: 90,
      attributes: {
        kind: "outfield",
        pace: 84,
        shooting: 92,
        passing: 80,
        dribbling: 86,
        defending: 40,
        physical: 80,
      },
    });
    const tiredDef = makePlayer("p-def", "c1", "Zagueiro Cansado", "ZAG", 68, {
      stamina: 40,
      attributes: {
        kind: "outfield",
        pace: 62,
        shooting: 45,
        passing: 60,
        dribbling: 55,
        defending: 74,
        physical: 74,
      },
    });
    const normalGk = makePlayer("gk-1", "c2", "Goleiro Comum", "GOL", 70);
    const saverGk = makePlayer("gk-2", "c2", "Pegador", "GOL", 84, {
      playStyles: ["penalty_saver"],
    });

    const eliteVsNormal = calculatePenaltyConversionChance(elite, normalGk, 25);
    const eliteVsSaver = calculatePenaltyConversionChance(elite, saverGk, 25);
    const tiredVsNormal = calculatePenaltyConversionChance(tiredDef, normalGk, 85);

    expect(eliteVsNormal).toBeGreaterThan(eliteVsSaver);
    expect(eliteVsNormal).toBeGreaterThan(tiredVsNormal);
    expect(eliteVsNormal).toBeLessThanOrEqual(0.93);
    expect(tiredVsNormal).toBeGreaterThanOrEqual(0.42);

    const resA = resolvePenaltyKick({
      kicker: elite,
      goalkeeper: normalGk,
      clubName: "Palmeiras",
      opponentName: "Rival",
      minute: 35,
      seed: 123456,
    });
    const resB = resolvePenaltyKick({
      kicker: elite,
      goalkeeper: normalGk,
      clubName: "Palmeiras",
      opponentName: "Rival",
      minute: 35,
      seed: 123456,
    });
    expect(resA).toEqual(resB);
    expect(["goal", "saved", "missed"]).toContain(resA.outcome);
  });

  it("updates captain, free-kick, and corner takers via executeGameCommand", () => {
    const club = makeClub("c1", "Juventus-SP", ["p1", "p2", "p3"]);
    const p1 = makePlayer("p1", "c1", "Um", "ZAG", 75);
    const p2 = makePlayer("p2", "c1", "Dois", "MEI", 78);
    const p3 = makePlayer("p3", "c1", "Três", "ATA", 79);
    const save: GameSave = {
      id: "save-roles",
      name: "Roles",
      gameMode: "classic",
      currentDate: "2026-02-01",
      userClubId: club.id,
      boardConfidence: 70,
      activeCountryCodes: ["BRA"],
      rngState: 1,
      snapshotVersion: 1,
      world: {
        regions: [],
        leagues: [],
        seasons: [],
        clubs: [club],
        players: [p1, p2, p3],
        playerHistory: [],
        contracts: [],
        sponsorships: [],
        loans: [],
        stadiumEvents: [],
        fixtures: [],
        matchLogs: [],
        awards: [],
        news: [],
      },
    };

    const res = executeGameCommand(save, {
      type: "update_roles",
      captainId: "p1",
      freeKickTakerId: "p2",
      cornerTakerId: "p3",
    });

    expect(res.ok).toBe(true);
    const updated = res.save.world.clubs[0]!;
    expect(updated.tactics.captainId).toBe("p1");
    expect(updated.tactics.freeKickTakerId).toBe("p2");
    expect(updated.tactics.cornerTakerId).toBe("p3");
  });

  it("reconciles score, standings, player goals, and GK clean sheet when a live penalty flips outcome", () => {
    const home = makeClub("c1", "Juventus-SP", ["p-kicker", "p-orig"]);
    const away = makeClub("c2", "Rival FC", ["gk-opp"]);
    const kicker = makePlayer("p-kicker", "c1", "Artista", "MEI", 82);
    const orig = makePlayer("p-orig", "c1", "Original", "ATA", 79, {
      seasonStats: { ...createEmptySeasonStats(), goals: 1 },
    });
    const oppGk = makePlayer("gk-opp", "c2", "Muralha", "GOL", 78, {
      seasonStats: { ...createEmptySeasonStats(), goalsConceded: 0, cleanSheets: 1 },
    });

    const baseSave = (homeGoals: number, awayGoals: number, oppGkConceded: number, oppGkClean: number): GameSave => ({
      id: "s-pen",
      name: "Penalty Test",
      gameMode: "classic",
      currentDate: "2026-02-01",
      userClubId: home.id,
      boardConfidence: 70,
      activeCountryCodes: ["BRA"],
      rngState: 99,
      snapshotVersion: 1,
      world: {
        regions: [],
        leagues: [],
        seasons: [
          {
            id: "sea-1",
            leagueId: "l1",
            seasonNumber: 1,
            label: "2026",
            startDate: "2026-01-01",
            endDate: "2026-12-31",
            status: "active",
            championClubId: null,
            standings: [
              {
                clubId: home.id,
                played: 1,
                won: homeGoals > awayGoals ? 1 : 0,
                drawn: homeGoals === awayGoals ? 1 : 0,
                lost: homeGoals < awayGoals ? 1 : 0,
                goalsFor: homeGoals,
                goalsAgainst: awayGoals,
                points: homeGoals > awayGoals ? 3 : homeGoals === awayGoals ? 1 : 0,
                pointDeduction: 0,
              },
              {
                clubId: away.id,
                played: 1,
                won: awayGoals > homeGoals ? 1 : 0,
                drawn: homeGoals === awayGoals ? 1 : 0,
                lost: awayGoals < homeGoals ? 1 : 0,
                goalsFor: awayGoals,
                goalsAgainst: homeGoals,
                points: awayGoals > homeGoals ? 3 : homeGoals === awayGoals ? 1 : 0,
                pointDeduction: 0,
              },
            ],
          },
        ],
        clubs: [home, away],
        players: [
          kicker,
          orig,
          {
            ...oppGk,
            seasonStats: {
              ...createEmptySeasonStats(),
              goalsConceded: oppGkConceded,
              cleanSheets: oppGkClean,
            },
          },
        ],
        playerHistory: [],
        contracts: [],
        sponsorships: [],
        loans: [],
        stadiumEvents: [],
        fixtures: [
          {
            id: "fx-1",
            leagueId: "l1",
            seasonId: "sea-1",
            round: 1,
            stage: "regular",
            matchDate: "2026-02-01",
            homeClubId: home.id,
            awayClubId: away.id,
            homeGoals,
            awayGoals,
            weather: null,
            status: "played",
          },
        ],
        matchLogs: [
          {
            id: "log-1",
            fixtureId: "fx-1",
            homeXg: 1.5,
            awayXg: 0.4,
            homePossession: 55,
            homeShots: 12,
            awayShots: 4,
            events: [
              {
                minute: 40,
                type: "penalty_awarded",
                clubId: home.id,
                playerId: orig.id,
                secondaryPlayerId: null,
                description: "Pênalti!",
              },
              homeGoals > 0
                ? {
                    minute: 41,
                    type: "goal",
                    clubId: home.id,
                    playerId: orig.id,
                    secondaryPlayerId: null,
                    description: "GOL DE PÊNALTI!",
                  }
                : {
                    minute: 41,
                    type: "penalty_saved",
                    clubId: away.id,
                    playerId: orig.id,
                    secondaryPlayerId: null,
                    description: "DEFENDEU!",
                  },
            ],
            playerRatings: { "gk-opp": 7.0 },
            attendance: 5000,
            gateRevenue: 150_000,
          },
        ],
        awards: [],
        news: [],
      },
    });

    const baseSession = (save: GameSave, finalHome: number) => ({
      fixture: save.world.fixtures[0]!,
      homeClub: home,
      awayClub: away,
      targetDate: "2026-02-01",
      finalHomeGoals: finalHome,
      finalAwayGoals: 0,
      penaltyHomeGoals: null,
      penaltyAwayGoals: null,
      homePossession: 55,
      homeShots: 12,
      awayShots: 4,
      homeXg: 1.5,
      awayXg: 0.4,
      stage: "regular",
      weather: {
        type: "clear" as const,
        temperatureC: 24,
        windKmh: 8,
        visibility: 100,
        timeOfDay: "day" as const,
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
      events: save.world.matchLogs[0]!.events,
      competitionName: "Paulistão A2",
      isUserHome: true,
      simulatedRoundSave: save,
      roundSummary: [],
    });

    // Case 1: Pre-simulated MISS flipped into a GOAL by chosen kicker (0-0 -> 1-0)
    const missSave = baseSave(0, 0, 0, 1);
    const flippedToGoal = commitLiveMatch(
      baseSession(missSave, 0),
      undefined,
      undefined,
      new Map(),
      undefined,
      [
        {
          penaltyMinute: 40,
          kickerId: kicker.id,
          kickerName: kicker.name,
          scored: true,
          outcome: "goal",
          originallyScored: false,
          originalOutcomeMinute: 41,
          originalScorerId: orig.id,
          description: "GOL DE PÊNALTI! Artista marca!",
        },
      ],
    );

    expect(flippedToGoal.save.world.fixtures[0]?.homeGoals).toBe(1);
    const homeRow1 = flippedToGoal.save.world.seasons[0]!.standings.find((r) => r.clubId === home.id)!;
    const awayRow1 = flippedToGoal.save.world.seasons[0]!.standings.find((r) => r.clubId === away.id)!;
    expect(homeRow1.points).toBe(3);
    expect(homeRow1.won).toBe(1);
    expect(homeRow1.goalsFor).toBe(1);
    expect(awayRow1.points).toBe(0);
    expect(awayRow1.lost).toBe(1);
    expect(awayRow1.goalsAgainst).toBe(1);
    expect(flippedToGoal.save.world.players.find((p) => p.id === kicker.id)?.seasonStats.goals).toBe(1);
    expect(flippedToGoal.save.world.players.find((p) => p.id === oppGk.id)?.seasonStats.goalsConceded).toBe(1);
    expect(flippedToGoal.save.world.players.find((p) => p.id === oppGk.id)?.seasonStats.cleanSheets).toBe(0);

    // Case 2: Pre-simulated GOAL flipped into a SAVE (1-0 -> 0-0)
    const goalSave = baseSave(1, 0, 1, 0);
    const flippedToSave = commitLiveMatch(
      baseSession(goalSave, 1),
      undefined,
      undefined,
      new Map(),
      undefined,
      [
        {
          penaltyMinute: 40,
          kickerId: kicker.id,
          kickerName: kicker.name,
          scored: false,
          outcome: "saved",
          originallyScored: true,
          originalOutcomeMinute: 41,
          originalScorerId: orig.id,
          description: "DEFENDEU! Muralha pega a cobrança de Artista!",
        },
      ],
    );

    expect(flippedToSave.save.world.fixtures[0]?.homeGoals).toBe(0);
    const homeRow2 = flippedToSave.save.world.seasons[0]!.standings.find((r) => r.clubId === home.id)!;
    const awayRow2 = flippedToSave.save.world.seasons[0]!.standings.find((r) => r.clubId === away.id)!;
    expect(homeRow2.points).toBe(1);
    expect(homeRow2.drawn).toBe(1);
    expect(homeRow2.goalsFor).toBe(0);
    expect(awayRow2.points).toBe(1);
    expect(awayRow2.drawn).toBe(1);
    expect(awayRow2.goalsAgainst).toBe(0);
    expect(flippedToSave.save.world.players.find((p) => p.id === orig.id)?.seasonStats.goals).toBe(0);
    expect(flippedToSave.save.world.players.find((p) => p.id === oppGk.id)?.seasonStats.goalsConceded).toBe(0);
    expect(flippedToSave.save.world.players.find((p) => p.id === oppGk.id)?.seasonStats.cleanSheets).toBe(1);
  });

  it("always saves when kicker and goalkeeper choose the same corner (for & against)", () => {
    const kicker = makePlayer("pk", "c1", "Matador", "ATA", 90, {
      playStyles: ["clinical_finisher", "dead_ball"],
    });
    const gk = makePlayer("pgk", "c2", "Goleiro", "GOL", 62);

    for (const side of ["for", "against"] as const) {
      for (const zone of PENALTY_TARGET_ZONES) {
        const res = resolvePenaltyKick({
          kicker,
          goalkeeper: gk,
          clubName: "Clube A",
          opponentName: "Clube B",
          minute: 72,
          seed: 4242,
          side,
          explicitKickerZone: zone,
          explicitKeeperZone: zone,
        });
        expect(res.scored).toBe(false);
        expect(res.outcome).toBe("saved");
        expect(res.kickerZone).toBe(zone);
        expect(res.keeperZone).toBe(zone);
        expect(res.missVariant).toBeNull();
      }
    }
  });

  it("respects chosenZone for both attack and defense and converts high rate on opposite corners", () => {
    const kicker = makePlayer("pk2", "c1", "Batedor", "ATA", 86, {
      playStyles: ["dead_ball"],
      attributes: {
        kind: "outfield",
        pace: 82,
        shooting: 88,
        passing: 75,
        dribbling: 82,
        defending: 38,
        physical: 76,
      },
    });
    const gk = makePlayer("pgk2", "c2", "Paredão", "GOL", 76);

    let goalsOpposite = 0;
    for (let s = 1; s <= 40; s++) {
      const atk = resolvePenaltyKick({
        kicker,
        goalkeeper: gk,
        clubName: "A",
        opponentName: "B",
        minute: 30,
        seed: s * 313,
        side: "for",
        chosenZone: "bottom_left",
      });
      expect(atk.kickerZone).toBe("bottom_left");
      if (atk.keeperZone === "bottom_left") {
        expect(atk.scored).toBe(false);
        expect(atk.outcome).toBe("saved");
      }

      const def = resolvePenaltyKick({
        kicker,
        goalkeeper: gk,
        clubName: "B",
        opponentName: "A",
        minute: 55,
        seed: s * 719,
        side: "against",
        chosenZone: "top_right",
      });
      expect(def.keeperZone).toBe("top_right");
      if (def.kickerZone === "top_right") {
        expect(def.scored).toBe(false);
        expect(def.outcome).toBe("saved");
      }

      const opp = resolvePenaltyKick({
        kicker,
        goalkeeper: gk,
        clubName: "A",
        opponentName: "B",
        minute: 20,
        seed: s * 997,
        side: "for",
        explicitKickerZone: "bottom_left",
        explicitKeeperZone: "top_right",
      });
      if (opp.scored) goalsOpposite += 1;
    }

    expect(goalsOpposite).toBeGreaterThanOrEqual(32);
  });

  it("reconciles score, standings, opponent goals, and user GK clean sheet when an AGAINST penalty flips outcome", () => {
    const home = makeClub("c1", "Juventus-SP", ["gk-user"]);
    const away = makeClub("c2", "Rival FC", ["p-opp"]);
    const userGk = makePlayer("gk-user", "c1", "Nosso Goleiro", "GOL", 78, {
      seasonStats: { ...createEmptySeasonStats(), goalsConceded: 1, cleanSheets: 0 },
    });
    const oppKicker = makePlayer("p-opp", "c2", "Camisa 9", "ATA", 80, {
      seasonStats: { ...createEmptySeasonStats(), goals: 1 },
    });

    const buildSave = (awayGoals: number, oppGoalsStat: number, userGkConceded: number, userGkClean: number): GameSave => ({
      id: "s-against",
      name: "Against Pen Test",
      gameMode: "classic",
      currentDate: "2026-02-01",
      userClubId: home.id,
      boardConfidence: 70,
      activeCountryCodes: ["BRA"],
      rngState: 55,
      snapshotVersion: 1,
      world: {
        regions: [],
        leagues: [],
        seasons: [
          {
            id: "sea-a",
            leagueId: "l1",
            seasonNumber: 1,
            label: "2026",
            startDate: "2026-01-01",
            endDate: "2026-12-31",
            status: "active",
            championClubId: null,
            standings: [
              {
                clubId: home.id,
                played: 1,
                won: 1 > awayGoals ? 1 : 0,
                drawn: 1 === awayGoals ? 1 : 0,
                lost: 0,
                goalsFor: 1,
                goalsAgainst: awayGoals,
                points: 1 > awayGoals ? 3 : 1,
                pointDeduction: 0,
              },
              {
                clubId: away.id,
                played: 1,
                won: 0,
                drawn: 1 === awayGoals ? 1 : 0,
                lost: 1 > awayGoals ? 1 : 0,
                goalsFor: awayGoals,
                goalsAgainst: 1,
                points: 1 === awayGoals ? 1 : 0,
                pointDeduction: 0,
              },
            ],
          },
        ],
        clubs: [home, away],
        players: [
          {
            ...userGk,
            seasonStats: { ...createEmptySeasonStats(), goalsConceded: userGkConceded, cleanSheets: userGkClean },
          },
          {
            ...oppKicker,
            seasonStats: { ...createEmptySeasonStats(), goals: oppGoalsStat },
          },
        ],
        playerHistory: [],
        contracts: [],
        sponsorships: [],
        loans: [],
        stadiumEvents: [],
        fixtures: [
          {
            id: "fx-a",
            leagueId: "l1",
            seasonId: "sea-a",
            round: 1,
            stage: "regular",
            matchDate: "2026-02-01",
            homeClubId: home.id,
            awayClubId: away.id,
            homeGoals: 1,
            awayGoals,
            weather: null,
            status: "played",
          },
        ],
        matchLogs: [
          {
            id: "log-a",
            fixtureId: "fx-a",
            homeXg: 1.2,
            awayXg: 1.1,
            homePossession: 52,
            homeShots: 10,
            awayShots: 8,
            events: [
              {
                minute: 60,
                type: "penalty_awarded",
                clubId: away.id,
                playerId: oppKicker.id,
                secondaryPlayerId: null,
                description: "Pênalti contra!",
              },
              awayGoals > 0
                ? {
                    minute: 61,
                    type: "goal",
                    clubId: away.id,
                    playerId: oppKicker.id,
                    secondaryPlayerId: null,
                    description: "GOL DE PÊNALTI do Rival!",
                  }
                : {
                    minute: 61,
                    type: "penalty_saved",
                    clubId: home.id,
                    playerId: oppKicker.id,
                    secondaryPlayerId: null,
                    description: "DEFENDEU!",
                  },
            ],
            playerRatings: { "gk-user": 7.5 },
            attendance: 8000,
            gateRevenue: 240_000,
          },
        ],
        awards: [],
        news: [],
      },
    });

    const makeSession = (save: GameSave, finalAway: number) => ({
      fixture: save.world.fixtures[0]!,
      homeClub: home,
      awayClub: away,
      targetDate: "2026-02-01",
      finalHomeGoals: 1,
      finalAwayGoals: finalAway,
      penaltyHomeGoals: null,
      penaltyAwayGoals: null,
      homePossession: 52,
      homeShots: 10,
      awayShots: 8,
      homeXg: 1.2,
      awayXg: 1.1,
      stage: "regular",
      weather: {
        type: "clear" as const,
        temperatureC: 24,
        windKmh: 8,
        visibility: 100,
        timeOfDay: "day" as const,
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
      events: save.world.matchLogs[0]!.events,
      competitionName: "Paulistão A2",
      isUserHome: true,
      simulatedRoundSave: save,
      roundSummary: [],
    });

    // Opponent goal flipped into user GK save (1-1 -> 1-0)
    const goalSave = buildSave(1, 1, 1, 0);
    const saved = commitLiveMatch(
      makeSession(goalSave, 1),
      undefined,
      undefined,
      new Map(),
      undefined,
      [
        {
          penaltyMinute: 60,
          side: "against",
          kickerId: oppKicker.id,
          kickerName: oppKicker.name,
          scored: false,
          outcome: "saved",
          originallyScored: true,
          originalOutcomeMinute: 61,
          originalScorerId: oppKicker.id,
          description: "DEFENDEU! Nosso Goleiro voa no canto!",
        },
      ],
    );
    expect(saved.save.world.fixtures[0]?.homeGoals).toBe(1);
    expect(saved.save.world.fixtures[0]?.awayGoals).toBe(0);
    expect(saved.save.world.seasons[0]!.standings.find((r) => r.clubId === home.id)?.points).toBe(3);
    expect(saved.save.world.players.find((p) => p.id === oppKicker.id)?.seasonStats.goals).toBe(0);
    expect(saved.save.world.players.find((p) => p.id === userGk.id)?.seasonStats.goalsConceded).toBe(0);
    expect(saved.save.world.players.find((p) => p.id === userGk.id)?.seasonStats.cleanSheets).toBe(1);

    // Pre-simulated save flipped into opponent goal (1-0 -> 1-1)
    const missSave = buildSave(0, 0, 0, 1);
    const conceded = commitLiveMatch(
      makeSession(missSave, 0),
      undefined,
      undefined,
      new Map(),
      undefined,
      [
        {
          penaltyMinute: 60,
          side: "against",
          kickerId: oppKicker.id,
          kickerName: oppKicker.name,
          scored: true,
          outcome: "goal",
          originallyScored: false,
          originalOutcomeMinute: 61,
          originalScorerId: oppKicker.id,
          description: "GOL DE PÊNALTI do Rival!",
        },
      ],
    );
    expect(conceded.save.world.fixtures[0]?.awayGoals).toBe(1);
    expect(conceded.save.world.seasons[0]!.standings.find((r) => r.clubId === home.id)?.points).toBe(1);
    expect(conceded.save.world.players.find((p) => p.id === oppKicker.id)?.seasonStats.goals).toBe(1);
    expect(conceded.save.world.players.find((p) => p.id === userGk.id)?.seasonStats.goalsConceded).toBe(1);
    expect(conceded.save.world.players.find((p) => p.id === userGk.id)?.seasonStats.cleanSheets).toBe(0);
  });
});

