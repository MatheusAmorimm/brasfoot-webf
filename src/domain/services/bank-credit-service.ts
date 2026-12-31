import type { Club, ClubCreditHistory } from "@/domain/entities/club";
import type { GameSave } from "@/domain/entities/save";
import {
  calculatePmt,
  type BankLoanOffer,
} from "@/domain/services/realistic-offers-service";
import { clamp } from "@/domain/services/seeded-rng";

export interface BankCreditTierInfo {
  readonly level: 1 | 2 | 3 | 4 | 5;
  readonly label: string;
  readonly minScore: number;
  readonly nextScoreThreshold: number | null;
  readonly maxActiveLoans: number;
  readonly summary: string;
}

export interface LockedBankLoanOffer extends BankLoanOffer {
  readonly requiredScore: number;
  readonly requiredTierLabel: string;
}

export interface BankCreditProfile {
  readonly score: number;
  readonly tier: BankCreditTierInfo;
  readonly maxActiveLoans: number;
  readonly loansRepaidCount: number;
  readonly installmentsPaidOnTime: number;
  readonly missedLoanPayments: number;
  readonly unlockedOffers: readonly BankLoanOffer[];
  readonly lockedOffers: readonly LockedBankLoanOffer[];
}

export const BANK_CREDIT_TIERS: readonly BankCreditTierInfo[] = [
  {
    level: 1,
    label: "Sem Histórico",
    minScore: 0,
    nextScoreThreshold: 350,
    maxActiveLoans: 1,
    summary: "Microcrédito local com limite reduzido e juros altos. Pague em dia para construir confiança.",
  },
  {
    level: 2,
    label: "Cliente Inicial",
    minScore: 350,
    nextScoreThreshold: 520,
    maxActiveLoans: 2,
    summary: "Bancos regionais liberam linhas médias para fluxo de caixa e estrutura básica.",
  },
  {
    level: 3,
    label: "Bom Pagador",
    minScore: 520,
    nextScoreThreshold: 680,
    maxActiveLoans: 2,
    summary: "Taxas reduzidas e crédito de elenco para clubes com histórico consistente.",
  },
  {
    level: 4,
    label: "Parceiro Preferencial",
    minScore: 680,
    nextScoreThreshold: 830,
    maxActiveLoans: 3,
    summary: "Acesso às linhas nacionais de grande porte e prazos estendidos.",
  },
  {
    level: 5,
    label: "Crédito AAA Global",
    minScore: 830,
    nextScoreThreshold: null,
    maxActiveLoans: 3,
    summary: "Condições institucionais de elite com as menores taxas do mercado internacional.",
  },
];

export function getBankCreditTier(score: number): BankCreditTierInfo {
  if (score >= 830) return BANK_CREDIT_TIERS[4]!;
  if (score >= 680) return BANK_CREDIT_TIERS[3]!;
  if (score >= 520) return BANK_CREDIT_TIERS[2]!;
  if (score >= 350) return BANK_CREDIT_TIERS[1]!;
  return BANK_CREDIT_TIERS[0]!;
}

export function getInitialCreditScore(club: Club, division: number | null): number {
  if (club.reputation >= 75) {
    return clamp(Math.round(690 + (club.reputation - 75) * 4), 690, 800);
  }
  if (division === null || club.reputation <= 35) {
    return clamp(Math.round(180 + club.reputation * 3.5), 180, 315);
  }
  if (division >= 3 || club.reputation <= 50) {
    return clamp(Math.round(270 + (club.reputation - 35) * 7), 270, 410);
  }
  if (division === 2 || club.reputation <= 66) {
    return clamp(Math.round(410 + (club.reputation - 50) * 9), 410, 560);
  }
  return clamp(Math.round(560 + (club.reputation - 66) * 14), 560, 690);
}

export function resolveClubCreditHistory(
  club: Club,
  division: number | null,
): ClubCreditHistory {
  if (club.finances.creditHistory) {
    return club.finances.creditHistory;
  }
  return {
    score: getInitialCreditScore(club, division),
    loansRepaidCount: 0,
    installmentsPaidOnTime: 0,
    missedLoanPayments: club.finances.missedPayments,
  };
}

export function adjustCreditScore(
  club: Club,
  division: number | null,
  delta: number,
  counters?: {
    readonly repaidDelta?: number;
    readonly onTimeDelta?: number;
    readonly missedDelta?: number;
  },
): ClubCreditHistory {
  const current = resolveClubCreditHistory(club, division);
  return {
    score: clamp(current.score + delta, 0, 1000),
    loansRepaidCount: Math.max(0, current.loansRepaidCount + (counters?.repaidDelta ?? 0)),
    installmentsPaidOnTime: Math.max(
      0,
      current.installmentsPaidOnTime + (counters?.onTimeDelta ?? 0),
    ),
    missedLoanPayments: Math.max(
      0,
      current.missedLoanPayments + (counters?.missedDelta ?? 0),
    ),
  };
}

interface CreditProductTemplate {
  readonly id: string;
  readonly bankName: string;
  readonly label: string;
  readonly requiredScore: number;
  readonly requiredTierLabel: string;
  readonly basePrincipal: number;
  readonly minPrincipal: number;
  readonly rate: number;
  readonly months: number;
}

const CREDIT_PRODUCTS: readonly CreditProductTemplate[] = [
  {
    id: "loan-coop-local",
    bankName: "Cooperativa Local",
    label: "Microcrédito de Caixa",
    requiredScore: 0,
    requiredTierLabel: "Sem Histórico",
    basePrincipal: 220_000,
    minPrincipal: 80_000,
    rate: 0.024,
    months: 12,
  },
  {
    id: "loan-regional",
    bankName: "Banco Regional",
    label: "Capital de Giro",
    requiredScore: 350,
    requiredTierLabel: "Cliente Inicial",
    basePrincipal: 900_000,
    minPrincipal: 350_000,
    rate: 0.019,
    months: 18,
  },
  {
    id: "loan-credifutebol",
    bankName: "CrediFutebol",
    label: "Capital de Elenco",
    requiredScore: 520,
    requiredTierLabel: "Bom Pagador",
    basePrincipal: 2_800_000,
    minPrincipal: 1_200_000,
    rate: 0.014,
    months: 24,
  },
  {
    id: "loan-nacional-corp",
    bankName: "Banco Nacional Corporate",
    label: "Expansão & Reformas",
    requiredScore: 680,
    requiredTierLabel: "Parceiro Preferencial",
    basePrincipal: 6_500_000,
    minPrincipal: 3_000_000,
    rate: 0.011,
    months: 30,
  },
  {
    id: "loan-global-aaa",
    bankName: "Banco Global Sport AAA",
    label: "Reestruturação Elite",
    requiredScore: 830,
    requiredTierLabel: "Crédito AAA Global",
    basePrincipal: 13_500_000,
    minPrincipal: 7_500_000,
    rate: 0.0085,
    months: 36,
  },
];

function roundLoanAmount(amount: number): number {
  if (amount < 400_000) return Math.max(80_000, Math.round(amount / 10_000) * 10_000);
  if (amount < 2_000_000) return Math.round(amount / 25_000) * 25_000;
  return Math.round(amount / 50_000) * 50_000;
}

export function evaluateBankCreditProfile(
  save: GameSave,
  clubId: string,
): BankCreditProfile {
  const club = save.world.clubs.find((c) => c.id === clubId);
  if (!club) {
    const tier = BANK_CREDIT_TIERS[0]!;
    return {
      score: 200,
      tier,
      maxActiveLoans: tier.maxActiveLoans,
      loansRepaidCount: 0,
      installmentsPaidOnTime: 0,
      missedLoanPayments: 0,
      unlockedOffers: [],
      lockedOffers: [],
    };
  }

  const natLeague = club.leagueId
    ? save.world.leagues.find((l) => l.id === club.leagueId)
    : null;
  const history = resolveClubCreditHistory(club, natLeague?.division ?? null);
  const tier = getBankCreditTier(history.score);

  // Small clubs stay humble; established clubs scale naturally with rep + score
  const repScale = Math.pow(Math.max(15, club.reputation) / 38, 1.55);
  const scoreBoost = 0.75 + (history.score / 1000) * 0.75;

  const unlockedOffers: BankLoanOffer[] = [];
  const lockedOffers: LockedBankLoanOffer[] = [];

  for (const tpl of CREDIT_PRODUCTS) {
    const principal = roundLoanAmount(
      Math.max(tpl.minPrincipal, tpl.basePrincipal * repScale * scoreBoost),
    );
    const offer: BankLoanOffer = {
      id: tpl.id,
      bankName: tpl.bankName,
      label: tpl.label,
      principal,
      monthlyInterestRate: tpl.rate,
      months: tpl.months,
      monthlyPayment: calculatePmt(principal, tpl.rate, tpl.months),
    };

    if (history.score >= tpl.requiredScore) {
      unlockedOffers.push(offer);
    } else {
      lockedOffers.push({
        ...offer,
        requiredScore: tpl.requiredScore,
        requiredTierLabel: tpl.requiredTierLabel,
      });
    }
  }

  return {
    score: history.score,
    tier,
    maxActiveLoans: tier.maxActiveLoans,
    loansRepaidCount: history.loansRepaidCount,
    installmentsPaidOnTime: history.installmentsPaidOnTime,
    missedLoanPayments: history.missedLoanPayments,
    unlockedOffers,
    lockedOffers,
  };
}

