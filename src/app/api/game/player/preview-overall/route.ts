import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";
import type { PlayerAttributes } from "@/domain/entities/player";
import { calculateOverall } from "@/domain/services/overall-calculator";
import { ALL_POSITIONS, type Position } from "@/domain/types/enums";

export const dynamic = "force-dynamic";

const attributesSchema = z.discriminatedUnion("kind", [
  z.object({
    kind: z.literal("outfield"),
    pace: z.number().min(1).max(99),
    shooting: z.number().min(1).max(99),
    passing: z.number().min(1).max(99),
    dribbling: z.number().min(1).max(99),
    defending: z.number().min(1).max(99),
    physical: z.number().min(1).max(99),
  }),
  z.object({
    kind: z.literal("goalkeeper"),
    diving: z.number().min(1).max(99),
    handling: z.number().min(1).max(99),
    kicking: z.number().min(1).max(99),
    reflexes: z.number().min(1).max(99),
    speed: z.number().min(1).max(99),
    positioning: z.number().min(1).max(99),
  }),
]);

const bodySchema = z.object({
  primaryPosition: z.enum(ALL_POSITIONS as [Position, ...Position[]]),
  attributes: attributesSchema,
});

export async function POST(req: NextRequest) {
  try {
    const raw: unknown = await req.json();
    const parsed = bodySchema.safeParse(raw);
    if (!parsed.success) {
      return NextResponse.json({ error: "Atributos inválidos." }, { status: 400 });
    }
    const overall = calculateOverall(
      parsed.data.primaryPosition,
      parsed.data.attributes as PlayerAttributes,
    );
    return NextResponse.json({ overall });
  } catch {
    return NextResponse.json({ error: "Erro ao calcular Overall." }, { status: 500 });
  }
}

