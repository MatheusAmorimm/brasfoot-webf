import { describe, expect, it } from "vitest";
import { commitLiveMatch } from "@/application/use-cases/commit-live-match.use-case";
import type { LiveMatchSessionDto } from "@/application/dtos/game-view.dto";
import type { Club } from "@/domain/entities/club";
import type { League, Region, Season } from "@/domain/entities/competition";
import type { Fixture } from "@/domain/entities/fixture";
import { createEmptySeasonStats, type Player } from "@/domain/entities/player";
import type { GameSave } from "@/domain/entities/save";
import {
  computeMatchFanConfidenceDelta,
  generatePostMatchPressInterview,
} from "@/domain/services/press-interview-service";
import { createSeededRng } from "@/domain/services/seeded-rng";

function makeClub(id: string, name: string): Club {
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
    coachName: "Treinador",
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
    tactics: { formation: "4-4-2", mentality: "balanced", starterIds: [], captainId: null },
  };
}

function makePlayer(id: string, clubId: string, pos: Player["primaryPosition"]): Player {
  return {
    id,
    clubId,
    name: `Jogador ${id}`,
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
  };
}

describe("Press Interview Reconciliation", () => {
  it("treats penalty shootout wins/losses properly instead of generating a draw interview", () => {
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
      name: "Copa Brasil",
      competitionType: "national_cup",
      division: 1,
      clubCount: 2,
      promotedCount: 0,
      relegatedCount: 0,
      doubleRoundRobin: false,
      stateCode: null,
      seasonStartMonth: 2,
      seasonEndMonth: 11,
    };
    const season: Season = {
      id: "s1",
      leagueId: "l1",
      seasonNumber: 1,
      label: "2027",
      startDate: "2027-01-01",
      endDate: "2027-12-31",
      status: "active",
      championClubId: null,
      standings: [],
    };
    const home = makeClub("home", "Juventus-SP");
    const away = makeClub("away", "Linense");
    const fx: Fixture = {
      id: "fx-pen",
      leagueId: "l1",
      seasonId: "s1",
      round: 1,
      matchDate: "2027-02-10",
      stage: "quarterfinal",
      homeClubId: "home",
      awayClubId: "away",
      homeGoals: 1,
      awayGoals: 1,
      penaltyHomeGoals: 5,
      penaltyAwayGoals: 4,
      weather: null,
      status: "played",
    };
    const save: GameSave = {
      id: "save-pen",
      name: "Pen Test",
      gameMode: "classic",
      currentDate: "2027-02-10",
      userClubId: "home",
      boardConfidence: 70,
      fanConfidence: 65,
      activeCountryCodes: ["BRA"],
      rngState: 777,
      snapshotVersion: 1,
      world: {
        regions: [region],
        leagues: [league],
        seasons: [season],
        clubs: [home, away],
        players: [makePlayer("h1", "home", "ATA"), makePlayer("a1", "away", "GOL")],
        playerHistory: [],
        contracts: [],
        sponsorships: [],
        loans: [],
        stadiumEvents: [],
        fixtures: [fx],
        matchLogs: [],
        awards: [],
        news: [],
      },
    };

    expect(computeMatchFanConfidenceDelta("home", fx)).toBe(2);
    expect(computeMatchFanConfidenceDelta("away", fx)).toBe(-2);

    const interview = generatePostMatchPressInterview(save, fx, createSeededRng(42));
    expect(interview).not.toBeNull();
    expect(interview?.trigger).not.toBe("post_match_draw");
    expect(interview?.question.toLowerCase()).toContain("pênaltis");
  });

  it("reconciles draw interview to win interview when live penalty changes final score", () => {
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
      standings: [
        { clubId: "home", played: 1, won: 0, drawn: 1, lost: 0, goalsFor: 1, goalsAgainst: 1, points: 1, pointDeduction: 0 },
        { clubId: "away", played: 1, won: 0, drawn: 1, lost: 0, goalsFor: 1, goalsAgainst: 1, points: 1, pointDeduction: 0 },
      ],
    };
    const home = makeClub("home", "Juventus-SP");
    const away = makeClub("away", "Linense");
    const hAtk = makePlayer("h-atk", "home", "ATA");
    const hGk = makePlayer("h-gk", "home", "GOL");
    const aGk = makePlayer("a-gk", "away", "GOL");

    const playedFx: Fixture = {
      id: "fx-1",
      leagueId: "l1",
      seasonId: "s1",
      round: 1,
      matchDate: "2027-01-14",
      stage: "regular",
      homeClubId: "home",
      awayClubId: "away",
      homeGoals: 1,
      awayGoals: 1,
      weather: null,
      status: "played",
    };
    const futureFx: Fixture = {
      ...playedFx,
      id: "fx-2",
      round: 2,
      matchDate: "2027-01-21",
      homeGoals: null,
      awayGoals: null,
      status: "scheduled",
    };

    const simulatedSave: GameSave = {
      id: "save-live-pen",
      name: "Live Pen",
      gameMode: "classic",
      currentDate: "2027-01-14",
      userClubId: "home",
      boardConfidence: 70,
      fanConfidence: 65,
      activeCountryCodes: ["BRA"],
      rngState: 99,
      snapshotVersion: 1,
      world: {
        regions: [region],
        leagues: [league],
        seasons: [season],
        clubs: [home, away],
        players: [hAtk, hGk, aGk],
        playerHistory: [],
        contracts: [],
        sponsorships: [],
        loans: [],
        stadiumEvents: [],
        fixtures: [playedFx, futureFx],
        matchLogs: [
          {
            id: "log-1",
            fixtureId: "fx-1",
            homeXg: 1.4,
            awayXg: 0.9,
            homePossession: 55,
            homeShots: 12,
            awayShots: 8,
            events: [
              {
                minute: 60,
                type: "penalty_saved",
                clubId: "away",
                playerId: hAtk.id,
                secondaryPlayerId: null,
                description: "Defendeu!",
              },
            ],
            playerRatings: { [hAtk.id]: 7, [hGk.id]: 7, [aGk.id]: 7 },
            attendance: 3000,
            gateRevenue: 90_000,
          },
        ],
        awards: [],
        news: [],
        pressInterviews: [
          {
            id: "old-draw-int",
            createdDate: "2027-01-14",
            trigger: "post_match_draw",
            outlet: "Jornal da Bola",
            journalist: "Rafael Mendes",
            contextLabel: "Pós-jogo · Empate (1x1)",
            question: "O empate em 1x1 contra o Linense deixou gosto amargo?",
            options: [],
            status: "pending",
          },
        ],
      },
    };

    const liveMatch: LiveMatchSessionDto = {
      fixture: { ...playedFx, status: "scheduled", homeGoals: null, awayGoals: null },
      homeClub: home,
      awayClub: away,
      targetDate: "2027-01-14",
      finalHomeGoals: 1,
      finalAwayGoals: 1,
      penaltyHomeGoals: null,
      penaltyAwayGoals: null,
      homePossession: 55,
      homeShots: 12,
      awayShots: 8,
      homeXg: 1.4,
      awayXg: 0.9,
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
      competitionName: "Paulistão A1",
      isUserHome: true,
      simulatedRoundSave: simulatedSave,
      roundSummary: [],
    };

    const committed = commitLiveMatch(
      liveMatch,
      undefined,
      undefined,
      new Map(),
      undefined,
      [
        {
          penaltyMinute: 59,
          side: "for",
          kickerId: hAtk.id,
          kickerName: hAtk.name,
          scored: true,
          outcome: "goal",
          originallyScored: false,
          originalOutcomeMinute: 60,
          originalScorerId: hAtk.id,
          description: "GOL DE PÊNALTI!",
        },
      ],
    );

    const interviews = committed.save.world.pressInterviews ?? [];
    expect(interviews.length).toBe(1);
    expect(interviews[0]?.trigger).not.toBe("post_match_draw");
    expect(["post_match_win", "title_race", "youth_spotlight"]).toContain(
      interviews[0]?.trigger,
    );
    expect(interviews[0]?.question).toContain("2x1");
    expect(committed.save.fanConfidence).toBe(67); // 65 + (2 - 0)
  });
});
