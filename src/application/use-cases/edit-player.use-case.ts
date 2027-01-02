import { z } from "zod";
import {
  createEmptySeasonStats,
  type Player,
  type PlayerAttributes,
} from "@/domain/entities/player";
import type { GameSave } from "@/domain/entities/save";
import { safeEntityNameSchema } from "@/domain/services/input-security";
import {
  calculateMarketValue,
  calculateMonthlyWage,
  calculateOverall,
} from "@/domain/services/overall-calculator";
import { clamp, createSeededRng, parseIsoDate } from "@/domain/services/seeded-rng";
import type { PlayStyle, Position } from "@/domain/types/enums";

const outfieldSchema = z.object({
  kind: z.literal("outfield"),
  pace: z.number().int().min(1).max(99),
  shooting: z.number().int().min(1).max(99),
  passing: z.number().int().min(1).max(99),
  dribbling: z.number().int().min(1).max(99),
  defending: z.number().int().min(1).max(99),
  physical: z.number().int().min(1).max(99),
});

const gkSchema = z.object({
  kind: z.literal("goalkeeper"),
  diving: z.number().int().min(1).max(99),
  handling: z.number().int().min(1).max(99),
  kicking: z.number().int().min(1).max(99),
  reflexes: z.number().int().min(1).max(99),
  speed: z.number().int().min(1).max(99),
  positioning: z.number().int().min(1).max(99),
});

export const editPlayerInputSchema = z.object({
  playerId: z.string().uuid().optional(),
  clubId: z.string().uuid(),
  name: safeEntityNameSchema.refine((v) => v.length >= 2, "Nome deve ter ao menos 2 caracteres."),
  age: z.number().int().min(15).max(48),
  nationalityCode: z.string().min(2).max(5),
  primaryPosition: z.string().min(2).max(4),
  preferredFoot: z.enum(["left", "right", "both"]),
  potential: z.number().int().min(1).max(99),
  playStyles: z.array(z.string()).max(3),
  attributes: z.union([outfieldSchema, gkSchema]),
});

export type EditPlayerInput = z.infer<typeof editPlayerInputSchema>;

export interface EditPlayerResult {
  readonly ok: boolean;
  readonly error?: string;
  readonly save: GameSave;
  readonly player?: Player;
}

export function editPlayer(
  gameSave: GameSave,
  rawInput: EditPlayerInput,
): EditPlayerResult {
  const parsed = editPlayerInputSchema.safeParse(rawInput);
  if (!parsed.success) {
    return { ok: false, error: "Dados inválidos para edição do jogador.", save: gameSave };
  }
  const input = parsed.data;
  if (!input.playerId) {
    return { ok: false, error: "ID do jogador obrigatório para edição.", save: gameSave };
  }

  const existing = gameSave.world.players.find((p) => p.id === input.playerId);
  const club = gameSave.world.clubs.find((c) => c.id === input.clubId);
  if (!existing || !club) {
    return { ok: false, error: "Jogador ou clube não encontrado.", save: gameSave };
  }

  const pos = input.primaryPosition as Position;
  const attrs = input.attributes as PlayerAttributes;
  const overall = calculateOverall(pos, attrs);
  const potential = clamp(Math.max(input.potential, overall), overall, 99);
  const updated: Player = {
    ...existing,
    name: input.name.trim(),
    age: input.age,
    nationalityCode: input.nationalityCode.toUpperCase(),
    primaryPosition: pos,
    preferredFoot: input.preferredFoot,
    attributes: attrs,
    overall,
    potential,
    playStyles: input.playStyles.slice(0, 3) as PlayStyle[],
    marketValue: calculateMarketValue(overall, input.age, potential, club.reputation),
    wage: calculateMonthlyWage(overall, club.reputation),
  };

  return {
    ok: true,
    player: updated,
    save: {
      ...gameSave,
      world: {
        ...gameSave.world,
        players: gameSave.world.players.map((p) => (p.id === existing.id ? updated : p)),
      },
    },
  };
}

export function createCustomPlayer(
  gameSave: GameSave,
  rawInput: EditPlayerInput,
): EditPlayerResult {
  const parsed = editPlayerInputSchema.safeParse(rawInput);
  if (!parsed.success) {
    return { ok: false, error: "Dados inválidos para criação do jogador.", save: gameSave };
  }
  const input = parsed.data;
  const club = gameSave.world.clubs.find((c) => c.id === input.clubId);
  if (!club) return { ok: false, error: "Clube não encontrado.", save: gameSave };

  const rng = createSeededRng(gameSave.rngState);
  const pos = input.primaryPosition as Position;
  const attrs = input.attributes as PlayerAttributes;
  const overall = calculateOverall(pos, attrs);
  const potential = clamp(Math.max(input.potential, overall), overall, 99);
  const year = parseIsoDate(gameSave.currentDate).year;

  const created: Player = {
    id: rng.uuid(),
    clubId: club.id,
    name: input.name.trim(),
    age: input.age,
    nationalityCode: input.nationalityCode.toUpperCase(),
    primaryPosition: pos,
    secondaryPositions: [],
    preferredFoot: input.preferredFoot,
    attributes: attrs,
    overall,
    potential,
    playStyles: input.playStyles.slice(0, 3) as PlayStyle[],
    marketValue: calculateMarketValue(overall, input.age, potential, club.reputation),
    wage: calculateMonthlyWage(overall, club.reputation),
    contractEndDate: `${year + 3}-12-31`,
    releaseClauseDomestic: null,
    releaseClauseInternational: null,
    morale: 85,
    stamina: 100,
    injuredUntil: null,
    suspendedMatches: 0,
    isYouth: false,
    isStarter: false,
    seasonsAtClub: 0,
    seasonStats: createEmptySeasonStats(),
    loanFromClubId: null,
  };

  return {
    ok: true,
    player: created,
    save: {
      ...gameSave,
      rngState: rng.state,
      world: {
        ...gameSave.world,
        players: [...gameSave.world.players, created],
      },
    },
  };
}

