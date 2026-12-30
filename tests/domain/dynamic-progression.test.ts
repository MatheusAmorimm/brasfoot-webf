import { describe, expect, it } from "vitest";
import { expandStadium } from "@/application/use-cases/expand-stadium.use-case";
import type { Club } from "@/domain/entities/club";
import type { Fixture } from "@/domain/entities/fixture";
import type { GameSave } from "@/domain/entities/save";
import { evaluateClubMomentum, getStadiumTier } from "@/domain/services/club-progression-service";
import {
  generateSponsorOffersBySlot,
  getAvailableStadiumEvents,
} from "@/domain/services/realistic-offers-service";

function makeClub(overrides: Partial<Club> = {}): Club {
  return {
    id: "10000000-0000-4000-8000-000000000001",
    regionId: "20000000-0000-4000-8000-000000000001",
    leagueId: null,
    stateLeagueId: "30000000-0000-4000-8000-000000000002",
    stateCode: "SP",
    slug: "juventusspbra",
    assetKey: "juventussp_bra",
    name: "Juventus-SP",
    primaryColor: "#7f1d1d",
    secondaryColor: "#ffffff",
    stadiumName: "Estádio Conde Rodolfo Crespi",
    stadiumCapacity: 4_000,
    stadiumNamingRights: null,
    pitchCondition: 90,
    coachName: "Técnico",
    reputation: 22,
    youthLevel: 50,
    cohesion: 65,
    finances: {
      balance: 80_000_000,
      totalDebt: 0,
      monthlyWageBill: 150_000,
      missedPayments: 0,
      transferbanUntil: null,
      ffpPointsDeducted: 0,
    },
    tactics: { formation: "4-3-3", mentality: "balanced", starterIds: [], captainId: null },
    ...overrides,
  };
}

function makeFixture(id: string, date: string, homeGoals: number, awayGoals: number, clubId: string): Fixture {
  return {
    id,
    leagueId: "30000000-0000-4000-8000-000000000002",
    seasonId: "40000000-0000-4000-8000-000000000001",
    round: 1,
    stage: "regular",
    matchDate: date,
    homeClubId: clubId,
    awayClubId: "10000000-0000-4000-8000-000000000099",
    homeGoals,
    awayGoals,
    weather: null,
    status: "played",
  };
}

function makeSave(club: Club, fixtures: readonly Fixture[] = []): GameSave {
  return {
    id: "50000000-0000-4000-8000-000000000001",
    name: "Progressão Orgânica",
    gameMode: "realistic",
    currentDate: "2026-04-01",
    userClubId: club.id,
    boardConfidence: 70,
    activeCountryCodes: ["BRA"],
    rngState: 2026,
    snapshotVersion: 1,
    world: {
      regions: [{ id: club.regionId, countryCode: "BRA", name: "Brasil", confederation: "CONMEBOL", calendarType: "annual", climateZone: "tropical", hemisphere: "south" }],
      leagues: [
        { id: "30000000-0000-4000-8000-000000000001", regionId: club.regionId, name: "Brasileirão Série A", competitionType: "league", division: 1, clubCount: 20, promotedCount: 0, relegatedCount: 4, doubleRoundRobin: true, stateCode: null, seasonStartMonth: 1, seasonEndMonth: 12 },
        { id: "30000000-0000-4000-8000-000000000002", regionId: club.regionId, name: "Paulistão A2", competitionType: "state_cup", division: 2, tier: 2, clubCount: 16, promotedCount: 2, relegatedCount: 2, doubleRoundRobin: false, stateCode: "SP", seasonStartMonth: 1, seasonEndMonth: 4 },
      ],
      seasons: [],
      clubs: [club],
      players: [],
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

describe("Organic Club Progression (Sponsors & Stadium Events)", () => {
  it("starts small clubs at Stadium Level 1 and Sponsor Tier 1 with mega events locked", () => {
    const club = makeClub();
    const save = makeSave(club);
    const momentum = evaluateClubMomentum(save, club.id);

    expect(momentum.stadiumTier.level).toBe(1);
    expect(momentum.sponsorTier.level).toBe(1);
    expect(momentum.sponsorTier.label).toBe("Comércio Local");

    const events = getAvailableStadiumEvents(club, momentum);
    expect(events.unlocked.some((e) => e.id === "food-fair")).toBe(true);
    expect(events.locked.some((e) => e.id === "intl-concert")).toBe(true);
    expect(events.locked.some((e) => e.id === "global-festival")).toBe(true);
  });

  it("raises commercial appeal, sponsor tier, and offer values when club is winning in Série A", () => {
    const clubId = "10000000-0000-4000-8000-000000000001";
    const coldSave = makeSave(
      makeClub({ reputation: 65, leagueId: "30000000-0000-4000-8000-000000000001", stadiumCapacity: 30_000 }),
      [
        makeFixture("f1", "2026-03-01", 0, 2, clubId),
        makeFixture("f2", "2026-03-08", 0, 1, clubId),
        makeFixture("f3", "2026-03-15", 1, 3, clubId),
        makeFixture("f4", "2026-03-22", 0, 2, clubId),
      ],
    );
    const hotSave = makeSave(
      makeClub({ reputation: 80, leagueId: "30000000-0000-4000-8000-000000000001", stadiumCapacity: 45_000 }),
      [
        makeFixture("f1", "2026-03-01", 3, 0, clubId),
        makeFixture("f2", "2026-03-08", 2, 0, clubId),
        makeFixture("f3", "2026-03-15", 4, 1, clubId),
        makeFixture("f4", "2026-03-22", 2, 1, clubId),
      ],
    );

    const coldMom = evaluateClubMomentum(coldSave, clubId);
    const hotMom = evaluateClubMomentum(hotSave, clubId);
    expect(coldMom.status).toBe("cold");
    expect(hotMom.status).toBe("hot");
    expect(hotMom.commercialAppeal).toBeGreaterThan(coldMom.commercialAppeal);
    expect(hotMom.sponsorTier.level).toBeGreaterThan(coldMom.sponsorTier.level);

    const coldMaster = generateSponsorOffersBySlot(coldSave.world.clubs[0]!, "2026-04-01", coldMom)[0]!.offers[0]!;
    const hotMaster = generateSponsorOffersBySlot(hotSave.world.clubs[0]!, "2026-04-01", hotMom)[0]!.offers[0]!;
    expect(hotMaster.annualValue).toBeGreaterThan(coldMaster.annualValue * 2);
  });

  it("expands stadium across tiers unlocking larger events and higher Naming Rights", () => {
    let save = makeSave(makeClub({ reputation: 88, stadiumCapacity: 10_000, finances: { balance: 200_000_000, totalDebt: 0, monthlyWageBill: 200_000, missedPayments: 0, transferbanUntil: null, ffpPointsDeducted: 0 } }));
    expect(getStadiumTier(save.world.clubs[0]!.stadiumCapacity).level).toBe(1);

    const beforeNaming = generateSponsorOffersBySlot(
      save.world.clubs[0]!,
      "2026-04-01",
      evaluateClubMomentum(save, save.userClubId!),
    ).find((g) => g.slot === "naming_rights")!.offers[0]!.annualValue;

    // Expand repeatedly until Level 5 (>= 55,000 seats)
    for (let i = 0; i < 8; i++) {
      const club = save.world.clubs[0]!;
      if (club.stadiumCapacity >= 56_000) break;
      const res = expandStadium(save, club.id);
      expect(res.ok).toBe(true);
      save = res.save;
    }

    const upgradedClub = save.world.clubs[0]!;
    const momAfter = evaluateClubMomentum(save, upgradedClub.id);
    expect(momAfter.stadiumTier.level).toBe(5);
    expect(getAvailableStadiumEvents(upgradedClub, momAfter).unlocked.some((e) => e.id === "global-festival")).toBe(true);

    const afterNaming = generateSponsorOffersBySlot(upgradedClub, "2026-04-01", momAfter)
      .find((g) => g.slot === "naming_rights")!.offers[0]!.annualValue;
    expect(afterNaming).toBeGreaterThan(beforeNaming * 1.6);
  });
});

