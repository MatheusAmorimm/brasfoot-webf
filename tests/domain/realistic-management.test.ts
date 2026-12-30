import { describe, expect, it } from "vitest";
import { dispatchScoutMission, scoutSinglePlayer } from "@/application/use-cases/dispatch-scout.use-case";
import { negotiateTransfer } from "@/application/use-cases/negotiate-transfer.use-case";
import { signSponsorship } from "@/application/use-cases/sign-sponsorship.use-case";
import { simulateMatchday } from "@/application/use-cases/simulate-matchday.use-case";
import { repayBankLoan, takeBankLoan } from "@/application/use-cases/take-bank-loan.use-case";
import type { Club } from "@/domain/entities/club";
import { createEmptySeasonStats, type Player } from "@/domain/entities/player";
import type { GameSave } from "@/domain/entities/save";
import {
  calculatePmt,
  generateBankLoanOffers,
  generateSponsorOffers,
} from "@/domain/services/realistic-offers-service";
import { getScoutedRange, isPlayerKnown } from "@/domain/services/scouting-service";

function createTestSave(): GameSave {
  const clubA: Club = {
    id: "10000000-0000-4000-8000-000000000001",
    regionId: "20000000-0000-4000-8000-000000000001",
    leagueId: "30000000-0000-4000-8000-000000000001",
    stateCode: "SP",
    slug: "clube-a",
    name: "Clube A",
    primaryColor: "#16a34a",
    secondaryColor: "#ffffff",
    stadiumName: "Estádio A",
    stadiumCapacity: 45000,
    stadiumNamingRights: null,
    pitchCondition: 95,
    coachName: "Técnico A",
    reputation: 80,
    youthLevel: 75,
    cohesion: 70,
    finances: {
      balance: 25_000_000,
      totalDebt: 0,
      monthlyWageBill: 500_000,
      missedPayments: 0,
      transferbanUntil: null,
      ffpPointsDeducted: 0,
    },
    tactics: { formation: "4-3-3", mentality: "balanced", starterIds: [], captainId: null },
  };
  const clubB: Club = {
    ...clubA,
    id: "10000000-0000-4000-8000-000000000002",
    slug: "clube-b",
    name: "Clube B",
  };
  const target: Player = {
    id: "40000000-0000-4000-8000-000000000099",
    clubId: clubB.id,
    name: "Alvo Scout",
    age: 20,
    nationalityCode: "BRA",
    primaryPosition: "ATA",
    secondaryPositions: [],
    preferredFoot: "right",
    attributes: { kind: "outfield", pace: 84, shooting: 78, passing: 70, dribbling: 80, defending: 35, physical: 72 },
    overall: 76,
    potential: 89,
    playStyles: ["speedster"],
    marketValue: 8_000_000,
    wage: 60_000,
    contractEndDate: "2029-12-31",
    releaseClauseDomestic: 16_000_000,
    releaseClauseInternational: 24_000_000,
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

  return {
    id: "50000000-0000-4000-8000-000000000001",
    name: "Realista Fase 3",
    gameMode: "realistic",
    currentDate: "2026-03-01",
    userClubId: clubA.id,
    boardConfidence: 75,
    activeCountryCodes: ["BRA"],
    rngState: 2026,
    snapshotVersion: 1,
    world: {
      regions: [
        {
          id: clubA.regionId,
          countryCode: "BRA",
          name: "Brasil",
          confederation: "CONMEBOL",
          calendarType: "annual",
          climateZone: "tropical",
          hemisphere: "south",
        },
      ],
      leagues: [],
      seasons: [],
      clubs: [clubA, clubB],
      players: [target],
      playerHistory: [],
      contracts: [],
      sponsorships: [],
      loans: [],
      stadiumEvents: [],
      fixtures: [],
      matchLogs: [],
      awards: [],
      news: [],
      scoutMissions: [],
      scoutedPlayerIds: [],
    },
  };
}

describe("Realistic Management (Phase 3)", () => {
  it("calculates bank loan PMT, enforces max 3 active loans, and supports early repayment", () => {
    let save = createTestSave();
    const club = save.world.clubs[0];
    expect(club).toBeDefined();
    if (!club) return;

    const pmt = calculatePmt(1_000_000, 0.01, 12);
    expect(pmt).toBeGreaterThan(88_000);
    expect(pmt).toBeLessThan(90_000);

    const offers = generateBankLoanOffers(club);
    expect(offers.length).toBe(3);

    for (const offer of offers) {
      const res = takeBankLoan(save, club.id, offer);
      expect(res.ok).toBe(true);
      save = res.save;
    }

    const fourth = takeBankLoan(save, club.id, offers[0]!);
    expect(fourth.ok).toBe(false);

    const loanId = save.world.loans[0]?.id ?? "";
    const repay = repayBankLoan(save, club.id, loanId);
    expect(repay.ok).toBe(true);
    expect(repay.save.world.loans.filter((l) => l.active).length).toBe(2);
  });

  it("signs sponsorships, updates stadium naming rights, and replaces prior slot contracts", () => {
    let save = createTestSave();
    const club = save.world.clubs[0]!;
    const offers = generateSponsorOffers(club, save.currentDate);
    const naming = offers.find((o) => o.slot === "naming_rights")!;
    const master = offers.find((o) => o.slot === "master")!;

    const s1 = signSponsorship(save, club.id, naming);
    expect(s1.ok).toBe(true);
    save = s1.save;
    expect(save.world.clubs[0]?.stadiumNamingRights).toBe(naming.sponsorName);
    expect(save.world.clubs[0]?.finances.balance).toBeGreaterThan(club.finances.balance);

    const s2 = signSponsorship(save, club.id, master);
    save = s2.save;
    const s3 = signSponsorship(save, club.id, { ...master, sponsorName: "Novo Master" });
    save = s3.save;
    const activeMasters = save.world.sponsorships.filter((sp) => sp.slot === "master" && sp.active);
    expect(activeMasters.length).toBe(1);
    expect(activeMasters[0]?.sponsorName).toBe("Novo Master");
  });

  it("masks unscouted player attributes in a deterministic range and completes scout missions on schedule", () => {
    let save = createTestSave();
    const target = save.world.players[0]!;
    const unknownRange1 = getScoutedRange(target.overall, target.id, false);
    const unknownRange2 = getScoutedRange(target.overall, target.id, false);
    expect(unknownRange1).toEqual(unknownRange2);
    expect(unknownRange1.exact).toBeNull();
    expect(unknownRange1.min).toBeLessThanOrEqual(target.overall);
    expect(unknownRange1.max).toBeGreaterThanOrEqual(target.overall);
    expect(isPlayerKnown(target, save.userClubId, new Set())).toBe(false);

    const dispatched = dispatchScoutMission(save, {
      clubId: save.userClubId!,
      countryCode: "BRA",
      targetPosition: "ATA",
      durationDays: 14,
    });
    expect(dispatched.ok).toBe(true);
    save = dispatched.save;

    const after = simulateMatchday(save, "2026-03-16").save;
    expect(after.world.scoutMissions?.[0]?.status).toBe("completed");
    expect(after.world.scoutedPlayerIds).toContain(target.id);

    const quick = scoutSinglePlayer(createTestSave(), save.userClubId!, target.id);
    expect(quick.ok).toBe(true);
    expect(quick.save.world.scoutedPlayerIds).toContain(target.id);
  });

  it("supports advanced transfers with installments, sell-on %, and custom release clauses", () => {
    const save = createTestSave();
    const target = save.world.players[0]!;
    const res = negotiateTransfer(save, {
      playerId: target.id,
      toClubId: save.userClubId!,
      contractType: "permanent",
      fee: 10_000_000,
      installments: 6,
      sellOnPercentage: 15,
      releaseClauseDomestic: 25_000_000,
      releaseClauseInternational: 40_000_000,
    });
    expect(res.ok).toBe(true);
    expect(res.contract?.remainingInstallments).toBe(5);
    expect(res.contract?.sellOnPercentage).toBe(15);
    const updatedPlayer = res.save.world.players.find((p) => p.id === target.id);
    expect(updatedPlayer?.releaseClauseDomestic).toBe(25_000_000);
    expect(updatedPlayer?.releaseClauseInternational).toBe(40_000_000);
  });
});

