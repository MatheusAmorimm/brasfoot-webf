import { randomInt } from "node:crypto";
import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";
import type { Player } from "@/domain/entities/player";
import { resolvePenaltyKick } from "@/domain/services/penalty-service";

export const dynamic = "force-dynamic";

const playerSchema = z.object({ id: z.string().min(1), name: z.string().min(1) }).passthrough();

const bodySchema = z.object({
  kicker: playerSchema,
  goalkeeper: playerSchema.nullable().default(null),
  clubName: z.string().min(1).max(120),
  opponentName: z.string().min(1).max(120),
  minute: z.number().int().min(1).max(120),
  seed: z.number().int().optional(),
  side: z.enum(["for", "against"]).default("for"),
  chosenZone: z
    .enum(["top_left", "bottom_left", "center", "top_right", "bottom_right"])
    .optional(),
});

export async function POST(req: NextRequest) {
  try {
    const raw: unknown = await req.json();
    const parsed = bodySchema.safeParse(raw);
    if (!parsed.success) {
      return NextResponse.json({ error: "Dados da cobrança inválidos." }, { status: 400 });
    }

    const liveSeed = (((parsed.data.seed ?? 0) ^ randomInt(1, 0x7fffffff)) >>> 0) || 1;
    const result = resolvePenaltyKick({
      kicker: parsed.data.kicker as unknown as Player,
      goalkeeper: parsed.data.goalkeeper as unknown as Player | null,
      clubName: parsed.data.clubName,
      opponentName: parsed.data.opponentName,
      minute: parsed.data.minute,
      seed: liveSeed,
      side: parsed.data.side,
      chosenZone: parsed.data.chosenZone,
    });
    return NextResponse.json(result);
  } catch (err) {
    console.error("[api/game/match/penalty]", err);
    return NextResponse.json(
      { error: "Não foi possível resolver a cobrança de pênalti." },
      { status: 500 },
    );
  }
}

