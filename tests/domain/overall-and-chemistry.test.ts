import { describe, expect, it } from "vitest";
import type { Club } from "@/domain/entities/club";
import { createEmptySeasonStats, type Player } from "@/domain/entities/player";
import {
  calculateTeamChemistry,
  evaluatePositionFit,
  selectBestStarters,
} from "@/domain/services/chemistry-calculator";
import {
  calculateMarketValue,
  calculateOverall,
} from "@/domain/services/overall-calculator";
import type { Position } from "@/domain/types/enums";

function makeOutfieldPlayer(
  id: string,
  position: Position,
  stats: { pace: number; shooting: number; passing: number; dribbling: number; defending: number; physical: number },
  overrides: Partial<Player> = {},
): Player {
  const attributes = { kind: "outfield" as const, ...stats };
  return {
    id,
    clubId: "11111111-1111-4111-8111-111111111111",
    name: `Player ${id}`,
    age: 24,
    nationalityCode: "BRA",
    primaryPosition: position,
    secondaryPositions: [],
    preferredFoot: "right",
    attributes,
    overall: calculateOverall(position, attributes),
    potential: 88,
    playStyles: [],
    marketValue: 5_000_000,
    wage: 50_000,
    contractEndDate: "2028-12-31",
    releaseClauseDomestic: null,
    releaseClauseInternational: null,
    morale: 80,
    stamina: 100,
    injuredUntil: null,
    suspendedMatches: 0,
    isYouth: false,
    isStarter: true,
    seasonsAtClub: 3,
    seasonStats: createEmptySeasonStats(),
    loanFromClubId: null,
    ...overrides,
  };
}

describe("Overall & Chemistry", () => {
  it("weights striker overall heavily toward shooting and finishing", () => {
    const strikerAttrs = {
      kind: "outfield" as const,
      pace: 84,
      shooting: 92,
      passing: 72,
      dribbling: 82,
      defending: 34,
      physical: 80,
    };
    const ataOvr = calculateOverall("ATA", strikerAttrs);
    const zagOvr = calculateOverall("ZAG", strikerAttrs);
    expect(ataOvr).toBeGreaterThan(80);
    expect(ataOvr).toBeGreaterThan(zagOvr + 20);
  });

  it("calculates goalkeeper overall using goalkeeper attributes", () => {
    const gkOvr = calculateOverall("GOL", {
      kind: "goalkeeper",
      diving: 88,
      handling: 85,
      kicking: 76,
      reflexes: 90,
      speed: 55,
      positioning: 86,
    });
    expect(gkOvr).toBeGreaterThanOrEqual(84);
    expect(gkOvr).toBeLessThanOrEqual(90);
  });

  it("gives ideal synergy bonus to ALA in 3-5-2 and penalizes goalkeeper improvisation", () => {
    const ala = makeOutfieldPlayer("p1", "ALA", {
      pace: 86,
      shooting: 65,
      passing: 80,
      dribbling: 79,
      defending: 75,
      physical: 78,
    });
    expect(evaluatePositionFit(ala, "ALA", "3-5-2")).toEqual({
      fitModifier: 3,
      status: "ideal",
    });
    expect(evaluatePositionFit(ala, "GOL", "3-5-2").fitModifier).toBeLessThan(-15);
  });

  it("rewards shared nationality, tenure and leader playStyle in team chemistry", () => {
    const club: Club = {
      id: "11111111-1111-4111-8111-111111111111",
      regionId: "22222222-2222-4222-8222-222222222222",
      leagueId: "33333333-3333-4333-8333-333333333333",
      stateCode: null,
      slug: "teste",
      name: "Teste FC",
      primaryColor: "#000000",
      secondaryColor: "#ffffff",
      stadiumName: "Arena",
      stadiumCapacity: 25000,
      stadiumNamingRights: null,
      pitchCondition: 100,
      coachName: "Coach",
      reputation: 75,
      youthLevel: 70,
      cohesion: 60,
      finances: {
        balance: 5_000_000,
        totalDebt: 0,
        monthlyWageBill: 500_000,
        missedPayments: 0,
        transferbanUntil: null,
        ffpPointsDeducted: 0,
      },
      tactics: {
        formation: "3-5-2",
        mentality: "balanced",
        starterIds: [],
        captainId: null,
      },
    };
    const cohesiveSquad = [
      makeOutfieldPlayer("0", "GOL", { pace: 55, shooting: 30, passing: 65, dribbling: 50, defending: 70, physical: 75 }),
      makeOutfieldPlayer("1", "ZAG", { pace: 70, shooting: 40, passing: 70, dribbling: 60, defending: 85, physical: 84 }, { playStyles: ["leader"] }),
      makeOutfieldPlayer("2", "ZAG", { pace: 72, shooting: 42, passing: 68, dribbling: 58, defending: 83, physical: 82 }),
    ];
    const fracturedSquad = [
      makeOutfieldPlayer("0", "GOL", { pace: 55, shooting: 30, passing: 65, dribbling: 50, defending: 70, physical: 75 }, { nationalityCode: "ESP", seasonsAtClub: 0 }),
      makeOutfieldPlayer("1", "ZAG", { pace: 70, shooting: 40, passing: 70, dribbling: 60, defending: 85, physical: 84 }, { nationalityCode: "ARG", seasonsAtClub: 0 }),
      makeOutfieldPlayer("2", "ZAG", { pace: 72, shooting: 42, passing: 68, dribbling: 58, defending: 83, physical: 82 }, { nationalityCode: "POR", seasonsAtClub: 0 }),
    ];
    const youngValue = calculateMarketValue(80, 20, 90, 80);
    const oldValue = calculateMarketValue(80, 34, 80, 80);
    expect(youngValue).toBeGreaterThan(oldValue * 3);
    expect(calculateTeamChemistry(club, cohesiveSquad)).toBeGreaterThan(75);
    expect(calculateTeamChemistry(club, cohesiveSquad)).toBeGreaterThan(
      calculateTeamChemistry(club, fracturedSquad) + 20,
    );
    expect(selectBestStarters(cohesiveSquad, "3-5-2", "2026-03-01").length).toBe(3);
  });
});

