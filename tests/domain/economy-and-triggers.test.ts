import { describe, expect, it } from "vitest";
import { negotiateTransfer } from "@/application/use-cases/negotiate-transfer.use-case";
import { scheduleStadiumEvent } from "@/application/use-cases/schedule-stadium-event.use-case";
import type { Club } from "@/domain/entities/club";
import { createEmptySeasonStats, type Player } from "@/domain/entities/player";
import type { GameSave } from "@/domain/entities/save";
import {
  evaluateMandatoryBuyTriggers,
  processDueStadiumEvents,
  processMonthlyEconomy,
} from "@/domain/services/economy-service";
import { createSeededRng } from "@/domain/services/seeded-rng";

function buildBaseSave(): GameSave {
  const clubA: Club = {
    id: "10000000-0000-4000-8000-000000000001",
    regionId: "20000000-0000-4000-8000-000000000001",
    leagueId: "30000000-0000-4000-8000-000000000001",
    stateCode: null,
    slug: "clube-a",
    name: "Clube A",
    primaryColor: "#ff0000",
    secondaryColor: "#ffffff",
    stadiumName: "Estádio A",
    stadiumCapacity: 40000,
    stadiumNamingRights: null,
    pitchCondition: 95,
    coachName: "Técnico A",
    reputation: 80,
    youthLevel: 75,
    cohesion: 70,
    finances: {
      balance: 2_000_000,
      totalDebt: 5_000_000,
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
    finances: { ...clubA.finances, balance: 20_000_000, totalDebt: 0 },
  };
  const player: Player = {
    id: "40000000-0000-4000-8000-000000000001",
    clubId: clubA.id,
    name: "Craque Teste",
    age: 22,
    nationalityCode: "BRA",
    primaryPosition: "ATA",
    secondaryPositions: [],
    preferredFoot: "right",
    attributes: { kind: "outfield", pace: 85, shooting: 84, passing: 75, dribbling: 82, defending: 40, physical: 78 },
    overall: 81,
    potential: 89,
    playStyles: ["clinical_finisher"],
    marketValue: 10_000_000,
    wage: 120_000,
    contractEndDate: "2029-12-31",
    releaseClauseDomestic: null,
    releaseClauseInternational: null,
    morale: 85,
    stamina: 100,
    injuredUntil: null,
    suspendedMatches: 0,
    isYouth: false,
    isStarter: true,
    seasonsAtClub: 2,
    seasonStats: createEmptySeasonStats(),
    loanFromClubId: null,
  };

  return {
    id: "50000000-0000-4000-8000-000000000001",
    name: "Save Realista",
    gameMode: "realistic",
    currentDate: "2026-03-01",
    userClubId: clubB.id,
    boardConfidence: 75,
    activeCountryCodes: ["BRA"],
    rngState: 999,
    snapshotVersion: 1,
    world: {
      regions: [],
      leagues: [],
      seasons: [],
      clubs: [clubA, clubB],
      players: [player],
      playerHistory: [],
      contracts: [],
      sponsorships: [],
      loans: [
        {
          id: "60000000-0000-4000-8000-000000000001",
          clubId: clubA.id,
          bankName: "Banco Nacional",
          principal: 5_000_000,
          remainingBalance: 5_000_000,
          monthlyInterestRate: 0.02,
          monthlyPayment: 3_000_000, // deliberately exceeds clubA balance
          remainingMonths: 12,
          startDate: "2026-01-01",
          active: true,
        },
      ],
      stadiumEvents: [],
      fixtures: [],
      matchLogs: [],
      awards: [],
      news: [],
    },
  };
}

describe("Realistic Economy & Triggers", () => {
  it("applies transferban after missed loan payments and blocks transfers", () => {
    const save = buildBaseSave();
    const rng = createSeededRng(123);

    const m1 = processMonthlyEconomy("2026-04-01", save.world.clubs, save.world.loans, [], [], rng);
    const m2 = processMonthlyEconomy("2026-05-01", m1.clubs, m1.loans, [], [], rng);
    const clubAAfter = m2.clubs.find((c) => c.id === "10000000-0000-4000-8000-000000000001");

    expect(clubAAfter?.finances.missedPayments).toBe(2);
    expect(clubAAfter?.finances.transferbanUntil).not.toBeNull();
    expect(m2.news.some((n) => n.category === "transferban")).toBe(true);

    const blocked = negotiateTransfer(
      { ...save, currentDate: "2026-05-05", world: { ...save.world, clubs: m2.clubs } },
      {
        playerId: "40000000-0000-4000-8000-000000000001",
        toClubId: "10000000-0000-4000-8000-000000000001",
        contractType: "permanent",
        fee: 100_000,
      },
    );
    expect(blocked.ok).toBe(false);
    expect(blocked.error).toContain("transferban");
  });

  it("automatically executes mandatory buy obligation when appearances threshold is reached", () => {
    const save = buildBaseSave();
    const transfer = negotiateTransfer(save, {
      playerId: "40000000-0000-4000-8000-000000000001",
      toClubId: "10000000-0000-4000-8000-000000000002",
      contractType: "loan",
      fee: 1_000_000,
      mandatoryBuyTrigger: { minAppearances: 20, triggerFee: 8_000_000 },
    });
    expect(transfer.ok).toBe(true);

    const rng = createSeededRng(77);
    const eval1 = evaluateMandatoryBuyTriggers(
      "2026-06-01",
      transfer.save.world.contracts,
      transfer.save.world.clubs,
      transfer.save.world.players,
      new Map([["40000000-0000-4000-8000-000000000001", 19]]),
      new Map(),
      rng,
    );
    expect(eval1.contracts[0]?.status).toBe("active");

    const eval2 = evaluateMandatoryBuyTriggers(
      "2026-06-08",
      eval1.contracts,
      eval1.clubs,
      eval1.players,
      new Map([["40000000-0000-4000-8000-000000000001", 1]]),
      new Map(),
      rng,
    );
    expect(eval2.contracts[0]?.status).toBe("triggered");
    expect(eval2.contracts[0]?.contractType).toBe("permanent");
    expect(eval2.players[0]?.loanFromClubId).toBeNull();
    expect(eval2.triggeredNews.length).toBe(1);
  });

  it("schedules stadium event generating revenue while degrading pitch condition", () => {
    const save = buildBaseSave();
    const res = scheduleStadiumEvent(save, {
      clubId: "10000000-0000-4000-8000-000000000002",
      eventName: "Show Internacional",
      eventType: "concert",
      eventDate: "2026-04-15",
    });
    expect(res.ok).toBe(true);
    const processed = processDueStadiumEvents(
      "2026-04-16",
      res.save.world.clubs,
      res.save.world.stadiumEvents,
    );
    const clubB = processed.clubs.find((c) => c.id === "10000000-0000-4000-8000-000000000002");
    expect(clubB?.finances.balance).toBeGreaterThan(20_000_000);
    expect(clubB?.pitchCondition).toBeLessThan(95);
  });
});

