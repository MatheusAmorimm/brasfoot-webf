import { describe, expect, it } from "vitest";
import { calculateInitialClubBudget } from "@/domain/services/club-budget-service";

describe("calculateInitialClubBudget", () => {
  it("calibrates flagship Brazilian clubs from Sports Value 2025/2026 hierarchy", () => {
    const flamengo = calculateInitialClubBudget({
      assetKey: "flarj",
      countryCode: "BRA",
      nationalDivision: 1,
      stateTier: 1,
      reputation: 91,
      stadiumCapacity: 78_000,
      monthlyWageBill: 20_000_000,
    });
    const palmeiras = calculateInitialClubBudget({
      assetKey: "palmeiras",
      countryCode: "BRA",
      nationalDivision: 1,
      stateTier: 1,
      reputation: 91,
      stadiumCapacity: 43_713,
      monthlyWageBill: 18_000_000,
    });
    const corinthians = calculateInitialClubBudget({
      assetKey: "corinthians_bra",
      countryCode: "BRA",
      nationalDivision: 1,
      stateTier: 1,
      reputation: 86,
      stadiumCapacity: 49_205,
      monthlyWageBill: 16_000_000,
    });

    expect(flamengo.balance).toBe(220_000_000);
    expect(palmeiras.balance).toBe(195_000_000);
    expect(flamengo.balance).toBeGreaterThan(palmeiras.balance);
    expect(palmeiras.balance).toBeGreaterThan(corinthians.balance);
    expect(flamengo.totalDebt).toBe(0);
  });

  it("calibrates flagship European clubs from Deloitte Money League 2025/2026", () => {
    const realMadrid = calculateInitialClubBudget({
      assetKey: "realmadrid_esp",
      countryCode: "ESP",
      nationalDivision: 1,
      stateTier: null,
      reputation: 98,
      stadiumCapacity: 81_000,
      monthlyWageBill: 40_000_000,
    });
    const manCity = calculateInitialClubBudget({
      assetKey: "machestercity_ing",
      countryCode: "ING",
      nationalDivision: 1,
      stateTier: null,
      reputation: 98,
      stadiumCapacity: 53_400,
      monthlyWageBill: 38_000_000,
    });
    const psg = calculateInitialClubBudget({
      assetKey: "parissaintgermain_fr",
      countryCode: "FRA",
      nationalDivision: 1,
      stateTier: null,
      reputation: 98,
      stadiumCapacity: 48_000,
      monthlyWageBill: 36_000_000,
    });
    const flamengo = calculateInitialClubBudget({
      assetKey: "flarj",
      countryCode: "BRA",
      nationalDivision: 1,
      stateTier: 1,
      reputation: 91,
      stadiumCapacity: 78_000,
      monthlyWageBill: 20_000_000,
    });

    expect(realMadrid.balance).toBeGreaterThan(manCity.balance);
    expect(manCity.balance).toBeGreaterThan(psg.balance);
    expect(psg.balance).toBeGreaterThan(flamengo.balance);
  });

  it("scales Brazilian divisions realistically down to state-only clubs", () => {
    const serieA = calculateInitialClubBudget({
      assetKey: "generic_a",
      countryCode: "BRA",
      nationalDivision: 1,
      stateTier: 1,
      reputation: 65,
      stadiumCapacity: 25_000,
      monthlyWageBill: 2_500_000,
    });
    const serieB = calculateInitialClubBudget({
      assetKey: "generic_b",
      countryCode: "BRA",
      nationalDivision: 2,
      stateTier: 1,
      reputation: 52,
      stadiumCapacity: 15_000,
      monthlyWageBill: 900_000,
    });
    const serieC = calculateInitialClubBudget({
      assetKey: "generic_c",
      countryCode: "BRA",
      nationalDivision: 3,
      stateTier: 1,
      reputation: 40,
      stadiumCapacity: 10_000,
      monthlyWageBill: 350_000,
    });
    const serieD = calculateInitialClubBudget({
      assetKey: "generic_d",
      countryCode: "BRA",
      nationalDivision: 4,
      stateTier: 1,
      reputation: 30,
      stadiumCapacity: 6_000,
      monthlyWageBill: 150_000,
    });
    const juventusSp = calculateInitialClubBudget({
      assetKey: "juventussp_bra",
      countryCode: "BRA",
      nationalDivision: null,
      stateTier: 1,
      reputation: 32,
      stadiumCapacity: 3_800,
      monthlyWageBill: 180_000,
    });
    const stateTier3 = calculateInitialClubBudget({
      assetKey: "small_state_t3",
      countryCode: "BRA",
      nationalDivision: null,
      stateTier: 3,
      reputation: 20,
      stadiumCapacity: 2_500,
      monthlyWageBill: 40_000,
    });

    expect(serieA.balance).toBeGreaterThan(serieB.balance);
    expect(serieB.balance).toBeGreaterThan(serieC.balance);
    expect(serieC.balance).toBeGreaterThan(serieD.balance);
    expect(serieD.balance).toBeGreaterThan(juventusSp.balance);
    expect(juventusSp.balance).toBeGreaterThan(stateTier3.balance);
    expect(juventusSp.balance).toBeGreaterThanOrEqual(850_000);
    expect(juventusSp.balance).toBeLessThanOrEqual(2_800_000);
  });

  it("enforces a 2.5x monthly wage bill liquidity floor for tiny clubs", () => {
    const budget = calculateInitialClubBudget({
      assetKey: "tiny_club",
      countryCode: "BRA",
      nationalDivision: null,
      stateTier: 4,
      reputation: 15,
      stadiumCapacity: 1_500,
      monthlyWageBill: 400_000,
    });
    expect(budget.balance).toBe(1_000_000);
    expect(budget.totalDebt).toBe(0);
  });
});

