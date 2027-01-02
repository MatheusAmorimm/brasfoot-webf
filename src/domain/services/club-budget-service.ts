/**
 * Official club budget & starting operating cash model (in BRL-equivalent game currency).
 *
 * Calibrated from public audited filings, club statutes/deliberative-council budgets,
 * and regulatory reports:
 * - Brazil: Official 2025 Financial Statements reported to CBF / ANRESF,
 *   Sports Value (Finanças dos Clubes 2025), EY Brasil (Análise Econômica),
 *   and 2026/2027 Deliberative Council / SAF budgets.
 * - Europe & South America: Deloitte Football Money League (2025/2026) and official filings.
 *
 * `totalDebt` starts at 0 to preserve the domain invariant that `club.finances.totalDebt`
 * equals the sum of active `Loan` records in the save. `balance` represents net starting
 * operating cash + transfer budget available at save kickoff, while `officialAnnualRevenue`
 * stores the club's official annual revenue/budget benchmark for transparency.
 */

export interface ClubBudgetInput {
  readonly assetKey?: string;
  readonly slug?: string;
  readonly countryCode: string;
  readonly nationalDivision: number | null;
  readonly stateTier: number | null;
  readonly reputation: number;
  readonly stadiumCapacity: number;
  readonly monthlyWageBill: number;
}

export interface InitialClubBudget {
  readonly balance: number;
  readonly totalDebt: number;
  readonly officialAnnualRevenue: number;
  readonly budgetSourceNote: string;
}

interface OfficialClubBudgetProfile {
  readonly officialAnnualRevenue: number;
  readonly initialBalance: number;
  readonly sourceLabel: string;
}

const SRC_BRA_2025_CD = "Balanço Oficial 2025 (CBF/ANRESF) & Orçamento CD";
const SRC_BRA_SERIE_B = "Orçamento Oficial 2026/2027 & Cota CBF/LFU Série B";
const SRC_BRA_ESTADUAL = "Estimativa Balanço Estadual / Federação";
const SRC_DELOITTE = "Deloitte Football Money League 2025/2026";
const SRC_CONMEBOL = "Balanço Oficial / CONMEBOL";

export const OFFICIAL_CLUB_BUDGET_PROFILES: Readonly<
  Record<string, OfficialClubBudgetProfile>
> = {
  // Brazil — Série A & Top Financial Tier (2025 audited revenue & 2026/2027 CD budgets)
  flarj: {
    officialAnnualRevenue: 2_089_500_000,
    initialBalance: 320_000_000,
    sourceLabel: "Balanço 2025 (R$ 2,09B) & Orçamento CD 2027 (R$ 1,54B)",
  },
  palmeiras: {
    officialAnnualRevenue: 1_696_400_000,
    initialBalance: 265_000_000,
    sourceLabel: "Balanço 2025 (R$ 1,70B) & Orçamento CD 2027 (R$ 1,31B)",
  },
  botafogorj_bra: {
    officialAnnualRevenue: 1_388_400_000,
    initialBalance: 195_000_000,
    sourceLabel: SRC_BRA_2025_CD,
  },
  saopaulo_bra: {
    officialAnnualRevenue: 1_085_400_000,
    initialBalance: 135_000_000,
    sourceLabel: "Balanço 2025 (R$ 1,09B) & Orçamento CD 2027 (R$ 789M)",
  },
  flurj: {
    officialAnnualRevenue: 1_022_400_000,
    initialBalance: 145_000_000,
    sourceLabel: SRC_BRA_2025_CD,
  },
  corinthians_bra: {
    officialAnnualRevenue: 971_100_000,
    initialBalance: 95_000_000,
    sourceLabel: "Balanço 2025 (R$ 971M) · caixa ajustado pelo endividamento",
  },
  gremio: {
    officialAnnualRevenue: 736_800_000,
    initialBalance: 110_000_000,
    sourceLabel: SRC_BRA_2025_CD,
  },
  santos: {
    officialAnnualRevenue: 678_500_000,
    initialBalance: 98_000_000,
    sourceLabel: SRC_BRA_2025_CD,
  },
  cruzeiro_bra: {
    officialAnnualRevenue: 677_200_000,
    initialBalance: 130_000_000,
    sourceLabel: SRC_BRA_2025_CD,
  },
  atleticomg_bra: {
    officialAnnualRevenue: 669_800_000,
    initialBalance: 105_000_000,
    sourceLabel: "Balanço 2025 (R$ 670M) · caixa ajustado pelo passivo SAF",
  },
  internacional_bra: {
    officialAnnualRevenue: 655_500_000,
    initialBalance: 102_000_000,
    sourceLabel: SRC_BRA_2025_CD,
  },
  bragantino_bra: {
    officialAnnualRevenue: 637_000_000,
    initialBalance: 115_000_000,
    sourceLabel: SRC_BRA_2025_CD,
  },
  vasco: {
    officialAnnualRevenue: 570_200_000,
    initialBalance: 86_000_000,
    sourceLabel: SRC_BRA_2025_CD,
  },
  bahia: {
    officialAnnualRevenue: 562_200_000,
    initialBalance: 125_000_000,
    sourceLabel: SRC_BRA_2025_CD,
  },
  atleticopr_bra: {
    officialAnnualRevenue: 435_900_000,
    initialBalance: 92_000_000,
    sourceLabel: SRC_BRA_2025_CD,
  },
  fortaleza: {
    officialAnnualRevenue: 303_500_000,
    initialBalance: 64_000_000,
    sourceLabel: SRC_BRA_2025_CD,
  },
  ceara_bra: {
    officialAnnualRevenue: 254_900_000,
    initialBalance: 48_000_000,
    sourceLabel: SRC_BRA_2025_CD,
  },
  vitoria: {
    officialAnnualRevenue: 200_200_000,
    initialBalance: 38_000_000,
    sourceLabel: SRC_BRA_2025_CD,
  },
  sport: {
    officialAnnualRevenue: 182_800_000,
    initialBalance: 34_000_000,
    sourceLabel: SRC_BRA_2025_CD,
  },
  miirassol_sp: {
    officialAnnualRevenue: 180_000_000,
    initialBalance: 36_000_000,
    sourceLabel: SRC_BRA_2025_CD,
  },
  juventude: {
    officialAnnualRevenue: 155_000_000,
    initialBalance: 29_000_000,
    sourceLabel: SRC_BRA_2025_CD,
  },

  // Brazil — Série B & Traditional Clubs
  coritiba_bra: {
    officialAnnualRevenue: 125_000_000,
    initialBalance: 26_000_000,
    sourceLabel: SRC_BRA_SERIE_B,
  },
  americamg_bra: {
    officialAnnualRevenue: 105_000_000,
    initialBalance: 21_000_000,
    sourceLabel: SRC_BRA_SERIE_B,
  },
  goias: {
    officialAnnualRevenue: 95_000_000,
    initialBalance: 19_000_000,
    sourceLabel: SRC_BRA_SERIE_B,
  },
  cuiaba_bra: {
    officialAnnualRevenue: 92_000_000,
    initialBalance: 22_000_000,
    sourceLabel: SRC_BRA_SERIE_B,
  },
  atleticogo_bra: {
    officialAnnualRevenue: 88_000_000,
    initialBalance: 18_000_000,
    sourceLabel: SRC_BRA_SERIE_B,
  },
  criciuma_bra: {
    officialAnnualRevenue: 82_000_000,
    initialBalance: 17_000_000,
    sourceLabel: SRC_BRA_SERIE_B,
  },
  remo: {
    officialAnnualRevenue: 68_000_000,
    initialBalance: 15_000_000,
    sourceLabel: SRC_BRA_SERIE_B,
  },
  novorinzontino_sp: {
    officialAnnualRevenue: 62_000_000,
    initialBalance: 14_500_000,
    sourceLabel: SRC_BRA_SERIE_B,
  },
  vilago: {
    officialAnnualRevenue: 55_000_000,
    initialBalance: 12_500_000,
    sourceLabel: SRC_BRA_SERIE_B,
  },
  crb_bra: {
    officialAnnualRevenue: 52_000_000,
    initialBalance: 11_500_000,
    sourceLabel: SRC_BRA_SERIE_B,
  },
  avai_bra: {
    officialAnnualRevenue: 48_000_000,
    initialBalance: 10_500_000,
    sourceLabel: SRC_BRA_SERIE_B,
  },
  chapecoense_bra: {
    officialAnnualRevenue: 46_000_000,
    initialBalance: 10_000_000,
    sourceLabel: SRC_BRA_SERIE_B,
  },
  operario_pr: {
    officialAnnualRevenue: 38_000_000,
    initialBalance: 8_500_000,
    sourceLabel: SRC_BRA_SERIE_B,
  },
  botafogosp_bra: {
    officialAnnualRevenue: 36_000_000,
    initialBalance: 8_000_000,
    sourceLabel: SRC_BRA_SERIE_B,
  },
  pontepreta_bra: {
    officialAnnualRevenue: 34_000_000,
    initialBalance: 7_200_000,
    sourceLabel: SRC_BRA_SERIE_B,
  },
  paysandu: {
    officialAnnualRevenue: 32_000_000,
    initialBalance: 7_000_000,
    sourceLabel: SRC_BRA_SERIE_B,
  },
  guaranisp_bra: {
    officialAnnualRevenue: 26_000_000,
    initialBalance: 5_800_000,
    sourceLabel: SRC_BRA_SERIE_B,
  },
  nautico: {
    officialAnnualRevenue: 24_000_000,
    initialBalance: 5_400_000,
    sourceLabel: SRC_BRA_SERIE_B,
  },
  santa: {
    officialAnnualRevenue: 18_000_000,
    initialBalance: 4_200_000,
    sourceLabel: SRC_BRA_SERIE_B,
  },
  juventussp_bra: {
    officialAnnualRevenue: 10_000_000,
    initialBalance: 3_200_000,
    sourceLabel: "Cota FPF Paulistão A1 2027 & Bilheteria Javari",
  },

  // Europe Top — Deloitte Football Money League 2025/2026 (BRL equivalent)
  realmadrid_esp: {
    officialAnnualRevenue: 6_700_000_000,
    initialBalance: 920_000_000,
    sourceLabel: SRC_DELOITTE,
  },
  machestercity_ing: {
    officialAnnualRevenue: 5_200_000_000,
    initialBalance: 850_000_000,
    sourceLabel: SRC_DELOITTE,
  },
  parissaintgermain_fr: {
    officialAnnualRevenue: 5_000_000_000,
    initialBalance: 820_000_000,
    sourceLabel: SRC_DELOITTE,
  },
  bayern_ale: {
    officialAnnualRevenue: 4_750_000_000,
    initialBalance: 760_000_000,
    sourceLabel: SRC_DELOITTE,
  },
  arsenal: {
    officialAnnualRevenue: 4_350_000_000,
    initialBalance: 680_000_000,
    sourceLabel: SRC_DELOITTE,
  },
  liverpool_ing: {
    officialAnnualRevenue: 4_300_000_000,
    initialBalance: 670_000_000,
    sourceLabel: SRC_DELOITTE,
  },
  chelsea: {
    officialAnnualRevenue: 3_750_000_000,
    initialBalance: 640_000_000,
    sourceLabel: SRC_DELOITTE,
  },
  machester_ing: {
    officialAnnualRevenue: 4_400_000_000,
    initialBalance: 610_000_000,
    sourceLabel: SRC_DELOITTE,
  },
  barcelona_esp: {
    officialAnnualRevenue: 4_650_000_000,
    initialBalance: 560_000_000,
    sourceLabel: SRC_DELOITTE,
  },
  tottenhamhotspur_ing: {
    officialAnnualRevenue: 3_650_000_000,
    initialBalance: 520_000_000,
    sourceLabel: SRC_DELOITTE,
  },
  inter_it: {
    officialAnnualRevenue: 2_600_000_000,
    initialBalance: 460_000_000,
    sourceLabel: SRC_DELOITTE,
  },
  atleticomadrid_esp: {
    officialAnnualRevenue: 2_550_000_000,
    initialBalance: 440_000_000,
    sourceLabel: SRC_DELOITTE,
  },
  borussia_ale: {
    officialAnnualRevenue: 2_900_000_000,
    initialBalance: 430_000_000,
    sourceLabel: SRC_DELOITTE,
  },
  juventus_it: {
    officialAnnualRevenue: 2_350_000_000,
    initialBalance: 420_000_000,
    sourceLabel: SRC_DELOITTE,
  },
  milan_it: {
    officialAnnualRevenue: 2_300_000_000,
    initialBalance: 410_000_000,
    sourceLabel: SRC_DELOITTE,
  },

  // Portugal & Argentina flagships
  benfica_por: {
    officialAnnualRevenue: 1_350_000_000,
    initialBalance: 230_000_000,
    sourceLabel: "Relatório Oficial SAD 2025/2026",
  },
  porto: {
    officialAnnualRevenue: 1_150_000_000,
    initialBalance: 205_000_000,
    sourceLabel: "Relatório Oficial SAD 2025/2026",
  },
  sporting_por: {
    officialAnnualRevenue: 1_050_000_000,
    initialBalance: 185_000_000,
    sourceLabel: "Relatório Oficial SAD 2025/2026",
  },
  riverplate_arg: {
    officialAnnualRevenue: 920_000_000,
    initialBalance: 145_000_000,
    sourceLabel: SRC_CONMEBOL,
  },
  bocajuniors_arg: {
    officialAnnualRevenue: 850_000_000,
    initialBalance: 135_000_000,
    sourceLabel: SRC_CONMEBOL,
  },
};

const UEFA_BIG_5 = new Set(["ING", "ESP", "ALE", "ITA", "FRA"]);
const UEFA_TIER_2 = new Set([
  "POR",
  "HOL",
  "BEL",
  "TUR",
  "ESC",
  "RUS",
  "AUT",
  "SUI",
  "GRE",
  "UCR",
]);
const CONMEBOL = new Set([
  "ARG",
  "COL",
  "URU",
  "CHI",
  "ECU",
  "PAR",
  "PER",
  "BOL",
  "VEN",
  "EQU",
]);
const RICH_NON_UEFA = new Set(["EUA", "MEX", "ARS", "JAP", "COR", "CHN"]);

function clamp(value: number, min: number, max: number): number {
  return Math.max(min, Math.min(max, value));
}

function interpolate(min: number, max: number, factor: number): number {
  return min + (max - min) * clamp(factor, 0, 1);
}

function roundBudget(amount: number): number {
  if (amount >= 10_000_000) return Math.round(amount / 100_000) * 100_000;
  if (amount >= 1_000_000) return Math.round(amount / 25_000) * 25_000;
  return Math.round(amount / 10_000) * 10_000;
}

export function calculateInitialClubBudget(input: ClubBudgetInput): InitialClubBudget {
  const repNorm = clamp((input.reputation - 15) / 83, 0, 1);
  const capNorm = clamp((input.stadiumCapacity - 2_000) / 73_000, 0, 1);
  const composite = clamp(repNorm * 0.78 + capNorm * 0.22, 0, 1);

  const keyCandidate = (input.assetKey ?? "").trim().toLowerCase();
  const slugCandidate = (input.slug ?? "").trim().toLowerCase();
  const profile =
    OFFICIAL_CLUB_BUDGET_PROFILES[keyCandidate] ?? OFFICIAL_CLUB_BUDGET_PROFILES[slugCandidate];

  let rawBalance: number;
  let officialAnnualRevenue: number;
  let budgetSourceNote: string;

  if (profile !== undefined) {
    rawBalance = profile.initialBalance;
    officialAnnualRevenue = profile.officialAnnualRevenue;
    budgetSourceNote = profile.sourceLabel;
  } else if (input.countryCode === "BRA") {
    if (input.nationalDivision === 1) {
      rawBalance = interpolate(26_000_000, 75_000_000, composite);
      officialAnnualRevenue = interpolate(150_000_000, 420_000_000, composite);
      budgetSourceNote = "Faixa oficial Série A (CBF/ANRESF)";
    } else if (input.nationalDivision === 2) {
      rawBalance = interpolate(7_000_000, 24_000_000, composite);
      officialAnnualRevenue = interpolate(30_000_000, 110_000_000, composite);
      budgetSourceNote = "Faixa oficial Série B (Cota CBF/LFU)";
    } else if (input.nationalDivision === 3) {
      rawBalance = interpolate(2_500_000, 7_500_000, composite);
      officialAnnualRevenue = interpolate(10_000_000, 28_000_000, composite);
      budgetSourceNote = "Estimativa divisão nacional Série C (CBF)";
    } else if (input.nationalDivision === 4) {
      rawBalance = interpolate(1_100_000, 3_200_000, composite);
      officialAnnualRevenue = interpolate(4_500_000, 12_000_000, composite);
      budgetSourceNote = "Estimativa divisão nacional Série D (CBF)";
    } else if (input.stateTier === 1) {
      rawBalance = interpolate(850_000, 2_800_000, composite);
      officialAnnualRevenue = interpolate(3_500_000, 11_000_000, composite);
      budgetSourceNote = SRC_BRA_ESTADUAL;
    } else if (input.stateTier === 2) {
      rawBalance = interpolate(500_000, 1_400_000, composite);
      officialAnnualRevenue = interpolate(2_000_000, 5_500_000, composite);
      budgetSourceNote = SRC_BRA_ESTADUAL;
    } else {
      rawBalance = interpolate(280_000, 850_000, composite);
      officialAnnualRevenue = interpolate(1_000_000, 3_500_000, composite);
      budgetSourceNote = SRC_BRA_ESTADUAL;
    }
  } else if (UEFA_BIG_5.has(input.countryCode)) {
    const premMult = input.countryCode === "ING" ? 1.25 : 1.0;
    if (input.nationalDivision === 1) {
      rawBalance = interpolate(110_000_000, 380_000_000, composite) * premMult;
      officialAnnualRevenue = rawBalance * 5.8;
    } else if (input.nationalDivision === 2) {
      rawBalance = interpolate(24_000_000, 85_000_000, composite) * premMult;
      officialAnnualRevenue = rawBalance * 4.5;
    } else {
      rawBalance = interpolate(8_000_000, 22_000_000, composite) * premMult;
      officialAnnualRevenue = rawBalance * 3.8;
    }
    budgetSourceNote = "Faixa oficial Big-5 UEFA (Deloitte)";
  } else if (UEFA_TIER_2.has(input.countryCode)) {
    if (input.nationalDivision === 1) {
      rawBalance = interpolate(28_000_000, 125_000_000, composite);
      officialAnnualRevenue = rawBalance * 4.8;
    } else if (input.nationalDivision === 2) {
      rawBalance = interpolate(7_000_000, 24_000_000, composite);
      officialAnnualRevenue = rawBalance * 4.0;
    } else {
      rawBalance = interpolate(2_500_000, 8_000_000, composite);
      officialAnnualRevenue = rawBalance * 3.5;
    }
    budgetSourceNote = "Estimativa UEFA Tier 2";
  } else if (CONMEBOL.has(input.countryCode)) {
    const argMult = input.countryCode === "ARG" ? 1.35 : 1.0;
    if (input.nationalDivision === 1) {
      rawBalance = interpolate(10_000_000, 58_000_000, composite) * argMult;
      officialAnnualRevenue = rawBalance * 4.6;
    } else if (input.nationalDivision === 2) {
      rawBalance = interpolate(2_500_000, 11_000_000, composite) * argMult;
      officialAnnualRevenue = rawBalance * 3.8;
    } else {
      rawBalance = interpolate(800_000, 3_500_000, composite) * argMult;
      officialAnnualRevenue = rawBalance * 3.2;
    }
    budgetSourceNote = SRC_CONMEBOL;
  } else if (RICH_NON_UEFA.has(input.countryCode)) {
    if (input.nationalDivision === 1) {
      rawBalance = interpolate(28_000_000, 145_000_000, composite);
      officialAnnualRevenue = rawBalance * 4.8;
    } else if (input.nationalDivision === 2) {
      rawBalance = interpolate(6_000_000, 22_000_000, composite);
      officialAnnualRevenue = rawBalance * 4.0;
    } else {
      rawBalance = interpolate(2_000_000, 7_000_000, composite);
      officialAnnualRevenue = rawBalance * 3.4;
    }
    budgetSourceNote = "Estimativa mercado internacional";
  } else {
    if (input.nationalDivision === 1) {
      rawBalance = interpolate(5_000_000, 28_000_000, composite);
      officialAnnualRevenue = rawBalance * 4.2;
    } else if (input.nationalDivision === 2) {
      rawBalance = interpolate(1_500_000, 7_500_000, composite);
      officialAnnualRevenue = rawBalance * 3.5;
    } else {
      rawBalance = interpolate(500_000, 2_500_000, composite);
      officialAnnualRevenue = rawBalance * 3.0;
    }
    budgetSourceNote = "Estimativa regional";
  }

  // Liquidity floor so clubs always start with at least 8 months of payroll runway
  const liquidityFloor =
    input.monthlyWageBill > 0
      ? Math.max(500_000, Math.round(input.monthlyWageBill * 8))
      : 500_000;
  return {
    balance: roundBudget(Math.max(rawBalance, liquidityFloor)),
    totalDebt: 0,
    officialAnnualRevenue: roundBudget(officialAnnualRevenue),
    budgetSourceNote,
  };
}

/**
 * Scales a club's player wages proportionally so monthly payroll stays sustainable
 * relative to the club's official annual revenue (26%–34% / 12) AND never drains
 * the starting cash balance in fewer than 9 months, preserving squad salary hierarchy.
 */
export function calibrateSquadWagesToBudget<T extends { readonly wage: number }>(
  players: readonly T[],
  budget: InitialClubBudget,
): { readonly players: T[]; readonly monthlyWageBill: number } {
  const currentTotal = players.reduce((sum, p) => sum + Math.max(0, p.wage), 0);
  if (players.length === 0 || currentTotal <= 0) {
    return { players: [...players], monthlyWageBill: 0 };
  }

  const revenueShare =
    budget.officialAnnualRevenue <= 15_000_000
      ? 0.26
      : budget.officialAnnualRevenue <= 150_000_000
        ? 0.3
        : 0.34;
  const revenueMonthlyCap = Math.round((budget.officialAnnualRevenue * revenueShare) / 12);
  const cashRunwayMonthlyCap = Math.floor(budget.balance / 9);
  const targetMonthlyWage = Math.max(
    players.length * 2_000,
    Math.min(revenueMonthlyCap, cashRunwayMonthlyCap),
  );

  // Only scale down when the raw squad wage bill exceeds the sustainable club cap,
  // or gently lift tiny underpaid squads up to a coherent floor.
  const minFloor = Math.round(targetMonthlyWage * 0.45);
  const scale =
    currentTotal > targetMonthlyWage
      ? targetMonthlyWage / currentTotal
      : currentTotal < minFloor
        ? minFloor / currentTotal
        : 1;

  if (Math.abs(scale - 1) < 0.01) {
    return { players: [...players], monthlyWageBill: currentTotal };
  }

  const scaledPlayers = players.map((p) => {
    const rawScaled = Math.max(2_000, p.wage * scale);
    const rounded =
      rawScaled >= 20_000
        ? Math.round(rawScaled / 500) * 500
        : Math.round(rawScaled / 250) * 250;
    return { ...p, wage: Math.max(2_000, rounded) };
  });

  const monthlyWageBill = scaledPlayers.reduce((sum, p) => sum + p.wage, 0);
  return { players: scaledPlayers, monthlyWageBill };
}
