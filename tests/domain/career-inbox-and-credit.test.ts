import { describe, expect, it } from "vitest";
import {
  markAllInboxEmailsRead,
  markInboxEmailRead,
  respondToInboxOffer,
} from "@/application/use-cases/manage-inbox.use-case";
import { repayBankLoan, takeBankLoan } from "@/application/use-cases/take-bank-loan.use-case";
import type { Club } from "@/domain/entities/club";
import type { Fixture } from "@/domain/entities/fixture";
import type { GameSave } from "@/domain/entities/save";
import { evaluateBankCreditProfile } from "@/domain/services/bank-credit-service";
import { evaluateClubMomentum } from "@/domain/services/club-progression-service";
import {
  createInitialInboxEmails,
  generatePeriodicInboxOffers,
} from "@/domain/services/inbox-service";
import { generateSponsorOffersBySlot } from "@/domain/services/realistic-offers-service";

function makeSmallClub(overrides: Partial<Club> = {}): Club {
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
    stadiumName: "Rua Javari",
    stadiumCapacity: 4_000,
    stadiumNamingRights: null,
    pitchCondition: 90,
    coachName: "Técnico",
    reputation: 24,
    youthLevel: 45,
    cohesion: 60,
    finances: {
      balance: 2_000_000,
      totalDebt: 0,
      monthlyWageBill: 80_000,
      missedPayments: 0,
      transferbanUntil: null,
      ffpPointsDeducted: 0,
    },
    tactics: { formation: "4-4-2", mentality: "balanced", starterIds: [], captainId: null },
    ...overrides,
  };
}

function makePlayedWin(id: string, date: string, clubId: string): Fixture {
  return {
    id,
    leagueId: "30000000-0000-4000-8000-000000000002",
    seasonId: "40000000-0000-4000-8000-000000000001",
    round: 1,
    stage: "regular",
    matchDate: date,
    homeClubId: clubId,
    awayClubId: "10000000-0000-4000-8000-000000000099",
    homeGoals: 3,
    awayGoals: 0,
    weather: null,
    status: "played",
  };
}

function makeSave(club: Club, fixtures: readonly Fixture[] = []): GameSave {
  const base: GameSave = {
    id: "50000000-0000-4000-8000-000000000001",
    name: "Carreira Humilde",
    gameMode: "realistic",
    currentDate: "2026-01-10",
    userClubId: club.id,
    boardConfidence: 72,
    activeCountryCodes: ["BRA"],
    rngState: 202601,
    snapshotVersion: 1,
    world: {
      regions: [
        {
          id: club.regionId,
          countryCode: "BRA",
          name: "Brasil",
          confederation: "CONMEBOL",
          calendarType: "annual",
          climateZone: "tropical",
          hemisphere: "south",
        },
      ],
      leagues: [
        {
          id: "30000000-0000-4000-8000-000000000002",
          regionId: club.regionId,
          name: "Paulistão A2",
          competitionType: "state_cup",
          division: 2,
          tier: 2,
          clubCount: 16,
          promotedCount: 2,
          relegatedCount: 2,
          doubleRoundRobin: false,
          stateCode: "SP",
          seasonStartMonth: 1,
          seasonEndMonth: 4,
        },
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
  return {
    ...base,
    world: {
      ...base.world,
      inbox: createInitialInboxEmails(base),
    },
  };
}

describe("Dynamic Inbox & Bank Credit Progression", () => {
  it("starts small lower-division clubs with zero sponsor/event emails, realistic low values, and Bank Credit Level 1", () => {
    const club = makeSmallClub();
    const save = makeSave(club);
    const inbox = save.world.inbox ?? [];

    expect(inbox.length).toBe(1);
    expect(inbox[0]?.category).toBe("welcome");
    expect(inbox.filter((m) => m.category === "sponsor_offer")).toHaveLength(0);
    expect(inbox.filter((m) => m.category === "stadium_event_offer")).toHaveLength(0);

    const credit = evaluateBankCreditProfile(save, club.id);
    expect(credit.tier.level).toBe(1);
    expect(credit.tier.label).toBe("Sem Histórico");
    expect(credit.maxActiveLoans).toBe(1);
    expect(credit.unlockedOffers).toHaveLength(1);
    expect(credit.lockedOffers.length).toBeGreaterThanOrEqual(4);
    expect(credit.unlockedOffers[0]!.principal).toBeLessThan(350_000);

    const momentum = evaluateClubMomentum(save, club.id);
    const masterOffer = generateSponsorOffersBySlot(club, save.currentDate, momentum)[0]!.offers[0]!;
    expect(masterOffer.annualValue).toBeLessThan(120_000);
  });

  it("enforces dynamic maxActiveLoans and upgrades credit score & bank notifications on payoff", () => {
    let save = makeSave(makeSmallClub());
    const clubId = save.userClubId!;
    const creditBefore = evaluateBankCreditProfile(save, clubId);
    const firstOffer = creditBefore.unlockedOffers[0]!;

    const loanRes = takeBankLoan(save, clubId, firstOffer);
    expect(loanRes.ok).toBe(true);
    save = loanRes.save;

    // Level 1 allows only 1 active loan
    const secondAttempt = takeBankLoan(save, clubId, firstOffer);
    expect(secondAttempt.ok).toBe(false);

    // Repay loan early -> +65 score and bank email
    const loanId = save.world.loans[0]!.id;
    const repayRes = repayBankLoan(save, clubId, loanId);
    expect(repayRes.ok).toBe(true);
    save = repayRes.save;

    const creditAfter = evaluateBankCreditProfile(save, clubId);
    expect(creditAfter.score).toBe(creditBefore.score + 65);
    expect(creditAfter.loansRepaidCount).toBe(1);
    expect((save.world.inbox ?? []).some((m) => m.category === "bank_credit")).toBe(true);
  });

  it("delivers dynamic sponsor and event emails as club wins matches and handles accept/decline/read", () => {
    const club = makeSmallClub({ reputation: 40, stadiumCapacity: 15_000 });
    let save = makeSave(club, [
      makePlayedWin("f1", "2026-01-12", club.id),
      makePlayedWin("f2", "2026-01-18", club.id),
      makePlayedWin("f3", "2026-01-25", club.id),
    ]);

    // Step across months deterministically until both sponsor and event offers appear
    let foundSponsor = false;
    let foundEvent = false;
    for (let m = 2; m <= 9 && (!foundSponsor || !foundEvent); m++) {
      const date = `2026-${String(m).padStart(2, "0")}-02`;
      save = { ...save, rngState: (save.rngState + m * 7919) >>> 0, currentDate: date };
      const inbox = generatePeriodicInboxOffers(save, date, true);
      save = { ...save, world: { ...save.world, inbox } };
      foundSponsor = inbox.some((e) => e.category === "sponsor_offer" && e.actionStatus === "pending");
      foundEvent = inbox.some((e) => e.category === "stadium_event_offer" && e.actionStatus === "pending");
    }

    expect(foundSponsor).toBe(true);
    expect(foundEvent).toBe(true);

    const welcomeId = (save.world.inbox ?? [])[0]!.id;
    save = markInboxEmailRead(save, welcomeId);
    expect(save.world.inbox?.find((e) => e.id === welcomeId)?.read).toBe(true);

    save = markAllInboxEmailsRead(save);
    expect(save.world.inbox?.every((e) => e.read)).toBe(true);

    const sponsorMail = (save.world.inbox ?? []).find((e) => e.category === "sponsor_offer" && e.actionStatus === "pending")!;
    expect(sponsorMail.sponsorOffer?.goal?.title.length).toBeGreaterThan(0);
    expect(sponsorMail.sponsorOffer?.goal?.description.length).toBeGreaterThan(0);
    expect(sponsorMail.body).toContain(sponsorMail.sponsorOffer!.goal!.title);
    const acceptSponsor = respondToInboxOffer(save, sponsorMail.id, "accept");
    expect(acceptSponsor.ok).toBe(true);
    save = acceptSponsor.save;
    const signedContract = save.world.sponsorships.find((sp) => sp.active);
    expect(signedContract).toBeDefined();
    expect(signedContract?.goal?.title).toBe(sponsorMail.sponsorOffer?.goal?.title);
    expect(save.world.inbox?.find((e) => e.id === sponsorMail.id)?.actionStatus).toBe("accepted");

    const eventMail = (save.world.inbox ?? []).find((e) => e.category === "stadium_event_offer" && e.actionStatus === "pending")!;
    const acceptEvent = respondToInboxOffer(save, eventMail.id, "accept");
    expect(acceptEvent.ok).toBe(true);
    save = acceptEvent.save;
    expect(save.world.stadiumEvents.length).toBe(1);
    expect(save.world.inbox?.find((e) => e.id === eventMail.id)?.actionStatus).toBe("accepted");
  });
});

