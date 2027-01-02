import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";
import type { ClubTacticsCommand } from "@/application/dtos/game-view.dto";
import { updateClubTactics } from "@/application/use-cases/update-club-tactics.use-case";
import type { Club } from "@/domain/entities/club";
import type { Player } from "@/domain/entities/player";

export const dynamic = "force-dynamic";

const formationSchema = z.enum([
  "5-4-1",
  "5-3-2",
  "4-5-1",
  "4-4-2",
  "4-3-3",
  "3-5-2",
  "3-4-3",
  "4-2-3-1",
  "4-1-4-1",
]);

const commandSchema = z.discriminatedUnion("type", [
  z.object({
    type: z.literal("update_tactics"),
    formation: formationSchema,
    mentality: z.enum(["defensive", "balanced", "attacking"]),
    starterIds: z.array(z.string().min(1)).max(11),
    benchIds: z.array(z.string().min(1)).max(12).optional(),
    markingStyle: z.enum(["light", "heavy", "very_heavy"]).optional(),
    attackFocus: z.enum(["center", "wings"]).optional(),
    clearCustomSlots: z.boolean().optional(),
  }),
  z.object({
    type: z.literal("update_bench"),
    benchIds: z.array(z.string().min(1)).max(12),
  }),
  z.object({
    type: z.literal("update_roles"),
    captainId: z.string().min(1).nullable(),
    freeKickTakerId: z.string().min(1).nullable(),
    cornerTakerId: z.string().min(1).nullable(),
  }),
  z.object({
    type: z.literal("auto_pick_lineup"),
    formation: formationSchema.optional(),
  }),
  z.object({
    type: z.literal("move_slot_zone"),
    slotIndex: z.number().int().min(0).max(10),
    zoneId: z.string().min(1).max(20),
  }),
  z.object({
    type: z.literal("save_tactic_preset"),
    name: z.string().min(1).max(40),
  }),
  z.object({
    type: z.literal("load_tactic_preset"),
    presetId: z.string().min(1).max(80),
  }),
  z.object({
    type: z.literal("delete_tactic_preset"),
    presetId: z.string().min(1).max(80),
  }),
  z.object({
    type: z.literal("toggle_default_lineup"),
    enabled: z.boolean(),
  }),
  z.object({
    type: z.literal("update_training_focus"),
    focus: z.enum(["primary", "secondary", "assistant"]),
  }),
]);

const bodySchema = z.object({
  club: z.object({ id: z.string().min(1), tactics: z.object({}).passthrough() }).passthrough(),
  squad: z.array(z.object({ id: z.string().min(1), clubId: z.string().nullable() }).passthrough()).max(120),
  currentDate: z.string().regex(/^\d{4}-\d{2}-\d{2}$/),
  command: commandSchema,
});

export async function POST(req: NextRequest) {
  try {
    const raw: unknown = await req.json();
    const parsed = bodySchema.safeParse(raw);
    if (!parsed.success) {
      return NextResponse.json({ error: "Dados de tática inválidos." }, { status: 400 });
    }

    const result = updateClubTactics({
      club: parsed.data.club as unknown as Club,
      squad: parsed.data.squad as unknown as Player[],
      currentDate: parsed.data.currentDate,
      command: parsed.data.command as ClubTacticsCommand,
    });

    return NextResponse.json(result, {
      headers: { "Cache-Control": "no-store, max-age=0" },
    });
  } catch (err) {
    console.error("[api/game/tactics]", err);
    return NextResponse.json(
      { error: "Não foi possível atualizar a tática agora." },
      { status: 500 },
    );
  }
}
