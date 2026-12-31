import { randomInt } from "node:crypto";
import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";
import { prepareLiveMatch } from "@/application/use-cases/prepare-live-match.use-case";
import type { GameSave } from "@/domain/entities/save";

import { readJsonBody } from "@/infrastructure/http/read-json-body";
import { jsonGzipResponse } from "@/infrastructure/http/json-response";

export const dynamic = "force-dynamic";
export const maxDuration = 60;

const bodySchema = z.object({
  save: z.object({ id: z.string().min(1), world: z.object({}).passthrough() }).passthrough(),
});

export async function POST(req: NextRequest) {
  try {
    const raw: unknown = await readJsonBody(req);
    const parsed = bodySchema.safeParse(raw);
    if (!parsed.success) {
      return NextResponse.json({ error: "Dados inválidos." }, { status: 400 });
    }
    const runtimeSeed = randomInt(1, 0x7fffffff);
    const result = prepareLiveMatch(parsed.data.save as unknown as GameSave, runtimeSeed);
    return jsonGzipResponse(result);
  } catch (err) {
    console.error("[api/game/match/prepare]", err);
    return NextResponse.json(
      { error: "Não foi possível preparar a rodada." },
      { status: 500 },
    );
  }
}

