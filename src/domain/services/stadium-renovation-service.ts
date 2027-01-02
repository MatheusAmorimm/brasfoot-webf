import type { NewsHeadline } from "@/domain/entities/award";
import type {
  Club,
  StadiumContractorTier,
  StadiumMaterialTier,
  StadiumPitchType,
  StadiumProfile,
  StadiumProject,
} from "@/domain/entities/club";
import type { ManagerEmail } from "@/domain/entities/inbox";
import type { GameSave } from "@/domain/entities/save";
import { addDays, clamp, parseIsoDate, type SeededRng } from "@/domain/services/seeded-rng";

export const MAX_STADIUM_CAPACITY_RENOVATION = 90_000;
export const MAX_STADIUM_SHOPS = 40;
export const MAX_STADIUM_VIP_BOXES = 40;

export interface StadiumContractorOption {
  readonly id: string;
  readonly name: string;
  readonly tier: StadiumContractorTier;
  readonly costMultiplier: number;
  readonly durationMultiplier: number;
  readonly reputationNote: string;
}

export const STADIUM_CONTRACTORS: readonly StadiumContractorOption[] = [
  {
    id: "econ-obras",
    name: "Construtora Populares & Obras",
    tier: "economic",
    costMultiplier: 0.82,
    durationMultiplier: 1.35,
    reputationNote: "Mais barata (-18% custo), porém prazo mais longo (+35%).",
  },
  {
    id: "padrao-engenharia",
    name: "Aliança Engenharia Esportiva",
    tier: "standard",
    costMultiplier: 1.0,
    durationMultiplier: 1.0,
    reputationNote: "Equilíbrio entre orçamento e prazo de entrega.",
  },
  {
    id: "premium-arenas",
    name: "Vanguard Arenas International",
    tier: "premium",
    costMultiplier: 1.28,
    durationMultiplier: 0.7,
    reputationNote: "Entrega acelerada (-30% prazo), custo premium (+28%).",
  },
];

export interface PitchTypeSpec {
  readonly id: StadiumPitchType;
  readonly rank: number;
  readonly label: string;
  readonly cost: number;
  readonly durationDays: number;
  readonly wearMultiplier: number;
  readonly description: string;
}

export const PITCH_TYPE_CATALOG: readonly PitchTypeSpec[] = [
  {
    id: "natural_basic",
    rank: 0,
    label: "Natural Simples",
    cost: 0,
    durationDays: 0,
    wearMultiplier: 1.0,
    description: "Grama comum com drenagem básica.",
  },
  {
    id: "natural_pro",
    rank: 1,
    label: "Natural Profissional",
    cost: 850_000,
    durationDays: 21,
    wearMultiplier: 0.78,
    description: "Corte de precisão e drenagem reforçada (-22% desgaste).",
  },
  {
    id: "hybrid_fifa",
    rank: 2,
    label: "Híbrido Padrão FIFA",
    cost: 2_800_000,
    durationDays: 38,
    wearMultiplier: 0.55,
    description: "Fibras sintéticas + grama natural (-45% desgaste).",
  },
  {
    id: "heated_hybrid",
    rank: 3,
    label: "Híbrido Climatizado Elite",
    cost: 6_500_000,
    durationDays: 55,
    wearMultiplier: 0.35,
    description: "Controle térmico e drenagem a vácuo (-65% desgaste).",
  },
];

export interface MaterialTierSpec {
  readonly id: StadiumMaterialTier;
  readonly rank: number;
  readonly label: string;
  readonly cost: number;
  readonly durationDays: number;
  readonly occupancyBonus: number;
  readonly spendPerFanBonus: number;
  readonly ticketBonusMultiplier: number;
  readonly description: string;
}

export const MATERIAL_TIER_CATALOG: readonly MaterialTierSpec[] = [
  {
    id: "concrete_basic",
    rank: 0,
    label: "Concreto Tradicional",
    cost: 0,
    durationDays: 0,
    occupancyBonus: 0,
    spendPerFanBonus: 0,
    ticketBonusMultiplier: 1.0,
    description: "Arquibancada descoberta em concreto simples.",
  },
  {
    id: "precast_modern",
    rank: 1,
    label: "Pré-Moldado Moderno",
    cost: 3_500_000,
    durationDays: 35,
    occupancyBonus: 0.04,
    spendPerFanBonus: 3,
    ticketBonusMultiplier: 1.08,
    description: "Assentos numerados, banheiros e acessos amplos (+4% público).",
  },
  {
    id: "steel_covered",
    rank: 2,
    label: "Estrutura Metálica Coberta",
    cost: 11_000_000,
    durationDays: 60,
    occupancyBonus: 0.08,
    spendPerFanBonus: 7,
    ticketBonusMultiplier: 1.18,
    description: "Cobertura total e acústica de caldeirão (+8% público, +18% ingresso).",
  },
  {
    id: "smart_arena",
    rank: 3,
    label: "Arena Inteligente 5 Estrelas",
    cost: 28_000_000,
    durationDays: 90,
    occupancyBonus: 0.13,
    spendPerFanBonus: 14,
    ticketBonusMultiplier: 1.32,
    description: "Telões 360°, fachada LED, Wi-Fi e hospitalidade elite.",
  },
];

export interface StadiumRenovationRequest {
  readonly contractorId: string;
  readonly addSeats: number;
  readonly addShops: number;
  readonly addVipBoxes: number;
  readonly targetPitchType?: StadiumPitchType;
  readonly targetMaterialTier?: StadiumMaterialTier;
}

export interface StadiumProjectQuote {
  readonly valid: boolean;
  readonly error?: string;
  readonly contractor: StadiumContractorOption;
  readonly seatsCost: number;
  readonly shopsCost: number;
  readonly vipCost: number;
  readonly pitchCost: number;
  readonly materialCost: number;
  readonly subtotal: number;
  readonly totalCost: number;
  readonly durationDays: number;
  readonly completionDate: string;
  readonly requiresRelocation: boolean;
  readonly finalCapacity: number;
  readonly finalShopsCount: number;
  readonly finalVipBoxesCount: number;
  readonly estimatedExtraMatchRevenue: number;
}

export interface TemporaryVenueOffer {
  readonly venueId: string;
  readonly venueName: string;
  readonly ownerClubName: string;
  readonly capacity: number;
  readonly matchFee: number;
  readonly gateSharePercent: number;
  readonly tierLabel: string;
}

export interface HomeMatchStadiumFinances {
  readonly effectiveStadiumName: string;
  readonly effectiveCapacity: number;
  readonly isUsingTemporaryVenue: boolean;
  readonly netMatchRevenue: number;
  readonly shopCommissionRevenue: number;
  readonly vipRevenue: number;
  readonly leaseCost: number;
  readonly pitchWearMultiplier: number;
  readonly occupancyMultiplier: number;
  readonly ticketMultiplier: number;
}

export function getPitchSpec(pitchType: StadiumPitchType): PitchTypeSpec {
  return PITCH_TYPE_CATALOG.find((p) => p.id === pitchType) ?? PITCH_TYPE_CATALOG[0]!;
}

export function getMaterialSpec(tier: StadiumMaterialTier): MaterialTierSpec {
  return MATERIAL_TIER_CATALOG.find((m) => m.id === tier) ?? MATERIAL_TIER_CATALOG[0]!;
}

export function getEffectiveStadiumProfile(club: Club): StadiumProfile {
  if (club.stadiumProfile) return club.stadiumProfile;

  const pitchType: StadiumPitchType =
    club.reputation >= 88
      ? "heated_hybrid"
      : club.reputation >= 74
        ? "hybrid_fifa"
        : club.reputation >= 52
          ? "natural_pro"
          : "natural_basic";

  const materialTier: StadiumMaterialTier =
    club.stadiumCapacity >= 55_000 && club.reputation >= 82
      ? "smart_arena"
      : club.stadiumCapacity >= 30_000 && club.reputation >= 66
        ? "steel_covered"
        : club.stadiumCapacity >= 12_000
          ? "precast_modern"
          : "concrete_basic";

  const foodShopsCount = clamp(Math.round(club.stadiumCapacity / 3_500), 1, 24);
  const vipBoxesCount = clamp(Math.round((club.stadiumCapacity * club.reputation) / 300_000), 0, 20);
  const shopCommissionRate = clamp(0.12 + Math.floor(club.reputation / 30) * 0.02, 0.12, 0.18);

  return {
    pitchType,
    materialTier,
    foodShopsCount,
    shopCommissionRate,
    vipBoxesCount,
    activeProject: null,
    temporaryLease: null,
  };
}

export function quoteStadiumProject(
  club: Club,
  request: StadiumRenovationRequest,
  currentDate: string,
): StadiumProjectQuote {
  const contractor =
    STADIUM_CONTRACTORS.find((c) => c.id === request.contractorId) ?? STADIUM_CONTRACTORS[1]!;
  const profile = getEffectiveStadiumProfile(club);

  const safeSeats = Math.max(0, Math.floor(request.addSeats));
  const safeShops = Math.max(0, Math.floor(request.addShops));
  const safeVip = Math.max(0, Math.floor(request.addVipBoxes));

  const maxSeatsPossible = Math.max(0, MAX_STADIUM_CAPACITY_RENOVATION - club.stadiumCapacity);
  const finalSeatsAdded = Math.min(safeSeats, maxSeatsPossible);
  const finalShopsAdded = Math.min(safeShops, Math.max(0, MAX_STADIUM_SHOPS - profile.foodShopsCount));
  const finalVipAdded = Math.min(safeVip, Math.max(0, MAX_STADIUM_VIP_BOXES - profile.vipBoxesCount));

  const currentPitch = getPitchSpec(profile.pitchType);
  const targetPitch = request.targetPitchType ? getPitchSpec(request.targetPitchType) : currentPitch;
  const upgradingPitch = targetPitch.rank > currentPitch.rank;

  const currentMaterial = getMaterialSpec(profile.materialTier);
  const targetMaterial = request.targetMaterialTier
    ? getMaterialSpec(request.targetMaterialTier)
    : currentMaterial;
  const upgradingMaterial = targetMaterial.rank > currentMaterial.rank;

  const seatsCostPerSeat = 1_150 + currentMaterial.rank * 280;
  const seatsCost = finalSeatsAdded * seatsCostPerSeat;
  const shopsCost = finalShopsAdded * 420_000;
  const vipCost = finalVipAdded * 950_000;
  const pitchCost = upgradingPitch ? targetPitch.cost : 0;
  const materialCost = upgradingMaterial ? targetMaterial.cost : 0;

  const subtotal = seatsCost + shopsCost + vipCost + pitchCost + materialCost;
  const totalCost = Math.round((subtotal * contractor.costMultiplier) / 10_000) * 10_000;

  const rawDays =
    (finalSeatsAdded > 0 ? 18 + Math.round(finalSeatsAdded / 240) : 0) +
    finalShopsAdded * 4 +
    finalVipAdded * 6 +
    (upgradingPitch ? targetPitch.durationDays : 0) +
    (upgradingMaterial ? targetMaterial.durationDays : 0);

  const durationDays =
    subtotal <= 0 ? 0 : clamp(Math.round(rawDays * contractor.durationMultiplier), 14, 240);
  const completionDate = durationDays > 0 ? addDays(currentDate, durationDays) : currentDate;

  // Light kiosk/VIP additions (<= 3 total) do not close the stadium
  const requiresRelocation =
    finalSeatsAdded > 0 ||
    upgradingPitch ||
    upgradingMaterial ||
    finalShopsAdded + finalVipAdded > 3;

  const finalCapacity = club.stadiumCapacity + finalSeatsAdded;
  const finalShopsCount = profile.foodShopsCount + finalShopsAdded;
  const finalVipBoxesCount = profile.vipBoxesCount + finalVipAdded;
  const nextCommissionRate = Math.min(0.25, profile.shopCommissionRate + (finalShopsAdded >= 4 ? 0.02 : 0));

  const estAttendance = Math.round(finalCapacity * 0.65);
  const avgSpendPerFan = 22 + targetMaterial.spendPerFanBonus;
  const estShopRev = Math.round(
    estAttendance * avgSpendPerFan * Math.min(1.8, 0.35 + finalShopsCount * 0.08) * nextCommissionRate,
  );
  const curAttendance = Math.round(club.stadiumCapacity * 0.65);
  const curSpendPerFan = 22 + currentMaterial.spendPerFanBonus;
  const curShopRev = Math.round(
    curAttendance *
      curSpendPerFan *
      Math.min(1.8, 0.35 + profile.foodShopsCount * 0.08) *
      profile.shopCommissionRate,
  );
  const ticketValue = Math.max(20, Math.round(25 + club.reputation * 0.95));
  const extraVipRev = finalVipAdded * ticketValue * 18;
  const estimatedExtraMatchRevenue = Math.max(0, estShopRev - curShopRev + extraVipRev);

  if (subtotal <= 0) {
    return {
      valid: false,
      error: "Selecione ao menos uma melhoria para orçar a obra.",
      contractor,
      seatsCost,
      shopsCost,
      vipCost,
      pitchCost,
      materialCost,
      subtotal,
      totalCost,
      durationDays,
      completionDate,
      requiresRelocation,
      finalCapacity,
      finalShopsCount,
      finalVipBoxesCount,
      estimatedExtraMatchRevenue,
    };
  }

  return {
    valid: true,
    contractor,
    seatsCost,
    shopsCost,
    vipCost,
    pitchCost,
    materialCost,
    subtotal,
    totalCost,
    durationDays,
    completionDate,
    requiresRelocation,
    finalCapacity,
    finalShopsCount,
    finalVipBoxesCount,
    estimatedExtraMatchRevenue,
  };
}

export function generateTemporaryVenueOffers(
  save: GameSave,
  club: Club,
): TemporaryVenueOffer[] {
  const sameRegionClubs = save.world.clubs
    .filter((c) => c.id !== club.id && c.regionId === club.regionId)
    .sort((a, b) => {
      const aState = a.stateCode && a.stateCode === club.stateCode ? 0 : 1;
      const bState = b.stateCode && b.stateCode === club.stateCode ? 0 : 1;
      if (aState !== bState) return aState - bState;
      return b.stadiumCapacity - a.stadiumCapacity;
    });

  const offers: TemporaryVenueOffer[] = [
    {
      venueId: "municipal-fallback",
      venueName: "Estádio Municipal da Cidade",
      ownerClubName: "Prefeitura",
      capacity: Math.max(4_500, Math.min(8_000, Math.round(club.stadiumCapacity * 0.85))),
      matchFee: Math.max(15_000, Math.round(12_000 + club.reputation * 450)),
      gateSharePercent: 10,
      tierLabel: "Econômico",
    },
  ];

  // Pick up to 3 varied real stadiums from the same state/region
  const targets = [
    sameRegionClubs.find((c) => c.stadiumCapacity >= 10_000 && c.stadiumCapacity < 25_000),
    sameRegionClubs.find((c) => c.stadiumCapacity >= 25_000 && c.stadiumCapacity < 45_000),
    sameRegionClubs.find((c) => c.stadiumCapacity >= 45_000),
  ];

  const seen = new Set<string>();
  for (const candidate of targets) {
    if (!candidate || seen.has(candidate.id)) continue;
    seen.add(candidate.id);
    const cap = candidate.stadiumCapacity;
    const tierLabel = cap >= 45_000 ? "Grande Arena" : cap >= 25_000 ? "Intermediário" : "Regional";
    const matchFee = Math.round(25_000 + cap * 3.8);
    const gateSharePercent = cap >= 45_000 ? 22 : cap >= 25_000 ? 18 : 14;
    offers.push({
      venueId: `club-venue:${candidate.id}`,
      venueName: candidate.stadiumNamingRights ?? candidate.stadiumName,
      ownerClubName: candidate.name,
      capacity: cap,
      matchFee,
      gateSharePercent,
      tierLabel,
    });
  }

  return offers;
}

export function calculateHomeMatchStadiumFinances(
  club: Club,
  attendance: number,
  baseGateRevenue: number,
  ticketPrice: number,
): HomeMatchStadiumFinances {
  const profile = getEffectiveStadiumProfile(club);
  const pitchSpec = getPitchSpec(profile.pitchType);
  const materialSpec = getMaterialSpec(profile.materialTier);
  const isRelocated = Boolean(profile.activeProject?.requiresRelocation);

  if (isRelocated) {
    const lease = profile.temporaryLease;
    const effectiveStadiumName = lease
      ? `${lease.venueName} (Alugado)`
      : "Estádio Municipal (Temporário)";
    const effectiveCapacity = lease?.capacity ?? 5_000;
    const matchFee = lease?.matchFee ?? 28_000;
    const gateSharePercent = lease?.gateSharePercent ?? 18;
    const leaseCost = matchFee + Math.round((baseGateRevenue * gateSharePercent) / 100);
    const netMatchRevenue = Math.max(0, baseGateRevenue - leaseCost);
    return {
      effectiveStadiumName,
      effectiveCapacity,
      isUsingTemporaryVenue: true,
      netMatchRevenue,
      shopCommissionRevenue: 0,
      vipRevenue: 0,
      leaseCost,
      pitchWearMultiplier: 0.25,
      occupancyMultiplier: 0.9,
      ticketMultiplier: 1.0,
    };
  }

  const avgSpendPerFan = 22 + materialSpec.spendPerFanBonus;
  const shopFactor = Math.min(1.8, 0.35 + profile.foodShopsCount * 0.08);
  const shopCommissionRevenue = Math.round(
    attendance * avgSpendPerFan * shopFactor * profile.shopCommissionRate,
  );
  const vipRevenue = Math.round(profile.vipBoxesCount * ticketPrice * 18);
  const netMatchRevenue = baseGateRevenue + shopCommissionRevenue + vipRevenue;

  return {
    effectiveStadiumName: club.stadiumNamingRights ?? club.stadiumName,
    effectiveCapacity: club.stadiumCapacity,
    isUsingTemporaryVenue: false,
    netMatchRevenue,
    shopCommissionRevenue,
    vipRevenue,
    leaseCost: 0,
    pitchWearMultiplier: pitchSpec.wearMultiplier,
    occupancyMultiplier: 1 + materialSpec.occupancyBonus,
    ticketMultiplier: materialSpec.ticketBonusMultiplier,
  };
}

export function buildProjectTitle(project: {
  readonly targetSeatsAdded: number;
  readonly targetShopsAdded: number;
  readonly targetVipBoxesAdded: number;
  readonly targetPitchType?: StadiumPitchType;
  readonly targetMaterialTier?: StadiumMaterialTier;
}): string {
  const parts: string[] = [];
  if (project.targetSeatsAdded > 0) {
    parts.push(`+${project.targetSeatsAdded.toLocaleString("pt-BR")} lugares`);
  }
  if (project.targetShopsAdded > 0) parts.push(`+${project.targetShopsAdded} lojas`);
  if (project.targetVipBoxesAdded > 0) parts.push(`+${project.targetVipBoxesAdded} camarotes`);
  if (project.targetPitchType) parts.push(getPitchSpec(project.targetPitchType).label);
  if (project.targetMaterialTier) parts.push(getMaterialSpec(project.targetMaterialTier).label);
  return parts.length > 0 ? parts.join(" · ") : "Reforma do Estádio";
}

export function getActiveProjectProgress(
  project: StadiumProject,
  currentDate: string,
): { readonly percent: number; readonly daysRemaining: number } {
  const startMs = Date.parse(`${project.startDate}T00:00:00Z`);
  const endMs = Date.parse(`${project.completionDate}T00:00:00Z`);
  const nowMs = Date.parse(`${currentDate}T00:00:00Z`);
  if (Number.isNaN(startMs) || Number.isNaN(endMs) || Number.isNaN(nowMs)) {
    return { percent: 0, daysRemaining: project.durationDays };
  }
  const total = Math.max(1, endMs - startMs);
  const elapsed = Math.max(0, Math.min(total, nowMs - startMs));
  const daysRemaining = Math.max(0, Math.ceil((endMs - nowMs) / 86_400_000));
  return {
    percent: Math.round((elapsed / total) * 100),
    daysRemaining,
  };
}

export function processStadiumConstructionProgress(
  currentDate: string,
  clubs: readonly Club[],
  userClubId: string | null,
  rng: SeededRng,
): {
  readonly clubs: Club[];
  readonly news: NewsHeadline[];
  readonly emails: ManagerEmail[];
} {
  const news: NewsHeadline[] = [];
  const emails: ManagerEmail[] = [];
  const nextClubs = clubs.map((club) => {
    const profile = club.stadiumProfile;
    const project = profile?.activeProject;
    if (!profile || !project || currentDate < project.completionDate) return club;

    const nextCapacity = Math.min(
      MAX_STADIUM_CAPACITY_RENOVATION,
      club.stadiumCapacity + project.targetSeatsAdded,
    );
    const nextShops = Math.min(MAX_STADIUM_SHOPS, profile.foodShopsCount + project.targetShopsAdded);
    const nextVip = Math.min(MAX_STADIUM_VIP_BOXES, profile.vipBoxesCount + project.targetVipBoxesAdded);
    const nextPitchType = project.targetPitchType ?? profile.pitchType;
    const nextMaterialTier = project.targetMaterialTier ?? profile.materialTier;
    const nextCommissionRate = Math.min(
      0.25,
      profile.shopCommissionRate + (project.targetShopsAdded >= 4 ? 0.02 : 0),
    );
    const repGain =
      (project.targetSeatsAdded >= 5_000 ? 2 : project.targetSeatsAdded > 0 ? 1 : 0) +
      (project.targetMaterialTier ? 1 : 0);

    const completedHeadline = `${club.name} inaugura obras no ${club.stadiumNamingRights ?? club.stadiumName}!`;
    const completedBody =
      `A empreiteira ${project.contractorName} concluiu: ${project.title}. ` +
      `Nova capacidade: ${nextCapacity.toLocaleString("pt-BR")} lugares, ${nextShops} lojas (${Math.round(nextCommissionRate * 100)}% comissão) e ${nextVip} camarotes VIP.`;

    news.push({
      id: rng.uuid(),
      publishedDate: currentDate,
      category: "season_transition",
      title: completedHeadline,
      body: completedBody,
      relatedClubId: club.id,
    });

    if (club.id === userClubId) {
      emails.push({
        id: rng.uuid(),
        date: currentDate,
        category: "board",
        senderName: "Departamento de Obras",
        senderRole: "Patrimônio & Infraestrutura",
        subject: `Obra concluída: ${club.stadiumNamingRights ?? club.stadiumName} liberado!`,
        body: completedBody,
        read: false,
        actionStatus: "none",
      });
    }

    return {
      ...club,
      stadiumCapacity: nextCapacity,
      pitchCondition: project.targetPitchType ? 100 : club.pitchCondition,
      reputation: Math.min(99, club.reputation + repGain),
      stadiumProfile: {
        pitchType: nextPitchType,
        materialTier: nextMaterialTier,
        foodShopsCount: nextShops,
        shopCommissionRate: nextCommissionRate,
        vipBoxesCount: nextVip,
        activeProject: null,
        temporaryLease: null,
      },
    };
  });

  // Reference parseIsoDate so tree stays clean if needed later
  void parseIsoDate;

  return { clubs: nextClubs, news, emails };
}
