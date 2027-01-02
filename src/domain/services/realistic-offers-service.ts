import type { Club } from "@/domain/entities/club";
import type { SponsorGoal } from "@/domain/entities/economy";
import type { GameSave } from "@/domain/entities/save";
import {
  getSponsorTier,
  getStadiumTier,
  type ClubMomentumProfile,
} from "@/domain/services/club-progression-service";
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
  readonly tierLevel: 1 | 2 | 3 | 4 | 5;
  readonly tierLabel: string;
  readonly annualValue: number;
  readonly performanceBonus: number;
  readonly goal?: SponsorGoal;
  readonly durationYears: number;
  readonly startDate: string;
  readonly endDate: string;
}

export interface StadiumEventPreset {
  readonly id: string;
  readonly name: string;
  readonly eventType: StadiumEventType;
  readonly minStadiumLevel: 1 | 2 | 3 | 4 | 5;
  readonly minCapacity: number;
  readonly minAppeal: number;
  readonly revenueMultiplier: number;
  readonly pitchWear: number;
  readonly description: string;
}

export const STADIUM_EVENT_PRESETS: readonly StadiumEventPreset[] = [
  {
    id: "food-fair",
    name: "Feira Gastronômica",
    eventType: "corporate",
    minStadiumLevel: 1,
    minCapacity: 1_000,
    minAppeal: 0,
    revenueMultiplier: 0.55,
    pitchWear: 5,
    description: "Ativação comunitária para a torcida em fim de semana livre.",
  },
  {
    id: "charity-match",
    name: "Jogo Beneficente",
    eventType: "corporate",
    minStadiumLevel: 1,
    minCapacity: 1_000,
    minAppeal: 0,
    revenueMultiplier: 0.65,
    pitchWear: 8,
    description: "Amistoso festivo de ex-jogadores com bom apoio local.",
  },
  {
    id: "local-corp",
    name: "Evento Corporativo Local",
    eventType: "corporate",
    minStadiumLevel: 1,
    minCapacity: 1_000,
    minAppeal: 0,
    revenueMultiplier: 0.5,
    pitchWear: 3,
    description: "Locação segura para empresas da região com desgaste mínimo.",
  },
  {
    id: "regional-show",
    name: "Show Regional",
    eventType: "concert",
    minStadiumLevel: 2,
    minCapacity: 12_000,
    minAppeal: 20,
    revenueMultiplier: 0.85,
    pitchWear: 10,
    description: "Atração musical de médio porte para estádios regionais.",
  },
  {
    id: "biz-convention",
    name: "Convenção Empresarial",
    eventType: "corporate",
    minStadiumLevel: 2,
    minCapacity: 12_000,
    minAppeal: 25,
    revenueMultiplier: 0.78,
    pitchWear: 5,
    description: "Congresso de negócios em camarotes e gramado protegido.",
  },
  {
    id: "nat-concert",
    name: "Show Nacional",
    eventType: "concert",
    minStadiumLevel: 3,
    minCapacity: 25_000,
    minAppeal: 40,
    revenueMultiplier: 1.05,
    pitchWear: 12,
    description: "Turnê de artista consagrado com forte procura de ingressos.",
  },
  {
    id: "esports-final",
    name: "Final de E-Sports",
    eventType: "corporate",
    minStadiumLevel: 3,
    minCapacity: 25_000,
    minAppeal: 45,
    revenueMultiplier: 0.98,
    pitchWear: 6,
    description: "Grande campeonato gamer com alto engajamento jovem.",
  },
  {
    id: "intl-concert",
    name: "Show Internacional",
    eventType: "concert",
    minStadiumLevel: 4,
    minCapacity: 40_000,
    minAppeal: 58,
    revenueMultiplier: 1.38,
    pitchWear: 16,
    description: "Mega turnê internacional em arena moderna.",
  },
  {
    id: "music-festival",
    name: "Festival de Música",
    eventType: "festival",
    minStadiumLevel: 4,
    minCapacity: 40_000,
    minAppeal: 62,
    revenueMultiplier: 1.65,
    pitchWear: 22,
    description: "Vários palcos e alta receita — exige atenção ao gramado.",
  },
  {
    id: "world-mega-tour",
    name: "Mega Turnê Mundial",
    eventType: "concert",
    minStadiumLevel: 5,
    minCapacity: 55_000,
    minAppeal: 72,
    revenueMultiplier: 1.85,
    pitchWear: 18,
    description: "Evento global exclusivo para Mega Arenas de elite.",
  },
  {
    id: "global-festival",
    name: "Mega Festival Global",
    eventType: "festival",
    minStadiumLevel: 5,
    minCapacity: 55_000,
    minAppeal: 75,
    revenueMultiplier: 2.15,
    pitchWear: 25,
    description: "Maior arrecadação comercial possível do futebol mundial.",
  },
];

export function getAvailableStadiumEvents(
  club: Club,
  momentum?: ClubMomentumProfile,
): { unlocked: StadiumEventPreset[]; locked: StadiumEventPreset[] } {
  const stadiumLevel = momentum?.stadiumTier.level ?? getStadiumTier(club.stadiumCapacity).level;
  const appeal = momentum?.commercialAppeal ?? Math.round(club.reputation * 0.8);
  const unlocked: StadiumEventPreset[] = [];
  const locked: StadiumEventPreset[] = [];

  for (const preset of STADIUM_EVENT_PRESETS) {
    if (
      stadiumLevel >= preset.minStadiumLevel &&
      club.stadiumCapacity >= preset.minCapacity &&
      appeal >= preset.minAppeal
    ) {
      unlocked.push(preset);
    } else {
      locked.push(preset);
    }
  }
  return { unlocked, locked };
}

export function estimateStadiumEventRevenue(
  club: Club,
  preset: StadiumEventPreset,
  momentum?: ClubMomentumProfile,
): number {
  const mult = momentum?.offerMultiplier ?? 1.0;
  const appeal = momentum?.commercialAppeal ?? Math.round(club.reputation * 0.85);
  // Modest local events for small/low-appeal arenas; full scale for major arenas
  const perSeat =
    club.stadiumCapacity < 12_000 && appeal < 30
      ? 10
      : club.stadiumCapacity < 25_000
        ? 20
        : 32;
  return Math.max(8_000, Math.round((club.stadiumCapacity * perSeat * preset.revenueMultiplier * mult) / 1_000) * 1_000);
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
      offset += 2;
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
    { id: "loan-short", bankName: "Banco Nacional", label: "Crédito Curto Prazo", principal: round50k(3_000_000 * scale), rate: 0.015, months: 12 },
    { id: "loan-medium", bankName: "CrediFutebol", label: "Capital de Elenco", principal: round50k(7_500_000 * scale), rate: 0.012, months: 24 },
    { id: "loan-long", bankName: "Banco Global Sport", label: "Reestruturação", principal: round50k(14_000_000 * scale), rate: 0.01, months: 36 },
  ].map((o) => ({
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

const TIERED_BRANDS: Readonly<Record<1 | 2 | 3 | 4 | 5, Readonly<Record<SponsorshipSlot, readonly [string, string, string]>>>> = {
  1: {
    master: ["Padaria & Café Central", "Auto Peças Mooca", "Supermercado Bairro"],
    sleeve: ["Gráfica Rápida SP", "Água Fonte Viva", "Ótica Visão"],
    back: ["Construtora Local", "Farmácia Bem-Estar", "Casa de Tintas"],
    shorts: ["Lanchonete do Bairro", "Bicicletaria Express", "Gás & Água Express"],
    naming_rights: ["Estádio Rua Javari Parceiro", "Campo Vila Esperança", "Arena Comunitária"],
  },
  2: {
    master: ["Banco Regional Sul", "Supermercados União", "Energia do Estado"],
    sleeve: ["TransLeste Cargas", "Saúde Vida Planos", "AgroVale"],
    back: ["Rede ConstruFácil", "Telecom Interior", "Seguros Confiança"],
    shorts: ["Isotônico Max", "Lab Diagnóstico", "FiberNet Regional"],
    naming_rights: ["Arena Regional União", "Estádio AgroVale", "Parque Sol Nascente"],
  },
  3: {
    master: ["BetVerde Brasil", "Varejo Nacional", "Banco Horizonte"],
    sleeve: ["VeloAir Brasil", "LogiPrime", "Solari Energia"],
    back: ["NovaTech Cloud", "CriptoPlay", "MegaVarejo"],
    shorts: ["Pulse Energy", "BioFit Nutri", "TurboNet"],
    naming_rights: ["Arena Horizonte", "Estádio Solari", "VeloAir Park"],
  },
  4: {
    master: ["Apex Continental Bank", "Nexus Telecom", "PrimeBet Global"],
    sleeve: ["EuroWings Airlines", "AeroCargo Intl", "Kinetix Motors"],
    back: ["Quantum Data", "VerdeTech Global", "Strata Pay"],
    shorts: ["HyperFuel Drink", "FlexWear Pro", "Orbit Fiber"],
    naming_rights: ["Orion Arena", "Vitalis Stadium", "Nexus Park"],
  },
  5: {
    master: ["Emirates Horizon", "GlobalApex Financial", "Zenith Energy Corp"],
    sleeve: ["Skyline World Air", "Titan Robotics", "Aether Mobility"],
    back: ["NovaCloud Worldwide", "OmniPay Global", "Solaris Quantum"],
    shorts: ["Vortex Performance", "Chronos Luxury", "UltraStream"],
    naming_rights: ["Zenith World Arena", "Apex Global Stadium", "Aurora Mega Dome"],
  },
};

const SLOT_FACTORS: Readonly<Record<SponsorshipSlot, { base: number; bonus: number; years: number }>> = {
  master: { base: 1.0, bonus: 0.25, years: 2 },
  sleeve: { base: 0.36, bonus: 0.09, years: 2 },
  back: { base: 0.3, bonus: 0.08, years: 1 },
  shorts: { base: 0.2, bonus: 0.05, years: 1 },
  naming_rights: { base: 0.82, bonus: 0.16, years: 5 },
};

function buildSponsorGoal(
  club: Club,
  tierLevel: 1 | 2 | 3 | 4 | 5,
  slot: SponsorshipSlot,
  profileIndex: 0 | 1 | 2,
): SponsorGoal {
  const isStateOnly = club.leagueId === null;

  if (slot === "naming_rights") {
    const winsTarget = tierLevel >= 4 ? 10 : tierLevel >= 3 ? 8 : 6;
    return {
      type: "home_wins",
      title: `Vencer ${winsTarget} jogos em casa`,
      description: `A marca quer visibilidade com estádio cheio: conquiste pelo menos ${winsTarget} vitórias como mandante na temporada.`,
      targetValue: winsTarget,
    };
  }

  if (profileIndex === 0) {
    // Fixo Alto -> attainable goal
    if (isStateOnly) {
      return {
        type: "avoid_relegation",
        title: "Permanecer na divisão estadual",
        description: "Mantenha o clube fora da zona de rebaixamento até o fim do campeonato estadual.",
      };
    }
    if (tierLevel >= 4) {
      return {
        type: "top_four",
        title: "Terminar no G-4",
        description: "Garanta vaga entre os 4 primeiros colocados para ativar o bônus contratual.",
      };
    }
    return {
      type: "top_half",
      title: "Metade superior da tabela",
      description: "Encerre a temporada na metade de cima da classificação da liga principal.",
    };
  }

  if (profileIndex === 1) {
    // Bônus por Metas -> ambitious goal with bigger payout
    if (isStateOnly) {
      return {
        type: "qualify_knockout",
        title: "Classificar-se às eliminatórias",
        description: "Avance ao mata-mata do estadual (buscando vaga na Série D) para receber o bônus máximo.",
      };
    }
    if (tierLevel >= 4) {
      return {
        type: "win_title",
        title: "Conquistar o título da temporada",
        description: "Levante a taça da competição principal ou copa para destravar a premiação integral.",
      };
    }
    return {
      type: "top_four",
      title: "Alcançar o G-4 / Acesso",
      description: "Termine entre os 4 primeiros da liga para liberar o bônus elevado por desempenho.",
    };
  }

  // Longo Prazo -> attacking/consistent season milestone
  const goalsTarget = tierLevel >= 4 ? 50 : tierLevel >= 3 ? 38 : tierLevel === 2 ? 28 : 18;
  return {
    type: "goals_scored",
    title: `Marcar ${goalsTarget} gols na temporada`,
    description: `Mantenha futebol ofensivo e alcance ao menos ${goalsTarget} gols somados para ativar o bônus anual.`,
    targetValue: goalsTarget,
  };
}

export function generateSponsorOffersBySlot(
  club: Club,
  currentDate: string,
  momentum?: ClubMomentumProfile,
): ReadonlyArray<{ slot: SponsorshipSlot; offers: readonly SponsorOffer[] }> {
  const appeal = momentum?.commercialAppeal ?? clampFallbackAppeal(club);
  const tier = momentum?.sponsorTier ?? getSponsorTier(appeal);
  const stadiumTier = momentum?.stadiumTier ?? getStadiumTier(club.stadiumCapacity);
  const momentumMult = momentum?.offerMultiplier ?? 1.0;

  // Humble realistic curve for small clubs (Tier 1 ~R$ 15k-95k), strong scaling for elite
  const appealBase =
    appeal < 30
      ? Math.pow(Math.max(appeal, 10) / 30, 1.8) * 75_000 * momentumMult
      : Math.pow(appeal / 36, 2.3) * 2_800_000 * momentumMult;
  const stadiumBoost = 0.72 + stadiumTier.level * 0.14 + Math.min(club.stadiumCapacity, 90_000) / 180_000;
  const roundOffer = (n: number): number => {
    if (n < 250_000) return Math.max(15_000, Math.round(n / 5_000) * 5_000);
    return Math.round(n / 50_000) * 50_000;
  };
  const slots: readonly SponsorshipSlot[] = ["master", "sleeve", "back", "shorts", "naming_rights"];
  const brandPool = TIERED_BRANDS[tier.level];

  return slots.map((slot) => {
    const cfg = SLOT_FACTORS[slot];
    const brands = brandPool[slot];
    const baseAnnual = appealBase * cfg.base * (slot === "naming_rights" ? stadiumBoost : 1);

    const offers: SponsorOffer[] = [
      {
        id: `sp-${slot}-t${tier.level}-1`,
        slot,
        sponsorName: brands[0],
        profileLabel: "Fixo Alto",
        tierLevel: tier.level,
        tierLabel: tier.label,
        annualValue: roundOffer(baseAnnual * 1.12),
        performanceBonus: roundOffer(baseAnnual * cfg.bonus * 0.7),
        goal: buildSponsorGoal(club, tier.level, slot, 0),
        durationYears: cfg.years,
        startDate: currentDate,
        endDate: addDays(currentDate, cfg.years * 365),
      },
      {
        id: `sp-${slot}-t${tier.level}-2`,
        slot,
        sponsorName: brands[1],
        profileLabel: "Bônus por Metas",
        tierLevel: tier.level,
        tierLabel: tier.label,
        annualValue: roundOffer(baseAnnual * 0.94),
        performanceBonus: roundOffer(baseAnnual * cfg.bonus * 1.75),
        goal: buildSponsorGoal(club, tier.level, slot, 1),
        durationYears: cfg.years,
        startDate: currentDate,
        endDate: addDays(currentDate, cfg.years * 365),
      },
      {
        id: `sp-${slot}-t${tier.level}-3`,
        slot,
        sponsorName: brands[2],
        profileLabel: "Longo Prazo",
        tierLevel: tier.level,
        tierLabel: tier.label,
        annualValue: roundOffer(baseAnnual * 1.04),
        performanceBonus: roundOffer(baseAnnual * cfg.bonus * 1.1),
        goal: buildSponsorGoal(club, tier.level, slot, 2),
        durationYears: cfg.years + 2,
        startDate: currentDate,
        endDate: addDays(currentDate, (cfg.years + 2) * 365),
      },
    ];

    return { slot, offers };
  });
}

function clampFallbackAppeal(club: Club): number {
  return Math.max(1, Math.min(100, Math.round(club.reputation * 0.85)));
}

export function generateSponsorOffers(club: Club, currentDate: string): readonly SponsorOffer[] {
  return generateSponsorOffersBySlot(club, currentDate).map((g) => g.offers[0]!);
}
