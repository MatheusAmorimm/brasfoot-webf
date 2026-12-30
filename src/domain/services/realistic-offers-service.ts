import type { Club } from "@/domain/entities/club";
import { addDays } from "@/domain/services/seeded-rng";
import type { SponsorshipSlot } from "@/domain/types/enums";

export interface BankLoanOffer {
  readonly id: string;
  readonly bankName: string;
  readonly label: string;
  readonly principal: number;
  readonly monthlyInterestRate: number;
  readonly months: number;
  readonly monthlyPayment: number;
}

export interface SponsorOffer {
  readonly id: string;
  readonly slot: SponsorshipSlot;
  readonly sponsorName: string;
  readonly annualValue: number;
  readonly performanceBonus: number;
  readonly durationYears: number;
  readonly startDate: string;
  readonly endDate: string;
}

export function calculatePmt(
  principal: number,
  monthlyRate: number,
  months: number,
): number {
  if (monthlyRate <= 0) return Math.round(principal / Math.max(1, months));
  const factor = Math.pow(1 + monthlyRate, months);
  return Math.round((principal * monthlyRate * factor) / (factor - 1));
}

export function generateBankLoanOffers(club: Club): readonly BankLoanOffer[] {
  const scale = Math.max(1, club.reputation / 30);
  const round50k = (n: number): number => Math.round(n / 50_000) * 50_000;

  const offers: Array<{
    id: string;
    bankName: string;
    label: string;
    principal: number;
    rate: number;
    months: number;
  }> = [
    {
      id: "loan-short",
      bankName: "Banco Nacional",
      label: "Crédito Curto Prazo",
      principal: round50k(3_000_000 * scale),
      rate: 0.015,
      months: 12,
    },
    {
      id: "loan-medium",
      bankName: "CrediFutebol",
      label: "Capital de Elenco",
      principal: round50k(7_500_000 * scale),
      rate: 0.012,
      months: 24,
    },
    {
      id: "loan-long",
      bankName: "Banco Global Sport",
      label: "Reestruturação",
      principal: round50k(14_000_000 * scale),
      rate: 0.01,
      months: 36,
    },
  ];

  return offers.map((o) => ({
    id: o.id,
    bankName: o.bankName,
    label: o.label,
    principal: o.principal,
    monthlyInterestRate: o.rate,
    months: o.months,
    monthlyPayment: calculatePmt(o.principal, o.rate, o.months),
  }));
}

export const SPONSOR_SLOT_LABELS_PT: Readonly<Record<SponsorshipSlot, string>> = {
  master: "Patrocinador Master",
  sleeve: "Manga",
  back: "Costas",
  shorts: "Calção",
  naming_rights: "Naming Rights do Estádio",
};

const SLOT_CONFIG: ReadonlyArray<{
  slot: SponsorshipSlot;
  sponsorName: string;
  baseFactor: number;
  bonusFactor: number;
  durationYears: number;
}> = [
  { slot: "master", sponsorName: "Apex Global Bank", baseFactor: 1.0, bonusFactor: 0.25, durationYears: 2 },
  { slot: "sleeve", sponsorName: "VeloAir", baseFactor: 0.34, bonusFactor: 0.08, durationYears: 2 },
  { slot: "back", sponsorName: "NovaTech Cloud", baseFactor: 0.28, bonusFactor: 0.07, durationYears: 1 },
  { slot: "shorts", sponsorName: "Pulse Energy", baseFactor: 0.18, bonusFactor: 0.04, durationYears: 1 },
  { slot: "naming_rights", sponsorName: "Orion Arena", baseFactor: 0.72, bonusFactor: 0.15, durationYears: 5 },
];

export function generateSponsorOffers(
  club: Club,
  currentDate: string,
): readonly SponsorOffer[] {
  const repBase = Math.pow(Math.max(club.reputation, 20) / 40, 2.2) * 3_500_000;
  const capacityBoost = 0.85 + Math.min(club.stadiumCapacity, 85_000) / 140_000;
  const round100k = (n: number): number => Math.max(100_000, Math.round(n / 100_000) * 100_000);

  return SLOT_CONFIG.map((cfg) => {
    const annual = round100k(
      repBase * cfg.baseFactor * (cfg.slot === "naming_rights" ? capacityBoost : 1),
    );
    const bonus = round100k(annual * cfg.bonusFactor);
    return {
      id: `sp-${cfg.slot}`,
      slot: cfg.slot,
      sponsorName: cfg.sponsorName,
      annualValue: annual,
      performanceBonus: bonus,
      durationYears: cfg.durationYears,
      startDate: currentDate,
      endDate: addDays(currentDate, cfg.durationYears * 365),
    };
  });
}

