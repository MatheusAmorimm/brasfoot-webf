import { describe, expect, it } from "vitest";
import {
  negotiateTemporaryStadiumLease,
  startStadiumRenovation,
} from "@/application/use-cases/manage-stadium-renovation.use-case";
import type { Club } from "@/domain/entities/club";
import type { GameSave } from "@/domain/entities/save";
import {
  calculateHomeMatchStadiumFinances,
  generateTemporaryVenueOffers,
  processStadiumConstructionProgress,
  quoteStadiumProject,
} from "@/domain/services/stadium-renovation-service";
import { createSeededRng } from "@/domain/services/seeded-rng";

function makeClub(id: string, name: string, capacity: number, balance: number): Club {
  return {
    id,
    regionId: "r1",
    leagueId: "l1",
    stateCode: "SP",
    slug: name.toLowerCase(),
    name,
    primaryColor: "#6b1f2e",
    secondaryColor: "#ffffff",
    stadiumName: `Estádio ${name}`,
    stadiumCapacity: capacity,
    stadiumNamingRights: null,
    pitchCondition: 82,
    coachName: "Treinador",
    reputation: 65,
    youthLevel: 60,
    cohesion: 70,
    finances: {
      balance,
      totalDebt: 0,
      monthlyWageBill: 500_000,
      missedPayments: 0,
      transferbanUntil: null,
      ffpPointsDeducted: 0,
    },
    tactics: { formation: "4-3-3", mentality: "balanced", starterIds: [], captainId: null },
  };
}

function makeSave(clubs: Club[]): GameSave {
  return {
    id: "save-stad",
    name: "Stadium Test",
    gameMode: "realistic",
    currentDate: "2027-02-01",
    userClubId: clubs[0]!.id,
    boardConfidence: 75,
    activeCountryCodes: ["BRA"],
    rngState: 2027,
    snapshotVersion: 1,
    world: {
      regions: [],
      leagues: [],
      seasons: [],
      clubs,
      players: [],
      playerHistory: [],
      contracts: [],
      sponsorships: [],
      loans: [],
      stadiumEvents: [],
      fixtures: [],
      matchLogs: [],
      awards: [],
      news: [],
      inbox: [],
    },
  };
}

describe("Stadium Renovation, Contractors, Shops & Temporary Venues", () => {
  it("quotes different cost and duration across the 3 contractors", () => {
    const club = makeClub("c1", "Juventus", 10_000, 50_000_000);
    const econ = quoteStadiumProject(
      club,
      { contractorId: "econ-obras", addSeats: 5_000, addShops: 4, addVipBoxes: 2 },
      "2027-02-01",
    );
    const std = quoteStadiumProject(
      club,
      { contractorId: "padrao-engenharia", addSeats: 5_000, addShops: 4, addVipBoxes: 2 },
      "2027-02-01",
    );
    const prem = quoteStadiumProject(
      club,
      { contractorId: "premium-arenas", addSeats: 5_000, addShops: 4, addVipBoxes: 2 },
      "2027-02-01",
    );

    expect(econ.valid).toBe(true);
    expect(econ.totalCost).toBeLessThan(std.totalCost);
    expect(std.totalCost).toBeLessThan(prem.totalCost);
    expect(econ.durationDays).toBeGreaterThan(std.durationDays);
    expect(std.durationDays).toBeGreaterThan(prem.durationDays);
    expect(std.requiresRelocation).toBe(true);
  });

  it("handles full renovation lifecycle: start -> temporary lease -> match finances -> completion", () => {
    const userClub = makeClub("c1", "Juventus", 8_000, 60_000_000);
    const regionalClub = makeClub("c2", "Ponte", 19_000, 10_000_000);
    const bigClub = makeClub("c3", "Palmeiras", 43_000, 190_000_000);
    const save = makeSave([userClub, regionalClub, bigClub]);

    const offers = generateTemporaryVenueOffers(save, userClub);
    expect(offers.length).toBeGreaterThanOrEqual(2);

    const started = startStadiumRenovation(save, userClub.id, {
      contractorId: "padrao-engenharia",
      addSeats: 5_000,
      addShops: 5,
      addVipBoxes: 2,
      targetPitchType: "hybrid_fifa",
      targetMaterialTier: "precast_modern",
      temporaryVenueId: offers[1]!.venueId,
    });
    expect(started.ok).toBe(true);

    const activeClub = started.save.world.clubs.find((c) => c.id === userClub.id)!;
    expect(activeClub.stadiumProfile?.activeProject).not.toBeNull();
    expect(activeClub.stadiumProfile?.temporaryLease?.venueId).toBe(offers[1]!.venueId);

    // During relocation: deducts lease cost, zero own shop commissions
    const duringFin = calculateHomeMatchStadiumFinances(activeClub, 12_000, 600_000, 50);
    expect(duringFin.isUsingTemporaryVenue).toBe(true);
    expect(duringFin.leaseCost).toBeGreaterThan(0);
    expect(duringFin.netMatchRevenue).toBeLessThan(600_000);
    expect(duringFin.shopCommissionRevenue).toBe(0);

    // Re-negotiate to another temporary venue while under construction
    const switched = negotiateTemporaryStadiumLease(
      started.save,
      userClub.id,
      offers[0]!.venueId,
    );
    expect(switched.ok).toBe(true);
    expect(
      switched.save.world.clubs.find((c) => c.id === userClub.id)?.stadiumProfile?.temporaryLease?.venueId,
    ).toBe(offers[0]!.venueId);

    // Complete project on completion date
    const completionDate = activeClub.stadiumProfile!.activeProject!.completionDate;
    const completed = processStadiumConstructionProgress(
      completionDate,
      switched.save.world.clubs,
      userClub.id,
      createSeededRng(100),
    );
    const doneClub = completed.clubs.find((c) => c.id === userClub.id)!;
    expect(doneClub.stadiumCapacity).toBe(13_000);
    expect(doneClub.pitchCondition).toBe(100);
    expect(doneClub.stadiumProfile?.activeProject).toBeNull();
    expect(doneClub.stadiumProfile?.temporaryLease).toBeNull();
    expect(doneClub.stadiumProfile?.pitchType).toBe("hybrid_fifa");
    expect(doneClub.stadiumProfile?.materialTier).toBe("precast_modern");
    expect(completed.emails.length).toBe(1);
    expect(completed.news.length).toBe(1);

    // After completion: earns food shop commission + VIP box revenue!
    const afterFin = calculateHomeMatchStadiumFinances(doneClub, 10_000, 500_000, 50);
    expect(afterFin.isUsingTemporaryVenue).toBe(false);
    expect(afterFin.shopCommissionRevenue).toBeGreaterThan(0);
    expect(afterFin.vipRevenue).toBeGreaterThan(0);
    expect(afterFin.netMatchRevenue).toBeGreaterThan(500_000);
  });
});

