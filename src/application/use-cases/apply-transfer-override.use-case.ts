import { z } from "zod";
import { createEmptySeasonStats, type Player } from "@/domain/entities/player";
import type { TransferOverride } from "@/domain/entities/save";
import {
  calculateMarketValue,
  calculateMonthlyWage,
  calculateOverall,
} from "@/domain/services/overall-calculator";
import { clamp } from "@/domain/services/seeded-rng";

const positionEnum = z.enum([
  "GOL",
  "ZAG",
  "LD",
  "LE",
  "ALA",
  "VOL",
  "MC",
  "MEI",
  "MD",
  "ME",
  "PD",
  "PE",
  "SA",
  "ATA",
]);

const playStyleEnum = z.enum([
  "clinical_finisher",
  "finesse_shot",
  "playmaker",
  "engine",
  "ball_winner",
  "leader",
  "penalty_saver",
  "aerial_threat",
  "speedster",
  "dead_ball",
  "dribbler",
  "sweeper_keeper",
]);

const attributesSchema = z.discriminatedUnion("kind", [
  z.object({
    kind: z.literal("goalkeeper"),
    diving: z.number().int().min(1).max(99),
    handling: z.number().int().min(1).max(99),
    kicking: z.number().int().min(1).max(99),
    reflexes: z.number().int().min(1).max(99),
    speed: z.number().int().min(1).max(99),
    positioning: z.number().int().min(1).max(99),
  }),
  z.object({
    kind: z.literal("outfield"),
    pace: z.number().int().min(1).max(99),
    shooting: z.number().int().min(1).max(99),
    passing: z.number().int().min(1).max(99),
    dribbling: z.number().int().min(1).max(99),
    defending: z.number().int().min(1).max(99),
    physical: z.number().int().min(1).max(99),
  }),
]);

export const createPlayerOverrideSchema = z.object({
  primaryPosition: positionEnum,
  nationalityCode: z.string().min(2).max(5),
  preferredFoot: z.enum(["left", "right", "both"]),
  playStyles: z.array(playStyleEnum).max(3),
  attributes: attributesSchema,
  clubName: z.string().max(120).optional(),
});

export const transferOverrideSchema = z.object({
  id: z.string().uuid(),
  playerId: z.string().uuid(),
  playerName: z.string().min(1).max(120),
  fromClubId: z.string().uuid().nullable(),
  toClubId: z.string().uuid().nullable(),
  overrideType: z.enum([
    "transfer",
    "free_agent",
    "attribute_update",
    "contract_update",
  ]),
  fee: z.number().int().min(0).default(0),
  notes: z.string().max(400).nullable().default(null),
  effectiveDate: z.string().regex(/^\d{4}-\d{2}-\d{2}$/),
  patch: z
    .object({
      age: z.number().int().min(15).max(50).optional(),
      overall: z.number().int().min(1).max(99).optional(),
      potential: z.number().int().min(1).max(99).optional(),
      wage: z.number().int().min(0).optional(),
      createPlayer: createPlayerOverrideSchema.optional(),
    })
    .optional(),
});

export function applyTransferOverrides(
  players: readonly Player[],
  overrides: readonly TransferOverride[],
): Player[] {
  const ordered = [...overrides].sort((a, b) =>
    a.effectiveDate.localeCompare(b.effectiveDate),
  );
  const byId = new Map(players.map((p) => [p.id, p]));

  for (const raw of ordered) {
    const ov = transferOverrideSchema.parse(raw);
    const existing = byId.get(ov.playerId);

    if (!existing) {
      const createSpec = ov.patch?.createPlayer;
      if (createSpec) {
        const overall = calculateOverall(createSpec.primaryPosition, createSpec.attributes);
        const age = ov.patch?.age ?? 21;
        const potential = Math.max(overall, ov.patch?.potential ?? overall + 5);
        const clubRep = 65;
        const newPlayer: Player = {
          id: ov.playerId,
          clubId: ov.toClubId,
          name: ov.playerName,
          age,
          nationalityCode: createSpec.nationalityCode.toUpperCase(),
          primaryPosition: createSpec.primaryPosition,
          secondaryPositions: [],
          preferredFoot: createSpec.preferredFoot,
          attributes: createSpec.attributes,
          overall,
          potential,
          playStyles: createSpec.playStyles,
          marketValue: calculateMarketValue(overall, age, potential, clubRep),
          wage: ov.patch?.wage ?? calculateMonthlyWage(overall, clubRep),
          contractEndDate: `${Number(ov.effectiveDate.slice(0, 4)) + 3}-12-31`,
          releaseClauseDomestic: calculateMarketValue(overall, age, potential, clubRep) * 2,
          releaseClauseInternational: calculateMarketValue(overall, age, potential, clubRep) * 3,
          morale: 80,
          stamina: 100,
          injuredUntil: null,
          suspendedMatches: 0,
          isYouth: false,
          isStarter: false,
          seasonsAtClub: 0,
          seasonStats: createEmptySeasonStats(),
          loanFromClubId: null,
        };
        byId.set(newPlayer.id, newPlayer);
      }
      continue;
    }

    if (ov.overrideType === "free_agent") {
      byId.set(existing.id, { ...existing, clubId: null, loanFromClubId: null });
    } else if (ov.overrideType === "transfer") {
      byId.set(existing.id, {
        ...existing,
        clubId: ov.toClubId,
        loanFromClubId: null,
        seasonsAtClub: 0,
      });
    } else if (ov.patch) {
      byId.set(existing.id, {
        ...existing,
        age: ov.patch.age ?? existing.age,
        overall: ov.patch.overall !== undefined ? clamp(ov.patch.overall, 1, 99) : existing.overall,
        potential:
          ov.patch.potential !== undefined ? clamp(ov.patch.potential, 1, 99) : existing.potential,
        wage: ov.patch.wage ?? existing.wage,
      });
    }
  }

  return [...byId.values()];
}
