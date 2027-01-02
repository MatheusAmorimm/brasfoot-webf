import type {
  StadiumContractorTier,
  StadiumMaterialTier,
  StadiumPitchType,
  StadiumProfile,
} from "@/domain/entities/club";

export const UI_MAX_STADIUM_CAPACITY = 90_000;
export const UI_MAX_STADIUM_SHOPS = 40;
export const UI_MAX_STADIUM_VIP_BOXES = 40;

export interface UiTemporaryVenueOffer {
  readonly venueId: string;
  readonly venueName: string;
  readonly ownerClubName: string;
  readonly capacity: number;
  readonly matchFee: number;
  readonly gateSharePercent: number;
  readonly tierLabel: string;
}

export interface UiContractorSpec {
  readonly id: string;
  readonly name: string;
  readonly tier: StadiumContractorTier;
  readonly costMultiplier: number;
  readonly durationMultiplier: number;
  readonly note: string;
}

export const UI_STADIUM_CONTRACTORS: readonly UiContractorSpec[] = [
  {
    id: "econ-obras",
    name: "Construtora Populares & Obras",
    tier: "economic",
    costMultiplier: 0.82,
    durationMultiplier: 1.35,
    note: "-18% custo · +35% prazo",
  },
  {
    id: "padrao-engenharia",
    name: "Aliança Engenharia Esportiva",
    tier: "standard",
    costMultiplier: 1.0,
    durationMultiplier: 1.0,
    note: "Padrão equilibrado",
  },
  {
    id: "premium-arenas",
    name: "Vanguard Arenas International",
    tier: "premium",
    costMultiplier: 1.28,
    durationMultiplier: 0.7,
    note: "+28% custo · -30% prazo",
  },
];

export interface UiPitchSpec {
  readonly id: StadiumPitchType;
  readonly rank: number;
  readonly label: string;
  readonly cost: number;
  readonly durationDays: number;
  readonly description: string;
}

export const UI_PITCH_OPTIONS: readonly UiPitchSpec[] = [
  {
    id: "natural_basic",
    rank: 0,
    label: "Natural Simples",
    cost: 0,
    durationDays: 0,
    description: "Grama comum com drenagem básica.",
  },
  {
    id: "natural_pro",
    rank: 1,
    label: "Natural Profissional",
    cost: 850_000,
    durationDays: 21,
    description: "-22% desgaste por jogo.",
  },
  {
    id: "hybrid_fifa",
    rank: 2,
    label: "Híbrido FIFA",
    cost: 2_800_000,
    durationDays: 38,
    description: "-45% desgaste por jogo.",
  },
  {
    id: "heated_hybrid",
    rank: 3,
    label: "Híbrido Climatizado",
    cost: 6_500_000,
    durationDays: 55,
    description: "-65% desgaste · elite.",
  },
];

export interface UiMaterialSpec {
  readonly id: StadiumMaterialTier;
  readonly rank: number;
  readonly label: string;
  readonly cost: number;
  readonly durationDays: number;
  readonly spendPerFanBonus: number;
  readonly description: string;
}

export const UI_MATERIAL_OPTIONS: readonly UiMaterialSpec[] = [
  {
    id: "concrete_basic",
    rank: 0,
    label: "Concreto Tradicional",
    cost: 0,
    durationDays: 0,
    spendPerFanBonus: 0,
    description: "Arquibancada simples descoberta.",
  },
  {
    id: "precast_modern",
    rank: 1,
    label: "Pré-Moldado Moderno",
    cost: 3_500_000,
    durationDays: 35,
    spendPerFanBonus: 3,
    description: "+4% público · +8% ingresso.",
  },
  {
    id: "steel_covered",
    rank: 2,
    label: "Metálica Coberta",
    cost: 11_000_000,
    durationDays: 60,
    spendPerFanBonus: 7,
    description: "+8% público · +18% ingresso.",
  },
  {
    id: "smart_arena",
    rank: 3,
    label: "Arena Inteligente",
    cost: 28_000_000,
    durationDays: 90,
    spendPerFanBonus: 14,
    description: "+13% público · +32% ingresso.",
  },
];

export function estimateUiStadiumQuote(params: {
  readonly currentCapacity: number;
  readonly reputation: number;
  readonly profile: StadiumProfile;
  readonly contractorId: string;
  readonly addSeats: number;
  readonly addShops: number;
  readonly addVipBoxes: number;
  readonly targetPitchType: StadiumPitchType;
  readonly targetMaterialTier: StadiumMaterialTier;
}): {
  readonly totalCost: number;
  readonly durationDays: number;
  readonly requiresRelocation: boolean;
  readonly extraMatchRevenue: number;
  readonly seatsCost: number;
  readonly shopsCost: number;
  readonly vipCost: number;
  readonly pitchCost: number;
  readonly materialCost: number;
  readonly valid: boolean;
} {
  const contractor =
    UI_STADIUM_CONTRACTORS.find((c) => c.id === params.contractorId) ?? UI_STADIUM_CONTRACTORS[1]!;
  const curPitch =
    UI_PITCH_OPTIONS.find((p) => p.id === params.profile.pitchType) ?? UI_PITCH_OPTIONS[0]!;
  const tgtPitch =
    UI_PITCH_OPTIONS.find((p) => p.id === params.targetPitchType) ?? curPitch;
  const curMat =
    UI_MATERIAL_OPTIONS.find((m) => m.id === params.profile.materialTier) ?? UI_MATERIAL_OPTIONS[0]!;
  const tgtMat =
    UI_MATERIAL_OPTIONS.find((m) => m.id === params.targetMaterialTier) ?? curMat;

  const finalSeatsAdded = Math.min(
    Math.max(0, params.addSeats),
    Math.max(0, UI_MAX_STADIUM_CAPACITY - params.currentCapacity),
  );
  const finalShopsAdded = Math.min(
    Math.max(0, params.addShops),
    Math.max(0, UI_MAX_STADIUM_SHOPS - params.profile.foodShopsCount),
  );
  const finalVipAdded = Math.min(
    Math.max(0, params.addVipBoxes),
    Math.max(0, UI_MAX_STADIUM_VIP_BOXES - params.profile.vipBoxesCount),
  );

  const upgradingPitch = tgtPitch.rank > curPitch.rank;
  const upgradingMat = tgtMat.rank > curMat.rank;

  const seatsCost = finalSeatsAdded * (1_150 + curMat.rank * 280);
  const shopsCost = finalShopsAdded * 420_000;
  const vipCost = finalVipAdded * 950_000;
  const pitchCost = upgradingPitch ? tgtPitch.cost : 0;
  const materialCost = upgradingMat ? tgtMat.cost : 0;
  const subtotal = seatsCost + shopsCost + vipCost + pitchCost + materialCost;
  const totalCost = Math.round((subtotal * contractor.costMultiplier) / 10_000) * 10_000;

  const rawDays =
    (finalSeatsAdded > 0 ? 18 + Math.round(finalSeatsAdded / 240) : 0) +
    finalShopsAdded * 4 +
    finalVipAdded * 6 +
    (upgradingPitch ? tgtPitch.durationDays : 0) +
    (upgradingMat ? tgtMat.durationDays : 0);

  const durationDays =
    subtotal <= 0
      ? 0
      : Math.max(14, Math.min(240, Math.round(rawDays * contractor.durationMultiplier)));

  const requiresRelocation =
    finalSeatsAdded > 0 || upgradingPitch || upgradingMat || finalShopsAdded + finalVipAdded > 3;

  const finalCap = params.currentCapacity + finalSeatsAdded;
  const finalShops = params.profile.foodShopsCount + finalShopsAdded;
  const nextComm = Math.min(
    0.25,
    params.profile.shopCommissionRate + (finalShopsAdded >= 4 ? 0.02 : 0),
  );

  const curAtt = Math.round(params.currentCapacity * 0.65);
  const curShop =
    curAtt *
    (22 + curMat.spendPerFanBonus) *
    Math.min(1.8, 0.35 + params.profile.foodShopsCount * 0.08) *
    params.profile.shopCommissionRate;
  const nextAtt = Math.round(finalCap * 0.65);
  const nextShop =
    nextAtt *
    (22 + tgtMat.spendPerFanBonus) *
    Math.min(1.8, 0.35 + finalShops * 0.08) *
    nextComm;
  const ticketVal = Math.max(20, Math.round(25 + params.reputation * 0.95));
  const extraMatchRevenue = Math.max(
    0,
    Math.round(nextShop - curShop + finalVipAdded * ticketVal * 18),
  );

  return {
    totalCost,
    durationDays,
    requiresRelocation,
    extraMatchRevenue,
    seatsCost,
    shopsCost,
    vipCost,
    pitchCost,
    materialCost,
    valid: subtotal > 0,
  };
}
