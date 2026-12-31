import { describe, expect, it } from "vitest";
import type { Club } from "@/domain/entities/club";
import { createEmptySeasonStats, type Player } from "@/domain/entities/player";
import { simulateMatch } from "@/domain/services/match-simulator";
import { createSeededRng } from "@/domain/services/seeded-rng";

function makeClub(id: string, name: string): Club {
  return {
    id,
    regionId: "r1",
    leagueId: "l1",
    stateLeagueId: null,
    stateCode: "SP",
    slug: name.toLowerCase(),
    assetKey: name.toLowerCase(),
    name,
    primaryColor: "#10b981",
    secondaryColor: "#fff",
    stadiumName: `${name} Stadium`,
    stadiumCapacity: 30_000,
    stadiumNamingRights: null,
    pitchCondition: 92,
    coachName: "Coach",
    reputation: 75,
    youthLevel: 70,
    cohesion: 70,
    finances: {
      balance: 10_000_000,
      totalDebt: 0,
      monthlyWageBill: 100_000,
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
  };
}

function makeSquad(clubId: string, prefix: string): Player[] {
  return Array.from({ length: 11 }, (_, i) => ({
    id: `${prefix}-${i}`,
    clubId,
    name: `${prefix} Jogador ${i}`,
    age: 24,
    nationalityCode: "BRA",
    primaryPosition: i === 0 ? "GOL" : i < 5 ? "ZAG" : i < 8 ? "MC" : "ATA",
    secondaryPositions: [],
    preferredFoot: "right",
    attributes:
      i === 0
        ? { kind: "goalkeeper", diving: 76, handling: 75, kicking: 70, reflexes: 77, speed: 50, positioning: 76 }
        : { kind: "outfield", pace: 76, shooting: 75, passing: 74, dribbling: 74, defending: 65, physical: 73 },
    overall: 75,
    potential: 82,
    playStyles: [],
    marketValue: 3_000_000,
    wage: 50_000,
    contractEndDate: "2028-12-31",
    releaseClauseDomestic: 6_000_000,
    releaseClauseInternational: 9_000_000,
    morale: 75,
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

describe("VAR System", () => {
  it("generates VAR reviews, disallowed goals, VAR penalties, and foul reviews without corrupting official score", () => {
    const home = makeClub("c-home", "Home FC");
    const away = makeClub("c-away", "Away FC");
    const homeSquad = makeSquad(home.id, "H");
    const awaySquad = makeSquad(away.id, "A");

    let reviews = 0;
    let disallowed = 0;
    let penalties = 0;
    let foulCards = 0;

    for (let seed = 1; seed <= 80; seed++) {
      const out = simulateMatch({
        fixture: {
          id: `f-${seed}`,
          leagueId: "l1",
          seasonId: "s1",
          round: 1,
          stage: "regular",
          matchDate: "2026-04-12",
          homeClubId: home.id,
          awayClubId: away.id,
          homeGoals: null,
          awayGoals: null,
          weather: null,
          status: "scheduled",
        },
        homeClub: home,
        awayClub: away,
        homeSquad,
        awaySquad,
        climateZone: "tropical",
        hemisphere: "south",
        rng: createSeededRng(seed * 31),
      });

      // Official score must ALWAYS equal counted goals in playerDeltas
      const deltaGoals = out.playerDeltas.reduce((s, d) => s + d.goals, 0);
      expect((out.updatedFixture.homeGoals ?? 0) + (out.updatedFixture.awayGoals ?? 0)).toBe(deltaGoals);

      for (const ev of out.matchLog.events) {
        if (ev.type === "var_review") reviews += 1;
        if (ev.type === "var_goal_disallowed") disallowed += 1;
        if (ev.type === "var_penalty_awarded") penalties += 1;
        if (ev.type === "var_foul_card") foulCards += 1;
      }
    }

    expect(reviews).toBeGreaterThan(0);
    expect(disallowed).toBeGreaterThan(0);
    expect(penalties).toBeGreaterThan(0);
    expect(foulCards).toBeGreaterThan(0);
  });
});

