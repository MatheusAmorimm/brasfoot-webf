import { describe, expect, it } from "vitest";
import { runQaScenario } from "@/application/use-cases/run-qa-scenario.use-case";

describe("QA Lab Backend Scenarios", () => {
  it("executes all 10 QA scenario types cleanly", () => {
    const shootout = runQaScenario({
      scenario: "penalty_shootout",
      homeKeeperSaver: true,
      awayKeeperSaver: false,
      seed: 101,
    });
    expect(shootout.ok).toBe(true);
    expect(shootout.data.homePenalties).not.toBe(shootout.data.awayPenalties);

    const penSame = runQaScenario({
      scenario: "penalty_forced",
      side: "for",
      kickerZone: "bottom_left",
      keeperZone: "bottom_left",
      shooterOvr: 90,
      keeperOvr: 60,
      keeperSaver: false,
      seed: 202,
    });
    expect(penSame.data.scored).toBe(false);
    expect(penSame.data.outcome).toBe("saved");

    const match = runQaScenario({
      scenario: "match_simulation",
      homeOvr: 80,
      awayOvr: 72,
      formation: "4-3-3",
      mentality: "attacking",
      markingStyle: "heavy",
      attackFocus: "wings",
      pitchCondition: 90,
      ticketPriceTier: "normal",
      climateZone: "tropical",
      month: 2,
      seed: 303,
    });
    expect(match.ok).toBe(true);
    expect((match.data.events as unknown[]).length).toBeGreaterThanOrEqual(0);

    const climate = runQaScenario({
      scenario: "climate_audit",
      climateZone: "tropical",
      hemisphere: "south",
      month: 7,
      sampleSize: 200,
      seed: 404,
    });
    expect(climate.data.snowCount).toBe(0);

    const tactics = runQaScenario({
      scenario: "tactics_audit",
      position: "ATA",
      slotPosition: "ATA",
      formation: "4-3-3",
      pace: 85,
      shooting: 88,
      passing: 75,
      dribbling: 83,
      defending: 38,
      physical: 77,
      trainingFocus: "primary",
      simulateRetirement: true,
    });
    expect(tactics.data.overall).toBeGreaterThan(70);
    expect((tactics.data.retirementResult as { ok?: boolean })?.ok).toBe(true);

    const economy = runQaScenario({
      scenario: "economy_adversity",
      missedMonths: 4,
      clubTier: "small",
      stadiumCapacity: 8000,
      reputation: 32,
      initialBalance: 100_000,
      ticketPriceTier: "normal",
    });
    const timeline = economy.data.timeline as Array<{ transferbanUntil: string | null; ffpPointsDeducted: number }>;
    expect(timeline[3]?.transferbanUntil).toBeTruthy();
    expect(timeline[3]?.ffpPointsDeducted).toBeGreaterThanOrEqual(3);

    const transfer = runQaScenario({
      scenario: "transfer_suite",
      contractType: "loan",
      offeredFee: 2_000_000,
      installments: 3,
      signingBonus: 200_000,
      offeredWage: 120_000,
      squadRole: "starter",
      transferListing: "loan",
      simulateTransferban: false,
      triggerAppearances: 6,
    });
    expect((transfer.data.triggerResult as { status?: string })?.status).toBe("triggered");

    const transferBlocked = runQaScenario({
      scenario: "transfer_suite",
      contractType: "permanent",
      offeredFee: 10_000_000,
      installments: 1,
      signingBonus: 0,
      offeredWage: 120_000,
      squadRole: "starter",
      transferListing: "sale",
      simulateTransferban: true,
      triggerAppearances: 6,
    });
    expect((transferBlocked.data.transferbanCheck as { blocked?: boolean })?.blocked).toBe(true);

    const calendar = runQaScenario({
      scenario: "calendar_season",
      baseYear: 2027,
      seasonsToSimulate: 2,
      testFriendlyConflict: true,
    });
    expect(calendar.data.noStateOverlap).toBe(true);
    expect(Number(calendar.data.minRestDays)).toBeGreaterThanOrEqual(2);
    expect((calendar.data.friendlyTest as { blockedAsExpected?: boolean })?.blockedAsExpected).toBe(true);
    const reports = calendar.data.seasonReports as Array<{ sanityOk: boolean }>;
    expect(reports.every((r) => r.sanityOk)).toBe(true);

    const awards = runQaScenario({
      scenario: "awards_board",
      leaguePosition: 1,
      clubReputation: 84,
      balance: 15_000_000,
      missedPayments: 0,
      titles: { world: 1, continental: 2, national: 3, cup: 1, state: 4 },
    });
    expect((awards.data.awards as unknown[]).length).toBeGreaterThanOrEqual(5);

    const security = runQaScenario({
      scenario: "security_checks",
      password: "fraca",
      textInput: "' OR 1=1 --",
      honeypotTrap: "bot-spam",
      elapsedMs: 100,
    });
    expect(security.data.sqlDetected).toBe(true);
    expect((security.data.honeypot as { ok?: boolean })?.ok).toBe(false);
    expect((security.data.passwordEval as { valid?: boolean })?.valid).toBe(false);
  });
});

