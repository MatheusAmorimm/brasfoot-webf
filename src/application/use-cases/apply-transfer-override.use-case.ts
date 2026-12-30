import { z } from "zod";
import type { Player } from "@/domain/entities/player";
import type { TransferOverride } from "@/domain/entities/save";
import { clamp } from "@/domain/services/seeded-rng";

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
    if (!existing) continue;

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

