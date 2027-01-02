import { describe, expect, it } from "vitest";
import { executeGameCommand } from "@/application/use-cases/execute-game-command.use-case";
import { createEmptySeasonStats } from "@/domain/entities/player";
import type { Fixture } from "@/domain/entities/fixture";
import type { GameSave } from "@/domain/entities/save";
import {
  DEFAULT_FAN_CONFIDENCE,
  MAX_PENDING_INTERVIEWS,
  applyPressInterviewAnswer,
  calculateAverageSquadMorale,
  computeMatchFanConfidenceDelta,
  createInitialPresentationInterview,
  generatePostMatchPressInterview,
} from "@/domain/services/press-interview-service";
import { createSeededRng } from "@/domain/services/seeded-rng";

function makeTestSave(): GameSave {
  const clubId = "club-user";
  const oppId = "club-opp";
  return {
    id: "save-1",
    name: "Carreira Teste",
    managerName: "Matheus",
    gameMode: "realistic",
    currentDate: "2027-02-10",
    userClubId: clubId,
    boardConfidence: 60,
    fanConfidence: DEFAULT_FAN_CONFIDENCE,
    activeCountryCodes: ["BRA"],
    rngState: 12345,
    snapshotVersion: 1,
    world: {
      regions: [
        {
          id: "reg-bra",
          countryCode: "BRA",
          name: "Brasil",
          confederation: "CONMEBOL",
          calendarType: "annual",
          climateZone: "subtropical",
          hemisphere: "south",
        },
      ],
      leagues: [
        {
          id: "lg-1",
          regionId: "reg-bra",
          name: "Paulistão A1",
          division: 1,
          competitionType: "league",
          clubCount: 2,
          promotedCount: 0,
          relegatedCount: 2,
          doubleRoundRobin: false,
          stateCode: "SP",
          seasonStartMonth: 1,
          seasonEndMonth: 4,
        },
      ],
      seasons: [
        {
          id: "sea-1",
          leagueId: "lg-1",
          seasonNumber: 1,
          label: "2027",
          startDate: "2027-01-10",
          endDate: "2027-04-30",
          status: "active",
          championClubId: null,
          standings: [
            {
              clubId,
              played: 1,
              won: 1,
              drawn: 0,
              lost: 0,
              goalsFor: 2,
              goalsAgainst: 0,
              points: 3,
              pointDeduction: 0,
            },
            {
              clubId: oppId,
              played: 1,
              won: 0,
              drawn: 0,
              lost: 1,
              goalsFor: 0,
              goalsAgainst: 2,
              points: 0,
              pointDeduction: 0,
            },
          ],
        },
      ],
      clubs: [
        {
          id: clubId,
          regionId: "reg-bra",
          leagueId: "lg-1",
          stateCode: "SP",
          slug: "juventus-sp",
          name: "Juventus-SP",
          primaryColor: "#7f1d1d",
          secondaryColor: "#ffffff",
          stadiumName: "Rua Javari",
          stadiumCapacity: 4000,
          stadiumNamingRights: null,
          pitchCondition: 90,
          coachName: "Matheus",
          reputation: 60,
          youthLevel: 55,
          cohesion: 70,
          finances: {
            balance: 2_000_000,
            totalDebt: 0,
            monthlyWageBill: 200_000,
            missedPayments: 0,
            transferbanUntil: null,
            ffpPointsDeducted: 0,
          },
          tactics: {
            formation: "4-3-3",
            mentality: "balanced",
            starterIds: ["p-1", "p-2"],
            captainId: "p-1",
          },
        },
        {
          id: oppId,
          regionId: "reg-bra",
          leagueId: "lg-1",
          stateCode: "SP",
          slug: "adversario",
          name: "Adversário FC",
          primaryColor: "#1e3a8a",
          secondaryColor: "#ffffff",
          stadiumName: "Arena Teste",
          stadiumCapacity: 10000,
          stadiumNamingRights: null,
          pitchCondition: 90,
          coachName: "Rival",
          reputation: 62,
          youthLevel: 50,
          cohesion: 65,
          finances: {
            balance: 1_500_000,
            totalDebt: 0,
            monthlyWageBill: 150_000,
            missedPayments: 0,
            transferbanUntil: null,
            ffpPointsDeducted: 0,
          },
          tactics: {
            formation: "4-4-2",
            mentality: "balanced",
            starterIds: [],
            captainId: null,
          },
        },
      ],
      players: [
        {
          id: "p-1",
          clubId,
          name: "Lucas",
          age: 20,
          nationalityCode: "BRA",
          primaryPosition: "ATA",
          secondaryPositions: ["SA"],
          preferredFoot: "right",
          attributes: {
            kind: "outfield",
            pace: 75,
            shooting: 72,
            passing: 68,
            dribbling: 74,
            defending: 38,
            physical: 66,
          },
          overall: 68,
          potential: 80,
          playStyles: [],
          marketValue: 1_000_000,
          wage: 50_000,
          contractEndDate: "2028-12-31",
          releaseClauseDomestic: 2_000_000,
          releaseClauseInternational: 3_000_000,
          morale: 70,
          stamina: 95,
          injuredUntil: null,
          suspendedMatches: 0,
          isYouth: false,
          isStarter: true,
          seasonsAtClub: 1,
          seasonStats: createEmptySeasonStats(),
          loanFromClubId: null,
        },
        {
          id: "p-2",
          clubId,
          name: "Carlos",
          age: 26,
          nationalityCode: "BRA",
          primaryPosition: "MEI",
          secondaryPositions: ["MC"],
          preferredFoot: "left",
          attributes: {
            kind: "outfield",
            pace: 70,
            shooting: 67,
            passing: 76,
            dribbling: 74,
            defending: 54,
            physical: 69,
          },
          overall: 70,
          potential: 75,
          playStyles: [],
          marketValue: 1_200_000,
          wage: 60_000,
          contractEndDate: "2028-12-31",
          releaseClauseDomestic: 2_400_000,
          releaseClauseInternational: 3_600_000,
          morale: 70,
          stamina: 95,
          injuredUntil: null,
          suspendedMatches: 0,
          isYouth: false,
          isStarter: true,
          seasonsAtClub: 2,
          seasonStats: createEmptySeasonStats(),
          loanFromClubId: null,
        },
      ],
      playerHistory: [],
      contracts: [],
      sponsorships: [],
      loans: [],
      stadiumEvents: [],
      fixtures: [],
      matchLogs: [],
      awards: [],
      news: [],
      pressInterviews: [],
    },
  };
}

function makeFixture(homeGoals: number, awayGoals: number, date = "2027-02-10"): Fixture {
  return {
    id: `fix-${date}`,
    seasonId: "sea-1",
    leagueId: "lg-1",
    round: 1,
    stage: "league",
    matchDate: date,
    homeClubId: "club-user",
    awayClubId: "club-opp",
    homeGoals,
    awayGoals,
    status: "played",
    weather: null,
  };
}

describe("Coach press interviews (fan, board & squad morale impacts)", () => {
  it("creates an opening presentation interview with 3 trade-off options", () => {
    const save = makeTestSave();
    const interview = createInitialPresentationInterview(save, createSeededRng(7));
    expect(interview).not.toBeNull();
    expect(interview?.status).toBe("pending");
    expect(interview?.options).toHaveLength(3);
    expect(interview?.question).toContain("Juventus-SP");
  });

  it("generates contextual post-match interviews and respects pending/same-day caps", () => {
    const save = makeTestSave();
    const winInterview = generatePostMatchPressInterview(
      save,
      makeFixture(3, 0),
      createSeededRng(11),
    );
    expect(winInterview).not.toBeNull();
    expect(winInterview?.options).toHaveLength(3);

    // Same-day duplicate blocked
    const saveSameDay: GameSave = {
      ...save,
      world: { ...save.world, pressInterviews: winInterview ? [winInterview] : [] },
    };
    expect(
      generatePostMatchPressInterview(saveSameDay, makeFixture(2, 1), createSeededRng(12)),
    ).toBeNull();

    // Pending cap enforced (MAX_PENDING_INTERVIEWS = 2)
    const lossInterview = generatePostMatchPressInterview(
      { ...saveSameDay, currentDate: "2027-02-14" },
      makeFixture(0, 2, "2027-02-14"),
      createSeededRng(13),
    );
    expect(lossInterview).not.toBeNull();
    const fullPending: GameSave = {
      ...save,
      currentDate: "2027-02-20",
      world: {
        ...save.world,
        pressInterviews: [winInterview!, lossInterview!],
      },
    };
    expect(fullPending.world.pressInterviews).toHaveLength(MAX_PENDING_INTERVIEWS);
    expect(
      generatePostMatchPressInterview(fullPending, makeFixture(1, 1, "2027-02-20"), createSeededRng(14)),
    ).toBeNull();

    expect(computeMatchFanConfidenceDelta("club-user", makeFixture(3, 0))).toBe(4);
    expect(computeMatchFanConfidenceDelta("club-user", makeFixture(1, 1))).toBe(0);
    expect(computeMatchFanConfidenceDelta("club-user", makeFixture(0, 3))).toBe(-5);
  });

  it("applies interview answer impacts immutably, publishes press news, and prevents double answers", () => {
    const base = makeTestSave();
    const interview = createInitialPresentationInterview(base, createSeededRng(21))!;
    const save: GameSave = {
      ...base,
      world: { ...base.world, pressInterviews: [interview] },
    };
    const chosen = interview.options[0]!;

    const res = applyPressInterviewAnswer(save, interview.id, chosen.id);
    expect(res.ok).toBe(true);
    if (!res.ok) return;

    expect(res.save.fanConfidence).toBe(
      DEFAULT_FAN_CONFIDENCE + chosen.impact.fanConfidenceDelta,
    );
    expect(res.save.boardConfidence).toBe(
      base.boardConfidence + chosen.impact.boardConfidenceDelta,
    );
    expect(calculateAverageSquadMorale(res.save)).toBe(70 + chosen.impact.squadMoraleDelta);
    expect(res.save.world.pressInterviews?.[0]?.status).toBe("answered");
    expect(res.save.world.news.some((n) => n.category === "press_interview")).toBe(true);

    // Original save remains untouched
    expect(save.fanConfidence).toBe(DEFAULT_FAN_CONFIDENCE);
    expect(save.world.pressInterviews?.[0]?.status).toBe("pending");

    // Re-answering or invalid option is rejected
    expect(applyPressInterviewAnswer(res.save, interview.id, chosen.id).ok).toBe(false);
    expect(applyPressInterviewAnswer(save, interview.id, "invalid-opt").ok).toBe(false);
  });

  it("routes answer_press_interview through executeGameCommand and updates derived GameView", () => {
    const base = makeTestSave();
    const interview = createInitialPresentationInterview(base, createSeededRng(31))!;
    const save: GameSave = {
      ...base,
      world: { ...base.world, pressInterviews: [interview] },
    };
    const chosen = interview.options[1]!;

    const cmdRes = executeGameCommand(save, {
      type: "answer_press_interview",
      interviewId: interview.id,
      optionId: chosen.id,
    });
    expect(cmdRes.ok).toBe(true);
    expect(cmdRes.view.pendingInterviewCount).toBe(0);
    expect(cmdRes.view.fanConfidence).toBe(
      DEFAULT_FAN_CONFIDENCE + chosen.impact.fanConfidenceDelta,
    );
    expect(cmdRes.view.avgSquadMorale).toBe(70 + chosen.impact.squadMoraleDelta);
  });
});
