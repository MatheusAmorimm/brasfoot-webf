import { describe, expect, it } from "vitest";
import {
  OFFICIAL_CLUB_BUDGET_PROFILES,
  calculateInitialClubBudget,
  calibrateSquadWagesToBudget,
} from "@/domain/services/club-budget-service";

describe("calculateInitialClubBudget", () => {
  it("calibrates Brazilian Serie A clubs from 2025 CBF/ANRESF filings and CD 2027 budgets", () => {
    const flamengo = calculateInitialClubBudget({
      assetKey: "flarj",
      countryCode: "BRA",
      nationalDivision: 1,
      stateTier: 1,
      reputation: 91,
      stadiumCapacity: 82_238,
      monthlyWageBill: 25_000_000,
    });
    const palmeiras = calculateInitialClubBudget({
      assetKey: "palmeiras",
      countryCode: "BRA",
      nationalDivision: 1,
      stateTier: 1,
      reputation: 91,
      stadiumCapacity: 43_713,
      monthlyWageBill: 20_000_000,
    });
    const botafogo = calculateInitialClubBudget({
      assetKey: "botafogorj_bra",
      countryCode: "BRA",
      nationalDivision: 1,
      stateTier: 1,
      reputation: 78,
      stadiumCapacity: 46_931,
      monthlyWageBill: 15_000_000,
    });
    const saoPaulo = calculateInitialClubBudget({
      assetKey: "saopaulo_bra",
      countryCode: "BRA",
      nationalDivision: 1,
      stateTier: 1,
      reputation: 82,
      stadiumCapacity: 72_039,
      monthlyWageBill: 14_000_000,
    });
    const corinthians = calculateInitialClubBudget({
      assetKey: "corinthians_bra",
      countryCode: "BRA",
      nationalDivision: 1,
      stateTier: 1,
      reputation: 86,
      stadiumCapacity: 49_205,
      monthlyWageBill: 0,
    });
    const fortaleza = calculateInitialClubBudget({
      assetKey: "fortaleza",
      countryCode: "BRA",
      nationalDivision: 1,
      stateTier: 1,
      reputation: 56,
      stadiumCapacity: 63_904,
      monthlyWageBill: 0,
    });

    expect(flamengo.balance).toBe(320_000_000);
    expect(flamengo.officialAnnualRevenue).toBe(2_089_500_000);
    expect(flamengo.budgetSourceNote).toContain("CD 2027");
    expect(palmeiras.balance).toBe(265_000_000);
    expect(palmeiras.officialAnnualRevenue).toBe(1_696_400_000);
    expect(botafogo.balance).toBe(195_000_000);
    expect(saoPaulo.balance).toBe(135_000_000);
    expect(corinthians.balance).toBe(95_000_000);
    expect(fortaleza.officialAnnualRevenue).toBe(303_500_000);

    expect(flamengo.balance).toBeGreaterThan(palmeiras.balance);
    expect(palmeiras.balance).toBeGreaterThan(botafogo.balance);
    expect(botafogo.balance).toBeGreaterThan(saoPaulo.balance);
    expect(saoPaulo.balance).toBeGreaterThan(corinthians.balance);
    expect(corinthians.balance).toBeGreaterThan(fortaleza.balance);
    expect(flamengo.totalDebt).toBe(0);
  });

  it("calibrates Brazilian Serie B clubs and keeps full coverage of key profiles", () => {
    const coritiba = calculateInitialClubBudget({
      assetKey: "coritiba_bra",
      countryCode: "BRA",
      nationalDivision: 2,
      stateTier: 1,
      reputation: 65,
      stadiumCapacity: 40_502,
      monthlyWageBill: 2_500_000,
    });
    const america = calculateInitialClubBudget({
      assetKey: "americamg_bra",
      countryCode: "BRA",
      nationalDivision: 2,
      stateTier: 1,
      reputation: 56,
      stadiumCapacity: 23_018,
      monthlyWageBill: 2_000_000,
    });
    const novorizontino = calculateInitialClubBudget({
      assetKey: "novorinzontino_sp",
      countryCode: "BRA",
      nationalDivision: 2,
      stateTier: 1,
      reputation: 47,
      stadiumCapacity: 14_096,
      monthlyWageBill: 1_200_000,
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

    expect(Object.keys(OFFICIAL_CLUB_BUDGET_PROFILES).length).toBeGreaterThanOrEqual(60);
    expect(coritiba.balance).toBeGreaterThan(america.balance);
    expect(america.balance).toBeGreaterThan(novorizontino.balance);
    expect(novorizontino.balance).toBeGreaterThan(juventusSp.balance);
    expect(juventusSp.officialAnnualRevenue).toBe(10_000_000);
    expect(juventusSp.balance).toBe(3_200_000);
  });

  it("calibrates squad wages so payroll is sustainable vs cash balance and preserves hierarchy", () => {
    const juvBudget = calculateInitialClubBudget({
      assetKey: "juventussp_bra",
      countryCode: "BRA",
      nationalDivision: null,
      stateTier: 1,
      reputation: 32,
      stadiumCapacity: 3_800,
      monthlyWageBill: 0,
    });
    const bloatedSquad = [
      { id: "p1", wage: 60_000 },
      { id: "p2", wage: 45_000 },
      { id: "p3", wage: 35_000 },
      ...Array.from({ length: 27 }, (_, i) => ({ id: `r${i}`, wage: 10_000 })),
    ]; // total = 410k/mo (previously unsustainable!)
    const calibrated = calibrateSquadWagesToBudget(bloatedSquad, juvBudget);

    expect(calibrated.monthlyWageBill).toBeLessThanOrEqual(260_000);
    expect(juvBudget.balance).toBeGreaterThanOrEqual(calibrated.monthlyWageBill * 8);
    expect(calibrated.players[0]!.wage).toBeGreaterThan(calibrated.players[1]!.wage);
    expect(calibrated.players[1]!.wage).toBeGreaterThan(calibrated.players[2]!.wage);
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
      stadiumCapacity: 82_238,
      monthlyWageBill: 25_000_000,
    });

    expect(realMadrid.balance).toBeGreaterThan(manCity.balance);
    expect(manCity.balance).toBeGreaterThan(psg.balance);
    expect(psg.balance).toBeGreaterThan(flamengo.balance);
    expect(realMadrid.officialAnnualRevenue).toBeGreaterThan(manCity.officialAnnualRevenue);
    expect(realMadrid.budgetSourceNote).toContain("Deloitte");
  });

  it("scales non-listed Brazilian divisions and enforces 8x monthly wage liquidity floor", () => {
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
    const tiny = calculateInitialClubBudget({
      assetKey: "tiny_club",
      countryCode: "BRA",
      nationalDivision: null,
      stateTier: 4,
      reputation: 15,
      stadiumCapacity: 1_500,
      monthlyWageBill: 400_000,
    });

    expect(serieA.balance).toBeGreaterThan(serieB.balance);
    expect(serieB.balance).toBeGreaterThan(serieC.balance);
    expect(serieC.balance).toBeGreaterThan(serieD.balance);
    expect(serieA.officialAnnualRevenue).toBeGreaterThan(serieB.officialAnnualRevenue);
    expect(serieB.officialAnnualRevenue).toBeGreaterThan(serieC.officialAnnualRevenue);
    expect(serieC.officialAnnualRevenue).toBeGreaterThan(serieD.officialAnnualRevenue);
    expect(tiny.balance).toBe(3_200_000);
    expect(tiny.totalDebt).toBe(0);
  });
});
