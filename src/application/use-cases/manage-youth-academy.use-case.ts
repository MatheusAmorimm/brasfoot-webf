import {
  createEmptySeasonStats,
  type Player,
  type PlayerAttributes,
} from "@/domain/entities/player";
import type { GameSave } from "@/domain/entities/save";
import {
  calculateMarketValue,
  calculateMonthlyWage,
  calculateOverall,
} from "@/domain/services/overall-calculator";
import { clamp, createSeededRng, parseIsoDate } from "@/domain/services/seeded-rng";
import type { Position } from "@/domain/types/enums";

export function getYouthUpgradeCost(currentLevel: number): number {
  return 1_500_000 + currentLevel * 40_000;
}

export function getYouthRecruitCost(category: "sub17" | "sub20"): number {
  return category === "sub17" ? 200_000 : 350_000;
}

export interface YouthActionResult {
  readonly ok: boolean;
  readonly error?: string;
  readonly save: GameSave;
  readonly player?: Player;
}

export function upgradeYouthAcademy(
  gameSave: GameSave,
  clubId: string,
): YouthActionResult {
  const club = gameSave.world.clubs.find((c) => c.id === clubId);
  if (!club) return { ok: false, error: "Clube não encontrado.", save: gameSave };
  if (club.youthLevel >= 99) {
    return { ok: false, error: "A estrutura da base já está no nível máximo (99).", save: gameSave };
  }
  const cost = getYouthUpgradeCost(club.youthLevel);
  if (club.finances.balance < cost) {
    return { ok: false, error: "Saldo insuficiente para investir na base.", save: gameSave };
  }

  const clubs = gameSave.world.clubs.map((c) =>
    c.id === clubId
      ? {
          ...c,
          youthLevel: clamp(c.youthLevel + 5, 1, 99),
          finances: { ...c.finances, balance: c.finances.balance - cost },
        }
      : c,
  );

  return {
    ok: true,
    save: { ...gameSave, world: { ...gameSave.world, clubs } },
  };
}

export function recruitYouthProspect(
  gameSave: GameSave,
  clubId: string,
  category: "sub17" | "sub20",
): YouthActionResult {
  const club = gameSave.world.clubs.find((c) => c.id === clubId);
  if (!club) return { ok: false, error: "Clube não encontrado.", save: gameSave };

  const cost = getYouthRecruitCost(category);
  if (club.finances.balance < cost) {
    return { ok: false, error: "Saldo insuficiente para realizar peneira.", save: gameSave };
  }

  const rng = createSeededRng(gameSave.rngState);
  const region = gameSave.world.regions.find((r) => r.id === club.regionId);
  const positions: readonly Position[] = [
    "GOL", "ZAG", "LD", "LE", "ALA", "VOL", "MC", "MEI", "MD", "ME", "PD", "PE", "SA", "ATA",
  ];
  const position = rng.pick(positions);
  const age = category === "sub17" ? rng.int(15, 17) : rng.int(18, 20);
  const base = clamp(
    Math.round(44 + club.youthLevel * 0.28 + (category === "sub20" ? 5 : 0) + rng.int(-4, 6)),
    40,
    72,
  );
  const potential = clamp(base + rng.int(14, 28), base + 8, 95);

  const attributes: PlayerAttributes =
    position === "GOL"
      ? {
          kind: "goalkeeper",
          diving: clamp(base + rng.int(-3, 5), 35, 92),
          handling: clamp(base + rng.int(-3, 4), 35, 92),
          kicking: clamp(base + rng.int(-5, 4), 35, 90),
          reflexes: clamp(base + rng.int(-2, 6), 35, 92),
          speed: clamp(base - 8 + rng.int(-4, 4), 30, 82),
          positioning: clamp(base + rng.int(-3, 4), 35, 92),
        }
      : {
          kind: "outfield",
          pace: clamp(base + rng.int(-4, 9), 35, 94),
          shooting: clamp(base + rng.int(-8, 7), 30, 92),
          passing: clamp(base + rng.int(-6, 7), 30, 92),
          dribbling: clamp(base + rng.int(-5, 8), 30, 92),
          defending: clamp(base + rng.int(-10, 7), 28, 90),
          physical: clamp(base + rng.int(-7, 6), 30, 90),
        };

  const overall = calculateOverall(position, attributes);
  const firstNames = ["Kauã", "Endrick", "Davi", "Gustavo", "Vitor", "Henrique", "Bernardo", "Samuel", "Felipe", "Yago"];
  const lastNames = ["Rocha", "Alves", "Ferreira", "Nunes", "Carvalho", "Teixeira", "Martins", "Duarte", "Moura", "Lima"];
  const year = parseIsoDate(gameSave.currentDate).year;

  const prospect: Player = {
    id: rng.uuid(),
    clubId: club.id,
    name: `${rng.pick(firstNames)} ${rng.pick(lastNames)}`,
    age,
    nationalityCode: region?.countryCode ?? "BRA",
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
  };

  const clubs = gameSave.world.clubs.map((c) =>
    c.id === clubId ? { ...c, finances: { ...c.finances, balance: c.finances.balance - cost } } : c,
  );

  return {
    ok: true,
    player: prospect,
    save: {
      ...gameSave,
      rngState: rng.state,
      world: {
        ...gameSave.world,
        clubs,
        players: [...gameSave.world.players, prospect],
      },
    },
  };
}

export function promoteYouthPlayer(
  gameSave: GameSave,
  clubId: string,
  playerId: string,
): YouthActionResult {
  const club = gameSave.world.clubs.find((c) => c.id === clubId);
  const player = gameSave.world.players.find((p) => p.id === playerId && p.clubId === clubId);
  if (!club || !player) {
    return { ok: false, error: "Jogador da base não encontrado.", save: gameSave };
  }
  const rng = createSeededRng(gameSave.rngState);
  const players = gameSave.world.players.map((p) =>
    p.id === playerId
      ? { ...p, isYouth: false, wage: calculateMonthlyWage(p.overall, club.reputation) }
      : p,
  );

  return {
    ok: true,
    save: {
      ...gameSave,
      rngState: rng.state,
      world: {
        ...gameSave.world,
        players,
        news: [
          ...gameSave.world.news,
          {
            id: rng.uuid(),
            publishedDate: gameSave.currentDate,
            category: "season_transition" as const,
            title: `${club.name} promove ${player.name} ao profissional!`,
            body: `Joia da base (${player.age} anos, OVR ${player.overall} / POT ${player.potential}) integrada ao elenco principal.`,
            relatedClubId: club.id,
          },
        ].slice(-150),
      },
    },
  };
}

