import type { Club } from "@/domain/entities/club";
import type { GameSave } from "@/domain/entities/save";
import { addDays } from "@/domain/services/seeded-rng";
import type { SponsorshipSlot, StadiumEventType } from "@/domain/types/enums";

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
  readonly profileLabel: string;
  readonly annualValue: number;
  readonly performanceBonus: number;
  readonly durationYears: number;
  readonly startDate: string;
  readonly endDate: string;
}

export interface StadiumEventPreset {
  readonly id: string;
  readonly name: string;
  readonly eventType: StadiumEventType;
  readonly revenueMultiplier: number;
  readonly pitchWear: number;
  readonly description: string;
}

export const STADIUM_EVENT_PRESETS: readonly StadiumEventPreset[] = [
  {
    id: "intl-concert",
    name: "Show Internacional",
    eventType: "concert",
    revenueMultiplier: 1.35,
    pitchWear: 16,
    description: "Mega turnê com alta bilheteria e impacto moderado no gramado.",
  },
  {
    id: "nat-concert",
    name: "Show Nacional",
    eventType: "concert",
    revenueMultiplier: 1.0,
    pitchWear: 11,
    description: "Show de artista nacional com excelente retorno.",
  },
  {
    id: "music-festival",
    name: "Festival de Música",
    eventType: "festival",
    revenueMultiplier: 1.65,
    pitchWear: 22,
    description: "Maior receita possível, porém exige cuidado extra com o gramado.",
  },
  {
    id: "esports-final",
    name: "Final de E-Sports",
    eventType: "corporate",
    revenueMultiplier: 0.9,
    pitchWear: 6,
    description: "Público jovem e palco compacto com baixo desgaste.",
  },
  {
    id: "corp-convention",
    name: "Convenção Corporativa",
    eventType: "corporate",
    revenueMultiplier: 0.65,
    pitchWear: 4,
    description: "Evento empresarial seguro e de desgaste mínimo.",
  },
  {
    id: "food-fair",
    name: "Feira Gastronômica",
    eventType: "corporate",
    revenueMultiplier: 0.55,
    pitchWear: 5,
    description: "Ativação para a torcida em fim de semana livre.",
  },
];

export function estimateStadiumEventRevenue(club: Club, preset: StadiumEventPreset): number {
  return Math.round(club.stadiumCapacity * 32 * preset.revenueMultiplier);
}

export function getSuggestedFreeEventDates(
  save: GameSave,
  clubId: string,
  count = 6,
): readonly string[] {
  const occupied = new Set<string>();
  for (const f of save.world.fixtures) {
    if (f.homeClubId === clubId) occupied.add(f.matchDate);
  }
  for (const ev of save.world.stadiumEvents) {
    if (ev.clubId === clubId) occupied.add(ev.eventDate);
  }
  const free: string[] = [];
  for (let offset = 2; offset <= 120 && free.length < count; offset++) {
    const candidate = addDays(save.currentDate, offset);
    if (!occupied.has(candidate)) {
      free.push(candidate);
      offset += 2; // space suggestions nicely
    }
  }
  return free;
}

export function getPitchRepairCost(club: Club): number {
  const damage = Math.max(0, 100 - club.pitchCondition);
  return Math.max(120_000, Math.round(120_000 + damage * 6_500));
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

  return [
    {
      id: "loan-short",
      bankName: "Banco Nacional",
      label: "Crédito Curto Prazo",
      principal: round50k(3_000_000 * scale),
      monthlyInterestRate: 0.015,
      months: 12,
    },
    {
      id: "loan-medium",
      bankName: "CrediFutebol",
      label: "Capital de Elenco",
      principal: round50k(7_500_000 * scale),
      monthlyInterestRate: 0.012,
      months: 24,
    },
    {
      id: "loan-long",
      bankName: "Banco Global Sport",
      label: "Reestruturação",
      principal: round50k(14_000_000 * scale),
      monthlyInterestRate: 0.01,
      months: 36,
    },
  ].map((o) => ({
    id: o.id,
    bankName: o.bankName,
    label: o.label,
    principal: o.principal,
    monthlyInterestRate: o.monthlyInterestRate,
    months: o.months,
    monthlyPayment: calculatePmt(o.principal, o.monthlyInterestRate, o.months),
  }));
}

export const SPONSOR_SLOT_LABELS_PT: Readonly<Record<SponsorshipSlot, string>> = {
  master: "Patrocinador Master",
  sleeve: "Manga",
  back: "Costas",
  shorts: "Calção",
  naming_rights: "Naming Rights do Estádio",
};

const SLOT_BRANDS: Readonly<Record<SponsorshipSlot, readonly [string, string, string]>> = {
  master: ["Apex Global Bank", "BetVerde Brasil", "Nexus Telecom"],
  sleeve: ["VeloAir", "LogiPrime", "Solari Energia"],
  back: ["NovaTech Cloud", "CriptoPlay", "MegaVarejo"],
  shorts: ["Pulse Energy", "BioFit Nutri", "TurboNet"],
  naming_rights: ["Orion Arena", "Vitalis Stadium", "Aurora Park"],
};

const SLOT_FACTORS: Readonly<Record<SponsorshipSlot, { base: number; bonus: number; years: number }>> = {
  master: { base: 1.0, bonus: 0.25, years: 2 },
  sleeve: { base: 0.36, bonus: 0.09, years: 2 },
  back: { base: 0.3, bonus: 0.08, years: 1 },
  shorts: { base: 0.2, bonus: 0.05, years: 1 },
  naming_rights: { base: 0.78, bonus: 0.16, years: 5 },
};

export function generateSponsorOffersBySlot(
  club: Club,
  currentDate: string,
): ReadonlyArray<{ slot: SponsorshipSlot; offers: readonly SponsorOffer[] }> {
  const repBase = Math.pow(Math.max(club.reputation, 20) / 40, 2.2) * 3_500_000;
  const capacityBoost = 0.85 + Math.min(club.stadiumCapacity, 85_000) / 140_000;
  const round100k = (n: number): number => Math.max(100_000, Math.round(n / 100_000) * 100_000);
  const slots: readonly SponsorshipSlot[] = ["master", "sleeve", "back", "shorts", "naming_rights"];

  return slots.map((slot) => {
    const cfg = SLOT_FACTORS[slot];
    const brands = SLOT_BRANDS[slot];
    const baseAnnual = repBase * cfg.base * (slot === "naming_rights" ? capacityBoost : 1);

    const offers: SponsorOffer[] = [
      {
        id: `sp-${slot}-1`,
        slot,
        sponsorName: brands[0],
        profileLabel: "Fixo Alto",
        annualValue: round100k(baseAnnual * 1.12),
        performanceBonus: round100k(baseAnnual * cfg.bonus * 0.7),
        durationYears: cfg.years,
        startDate: currentDate,
        endDate: addDays(currentDate, cfg.years * 365),
      },
      {
        id: `sp-${slot}-2`,
        slot,
        sponsorName: brands[1],
        profileLabel: "Bônus por Metas",
        annualValue: round100k(baseAnnual * 0.94),
        performanceBonus: round100k(baseAnnual * cfg.bonus * 1.7),
        durationYears: cfg.years,
        startDate: currentDate,
        endDate: addDays(currentDate, cfg.years * 365),
      },
      {
        id: `sp-${slot}-3`,
        slot,
        sponsorName: brands[2],
        profileLabel: "Longo Prazo",
        annualValue: round100k(baseAnnual * 1.03),
        performanceBonus: round100k(baseAnnual * cfg.bonus * 1.1),
        durationYears: cfg.years + 2,
        startDate: currentDate,
        endDate: addDays(currentDate, (cfg.years + 2) * 365),
      },
    ];

    return { slot, offers };
  });
}

export function generateSponsorOffers(club: Club, currentDate: string): readonly SponsorOffer[] {
  return generateSponsorOffersBySlot(club, currentDate).map((g) => g.offers[0]!);
}
