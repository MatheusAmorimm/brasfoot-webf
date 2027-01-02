import type { NewsHeadline } from "@/domain/entities/award";
import type { Club } from "@/domain/entities/club";
import {
  createEmptySeasonStats,
  type Player,
  type PlayerAttributes,
  type PlayerHistorySnapshot,
  type YouthDevelopmentTrend,
  type YouthInvestmentLevel,
} from "@/domain/entities/player";
import {
  calculateMarketValue,
  calculateMonthlyWage,
  calculateOverall,
} from "@/domain/services/overall-calculator";
import { clamp, type SeededRng } from "@/domain/services/seeded-rng";
import type { Position } from "@/domain/types/enums";

const BR_FIRST_NAMES: readonly string[] = [
  "Kauã", "Davi", "Gustavo", "Vitor", "Henrique", "Bernardo", "Samuel", "Felipe",
  "Yago", "Rian", "Lucas", "Enzo", "Pedro", "Arthur", "Matheus", "Breno", "Caio", "Ryan",
];

const BR_LAST_NAMES: readonly string[] = [
  "Rocha", "Alves", "Ferreira", "Nunes", "Carvalho", "Teixeira", "Martins", "Duarte",
  "Moura", "Lima", "Oliveira", "Ribeiro", "Pereira", "Barbosa", "Cardoso", "Araújo",
];

const HISPANIC_FIRST_NAMES: readonly string[] = [
  "Mateo", "Valentín", "Thiago", "Nicolás", "Lautaro", "Facundo", "Santiago", "Joaquín",
  "Tomás", "Lucas", "Martín", "Ignacio",
];

const HISPANIC_LAST_NAMES: readonly string[] = [
  "González", "Rodríguez", "Fernández", "López", "Martínez", "Gómez", "Díaz", "Álvarez",
  "Romero", "Herrera", "Vargas", "Mendoza",
];

const EURO_FIRST_NAMES: readonly string[] = [
  "Luca", "Marco", "Leo", "Hugo", "Noah", "Liam", "Oliver", "Theo",
  "Jules", "Lukas", "Jonas", "Matteo",
];

const EURO_LAST_NAMES: readonly string[] = [
  "Silva", "Moretti", "Rossi", "Schmidt", "Weber", "Laurent", "Bernard", "Smith",
  "Taylor", "Walker", "Bianchi", "Keller",
];

const CONMEBOL_CODES = new Set(["ARG", "URU", "CHI", "COL", "PAR", "EQU", "PER", "BOL", "VEN", "ESP"]);

function pickYouthName(nationalityCode: string, rng: SeededRng): string {
  const code = nationalityCode.toUpperCase();
  if (code === "BRA") {
    return `${rng.pick(BR_FIRST_NAMES)} ${rng.pick(BR_LAST_NAMES)}`;
  }
  if (CONMEBOL_CODES.has(code)) {
    return `${rng.pick(HISPANIC_FIRST_NAMES)} ${rng.pick(HISPANIC_LAST_NAMES)}`;
  }
  return `${rng.pick(EURO_FIRST_NAMES)} ${rng.pick(EURO_LAST_NAMES)}`;
}

export function getYouthPlayerInvestmentCost(
  level: YouthInvestmentLevel,
  clubYouthLevel: number,
): number {
  if (level === "standard") return 0;
  if (level === "focused") return 120_000 + Math.round(clubYouthLevel * 1_200);
  return 320_000 + Math.round(clubYouthLevel * 2_500);
}

export function getYouthMonthlyUpkeepCost(club: Club): number {
  if (club.youthAcademyClosed) return 0;
  return Math.round(25_000 + club.youthLevel * 1_500);
}

export function getYouthReopenCost(club: Club): number {
  return Math.round(450_000 + club.youthLevel * 8_000);
}

function buildAttributes(
  position: Position,
  base: number,
  rng: SeededRng,
): PlayerAttributes {
  if (position === "GOL") {
    return {
      kind: "goalkeeper",
      diving: clamp(base + rng.int(-3, 5), 35, 92),
      handling: clamp(base + rng.int(-3, 4), 35, 92),
      kicking: clamp(base + rng.int(-5, 4), 35, 90),
      reflexes: clamp(base + rng.int(-2, 6), 35, 92),
      speed: clamp(base - 8 + rng.int(-4, 4), 30, 82),
      positioning: clamp(base + rng.int(-3, 4), 35, 92),
    };
  }
  return {
    kind: "outfield",
    pace: clamp(base + rng.int(-4, 9), 35, 94),
    shooting: clamp(base + rng.int(-8, 7), 30, 92),
    passing: clamp(base + rng.int(-6, 7), 30, 92),
    dribbling: clamp(base + rng.int(-5, 8), 30, 92),
    defending: clamp(base + rng.int(-10, 7), 28, 90),
    physical: clamp(base + rng.int(-7, 6), 30, 90),
  };
}

export function generateYouthProspect(
  club: Club,
  nationalityCode: string,
  category: "sub17" | "sub20",
  year: number,
  rng: SeededRng,
  preferredPosition?: Position,
): Player {
  const positions: readonly Position[] = [
    "GOL", "ZAG", "LD", "LE", "ALA", "VOL", "MC", "MEI", "MD", "ME", "PD", "PE", "SA", "ATA",
  ];
  const position = preferredPosition ?? rng.pick(positions);
  const age = category === "sub17" ? rng.int(15, 17) : rng.int(18, 20);
  const base = clamp(
    Math.round(44 + club.youthLevel * 0.28 + (category === "sub20" ? 5 : 0) + rng.int(-4, 6)),
    40,
    72,
  );
  const potential = clamp(base + rng.int(14, 28), base + 8, 95);
  const attributes = buildAttributes(position, base, rng);
  const overall = calculateOverall(position, attributes);

  return {
    id: rng.uuid(),
    clubId: club.id,
    name: pickYouthName(nationalityCode, rng),
    age,
    nationalityCode: nationalityCode.toUpperCase(),
    primaryPosition: position,
    secondaryPositions: [],
    preferredFoot: rng.chance(0.28) ? "left" : "right",
    attributes,
    overall,
    potential,
    playStyles: potential >= 86 ? [position === "ATA" ? "clinical_finisher" : "playmaker"] : [],
    marketValue: calculateMarketValue(overall, age, potential, club.reputation),
    wage: Math.round(calculateMonthlyWage(overall, club.reputation) * 0.4),
    contractEndDate: `${year + 4}-12-31`,
    releaseClauseDomestic: null,
    releaseClauseInternational: null,
    morale: 84,
    stamina: 100,
    injuredUntil: null,
    suspendedMatches: 0,
    isYouth: true,
    isStarter: false,
    seasonsAtClub: 0,
    seasonStats: createEmptySeasonStats(),
    loanFromClubId: null,
    youthTrend: "growing",
    youthInvestment: "standard",
    youthInitialPotential: potential,
    youthLastReport: "Recém-integrado às categorias de base.",
  };
}

export function seedInitialYouthSquad(
  club: Club,
  nationalityCode: string,
  baseYear: number,
  rng: SeededRng,
): Player[] {
  const roles: ReadonlyArray<{ pos: Position; cat: "sub17" | "sub20" }> = [
    { pos: "GOL", cat: "sub17" },
    { pos: "ZAG", cat: "sub20" },
    { pos: rng.chance(0.5) ? "LE" : "LD", cat: "sub17" },
    { pos: "VOL", cat: "sub20" },
    { pos: rng.chance(0.5) ? "MEI" : "MC", cat: "sub17" },
    { pos: "ATA", cat: "sub20" },
  ];
  return roles.map((r) =>
    generateYouthProspect(club, nationalityCode, r.cat, baseYear, rng, r.pos),
  );
}

function bumpRandomAttributes(
  attrs: PlayerAttributes,
  count: number,
  amount: number,
  rng: SeededRng,
): PlayerAttributes {
  if (attrs.kind === "goalkeeper") {
    const keys: Array<Exclude<keyof typeof attrs, "kind">> = [
      "diving", "handling", "kicking", "reflexes", "speed", "positioning",
    ];
    const mutable = { ...attrs };
    for (let i = 0; i < count; i++) {
      const k = rng.pick(keys);
      mutable[k] = clamp(mutable[k] + amount, 30, 99);
    }
    return mutable;
  }
  const keys: Array<Exclude<keyof typeof attrs, "kind">> = [
    "pace", "shooting", "passing", "dribbling", "defending", "physical",
  ];
  const mutable = { ...attrs };
  for (let i = 0; i < count; i++) {
    const k = rng.pick(keys);
    mutable[k] = clamp(mutable[k] + amount, 30, 99);
  }
  return mutable;
}

function rollYouthTrend(
  player: Player,
  clubYouthLevel: number,
  rng: SeededRng,
): YouthDevelopmentTrend {
  const inv: YouthInvestmentLevel = player.youthInvestment ?? "standard";
  const youthBonus = (clubYouthLevel - 50) * 0.0025;
  const moraleBonus = (player.morale - 65) * 0.0015;
  const agePenalty = player.age >= 20 ? 0.14 : player.age >= 19 ? 0.07 : 0;

  let surgingW = 0.14 + youthBonus + moraleBonus;
  let growingW = 0.44 + youthBonus;
  let stagnatingW = 0.28 + agePenalty;
  let decliningW = 0.14 + agePenalty * 0.6;

  if (inv === "focused") {
    surgingW += 0.12;
    growingW += 0.12;
    stagnatingW = Math.max(0.08, stagnatingW - 0.14);
    decliningW = Math.max(0.04, decliningW - 0.08);
  } else if (inv === "elite") {
    surgingW += 0.26;
    growingW += 0.1;
    stagnatingW = Math.max(0.04, stagnatingW - 0.22);
    decliningW = Math.max(0.02, decliningW - 0.11);
  }

  const total = Math.max(0.01, surgingW + growingW + stagnatingW + decliningW);
  const r = rng.next() * total;
  if (r < surgingW) return "surging";
  if (r < surgingW + growingW) return "growing";
  if (r < surgingW + growingW + stagnatingW) return "stagnating";
  return "declining";
}

export interface YouthEvolutionResult {
  readonly players: Player[];
  readonly historySnapshots: PlayerHistorySnapshot[];
  readonly news: NewsHeadline[];
}

export function evolveYouthSquadMonthly(
  players: readonly Player[],
  clubs: readonly Club[],
  currentDate: string,
  rng: SeededRng,
): YouthEvolutionResult {
  const clubById = new Map(clubs.map((c) => [c.id, c]));
  const historySnapshots: PlayerHistorySnapshot[] = [];
  const news: NewsHeadline[] = [];

  const nextPlayers = players.map((p) => {
    if (!p.isYouth || !p.clubId) return p;
    const club = clubById.get(p.clubId);
    if (!club || club.youthAcademyClosed) return p;

    const trend = rollYouthTrend(p, club.youthLevel, rng);
    const initialPot = p.youthInitialPotential ?? p.potential;
    let nextAttrs = p.attributes;
    let nextPot = p.potential;
    let nextMorale = p.morale;
    let report = p.youthLastReport ?? "";

    if (trend === "surging") {
      nextAttrs = bumpRandomAttributes(nextAttrs, rng.int(2, 3), rng.int(1, 2), rng);
      const potJump = rng.chance(0.55) ? rng.int(1, 3) : 0;
      nextPot = clamp(nextPot + potJump, p.overall + 1, 96);
      nextMorale = clamp(nextMorale + 4, 30, 100);
      report = "Em grande fase nos treinos! Potencial revisado para cima.";
      if (potJump >= 2) {
        news.push({
          id: rng.uuid(),
          publishedDate: currentDate,
          category: "season_transition",
          title: `Joia da base em alta: ${p.name} dispara nos treinos!`,
          body: `O jovem ${p.name} (${p.primaryPosition}, ${p.age}a) teve seu potencial revisado de ${p.potential} para ${nextPot} no ${club.name}.`,
          relatedClubId: club.id,
        });
      }
    } else if (trend === "growing") {
      nextAttrs = bumpRandomAttributes(nextAttrs, rng.int(1, 2), 1, rng);
      nextMorale = clamp(nextMorale + 1, 30, 100);
      report = "Evolução constante nas sessões da base.";
    } else if (trend === "stagnating") {
      if ((p.youthInvestment ?? "standard") === "standard" && p.age >= 18 && rng.chance(0.3)) {
        nextPot = Math.max(p.overall + 1, nextPot - 1);
      }
      nextMorale = clamp(nextMorale - 2, 30, 100);
      report = "Estagnou nos treinos. Considere treino individual ou dispensa.";
    } else {
      const potDrop = rng.int(1, 3);
      nextPot = clamp(nextPot - potDrop, Math.max(p.overall + 1, 50), 96);
      nextMorale = clamp(nextMorale - 4, 30, 100);
      report = "Abaixo do esperado: potencial revisado para baixo pela comissão.";
    }

    const rawOverall = calculateOverall(p.primaryPosition, nextAttrs);
    const nextOverall = clamp(Math.min(rawOverall, nextPot), 35, 95);
    const marketValue = calculateMarketValue(nextOverall, p.age, nextPot, club.reputation);

    if (p.age >= 21) {
      report = "Atingiu idade limite da base (21 anos): promova ou dispense.";
      news.push({
        id: rng.uuid(),
        publishedDate: currentDate,
        category: "season_transition",
        title: `Decisão na base: ${p.name} atingiu 21 anos`,
        body: `O atleta ${p.name} (${club.name}) atingiu a idade limite da base. Promova ao profissional ou dispense.`,
        relatedClubId: club.id,
      });
    }

    historySnapshots.push({
      id: rng.uuid(),
      playerId: p.id,
      recordedDate: currentDate,
      overall: nextOverall,
      marketValue,
    });

    return {
      ...p,
      attributes: nextAttrs,
      overall: nextOverall,
      potential: nextPot,
      marketValue,
      morale: nextMorale,
      youthTrend: trend,
      youthInitialPotential: initialPot,
      youthLastReport: report,
    };
  });

  return { players: nextPlayers, historySnapshots, news };
}

export interface YouthSeasonEndResult {
  readonly updatedYouth: Player[];
  readonly newIntake: Player[];
  readonly historySnapshots: PlayerHistorySnapshot[];
  readonly news: NewsHeadline[];
}

export function evolveYouthSquadSeasonEnd(
  youthPlayers: readonly Player[],
  club: Club,
  nationalityCode: string,
  nextYear: number,
  currentDate: string,
  rng: SeededRng,
): YouthSeasonEndResult {
  const historySnapshots: PlayerHistorySnapshot[] = [];
  const news: NewsHeadline[] = [];

  const evolved = evolveYouthSquadMonthly(
    youthPlayers.map((p) => ({ ...p, age: p.age + 1 })),
    [club],
    currentDate,
    rng,
  );
  historySnapshots.push(...evolved.historySnapshots);
  news.push(...evolved.news);

  const newIntake: Player[] = [];
  if (!club.youthAcademyClosed && evolved.players.length > 0 && evolved.players.length < 6) {
    const count = Math.min(2, 6 - evolved.players.length);
    for (let i = 0; i < count; i++) {
      const prospect = generateYouthProspect(club, nationalityCode, "sub17", nextYear, rng);
      newIntake.push(prospect);
    }
    news.push({
      id: rng.uuid(),
      publishedDate: currentDate,
      category: "season_transition",
      title: `Nova peneira na base do ${club.name}: ${count} talento(s) integrado(s)!`,
      body: `As categorias de base do ${club.name} receberam ${count} novo(s) jogador(es) Sub-17 para a temporada ${nextYear}.`,
      relatedClubId: club.id,
    });
  }

  return {
    updatedYouth: evolved.players,
    newIntake,
    historySnapshots,
    news,
  };
}

