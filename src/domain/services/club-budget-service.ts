/**
 * Realistic initial club cash/budget model (in BRL-equivalent game currency).
 *
 * Calibrated from public football finance studies:
 * - Sports Value — Estudo Finanças & Valuation dos Clubes Brasileiros (2025/2026)
 *   (Flamengo, Palmeiras, Corinthians, São Paulo, Atlético-MG SAF, Cruzeiro SAF,
 *    Fluminense, Botafogo SAF, Internacional, Athletico-PR, RB Bragantino,
 *    Grêmio, Vasco SAF, Bahia SAF, Santos, Fortaleza, etc.)
 * - Deloitte Football Money League (2025/2026)
 *   (Real Madrid, Manchester City, PSG, Bayern Munich, Barcelona, Arsenal,
 *    Liverpool, Manchester United, Chelsea, Tottenham, Inter, Milan, Juventus,
 *    Atlético Madrid, Borussia Dortmund, etc.)
 *
 * `totalDebt` starts at 0 to preserve the domain invariant that `club.finances.totalDebt`
 * equals the sum of active `Loan` records in the save. `balance` therefore represents
 * net starting operating cash + transfer budget available at save kickoff.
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
}

const FLAGSHIP_CASH_OVERRIDES: Readonly<Record<string, number>> = {
  // Brazil — calibrated from Sports Value 2025/2026 (net cash / budget capacity)
  flarj: 220_000_000,
  palmeiras: 195_000_000,
  botafogorj_bra: 130_000_000,
  cruzeiro_bra: 120_000_000,
  bahia: 115_000_000,
  atleticomg_bra: 105_000_000,
  saopaulo_bra: 95_000_000,
  atleticopr_bra: 95_000_000,
  flurj: 90_000_000,
  bragantino_bra: 90_000_000,
  internacional_bra: 88_000_000,
  gremio: 82_000_000,
  corinthians_bra: 68_000_000, // High revenue offset by heavy real-world debt
  vasco: 62_000_000,
  santos: 60_000_000,
  fortaleza: 58_000_000,

  // Europe Top — calibrated from Deloitte Football Money League 2025/2026 (BRL scale)
  realmadrid_esp: 920_000_000,
  machestercity_ing: 850_000_000,
  parissaintgermain_fr: 820_000_000,
  bayern_ale: 760_000_000,
  arsenal: 680_000_000,
  liverpool_ing: 670_000_000,
  chelsea: 640_000_000,
  machester_ing: 610_000_000,
  barcelona_esp: 560_000_000,
  tottenhamhotspur_ing: 520_000_000,
  inter_it: 460_000_000,
  atleticomadrid_esp: 440_000_000,
  borussia_ale: 430_000_000,
  juventus_it: 420_000_000,
  milan_it: 410_000_000,

  // Portugal & Argentina flagships
  benfica_por: 230_000_000,
  porto: 205_000_000,
  sporting_por: 185_000_000,
  riverplate_arg: 145_000_000,
  bocajuniors_arg: 135_000_000,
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
  const override = FLAGSHIP_CASH_OVERRIDES[keyCandidate] ?? FLAGSHIP_CASH_OVERRIDES[slugCandidate];

  let rawBalance: number;

  if (override !== undefined) {
    rawBalance = override;
  } else if (input.countryCode === "BRA") {
    if (input.nationalDivision === 1) {
      rawBalance = interpolate(26_000_000, 75_000_000, composite);
    } else if (input.nationalDivision === 2) {
      rawBalance = interpolate(7_000_000, 24_000_000, composite);
    } else if (input.nationalDivision === 3) {
      rawBalance = interpolate(2_500_000, 7_500_000, composite);
    } else if (input.nationalDivision === 4) {
      rawBalance = interpolate(1_100_000, 3_200_000, composite);
    } else if (input.stateTier === 1) {
      rawBalance = interpolate(850_000, 2_800_000, composite);
    } else if (input.stateTier === 2) {
      rawBalance = interpolate(500_000, 1_400_000, composite);
    } else {
      rawBalance = interpolate(280_000, 850_000, composite);
    }
  } else if (UEFA_BIG_5.has(input.countryCode)) {
    const premMult = input.countryCode === "ING" ? 1.25 : 1.0;
    if (input.nationalDivision === 1) {
      rawBalance = interpolate(110_000_000, 380_000_000, composite) * premMult;
    } else if (input.nationalDivision === 2) {
      rawBalance = interpolate(24_000_000, 85_000_000, composite) * premMult;
    } else {
      rawBalance = interpolate(8_000_000, 22_000_000, composite) * premMult;
    }
  } else if (UEFA_TIER_2.has(input.countryCode)) {
    if (input.nationalDivision === 1) {
      rawBalance = interpolate(28_000_000, 125_000_000, composite);
    } else if (input.nationalDivision === 2) {
      rawBalance = interpolate(7_000_000, 24_000_000, composite);
    } else {
      rawBalance = interpolate(2_500_000, 8_000_000, composite);
    }
  } else if (CONMEBOL.has(input.countryCode)) {
    const argMult = input.countryCode === "ARG" ? 1.35 : 1.0;
    if (input.nationalDivision === 1) {
      rawBalance = interpolate(10_000_000, 58_000_000, composite) * argMult;
    } else if (input.nationalDivision === 2) {
      rawBalance = interpolate(2_500_000, 11_000_000, composite) * argMult;
    } else {
      rawBalance = interpolate(800_000, 3_500_000, composite) * argMult;
    }
  } else if (RICH_NON_UEFA.has(input.countryCode)) {
    if (input.nationalDivision === 1) {
      rawBalance = interpolate(28_000_000, 145_000_000, composite);
    } else if (input.nationalDivision === 2) {
      rawBalance = interpolate(6_000_000, 22_000_000, composite);
    } else {
      rawBalance = interpolate(2_000_000, 7_000_000, composite);
    }
  } else {
    if (input.nationalDivision === 1) {
      rawBalance = interpolate(5_000_000, 28_000_000, composite);
    } else if (input.nationalDivision === 2) {
      rawBalance = interpolate(1_500_000, 7_500_000, composite);
    } else {
      rawBalance = interpolate(500_000, 2_500_000, composite);
    }
  }

  // Liquidity floor so small clubs don't instantly go bankrupt in month 1
  const liquidityFloor = Math.max(250_000, Math.round(input.monthlyWageBill * 2.5));
  return {
    balance: roundBudget(Math.max(rawBalance, liquidityFloor)),
    totalDebt: 0,
  };
}

