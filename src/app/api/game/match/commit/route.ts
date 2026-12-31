import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";
import type { LiveMatchSessionDto } from "@/application/dtos/game-view.dto";
import { commitLiveMatch } from "@/application/use-cases/commit-live-match.use-case";

import { readJsonBody } from "@/infrastructure/http/read-json-body";
import { jsonGzipResponse } from "@/infrastructure/http/json-response";

export const dynamic = "force-dynamic";
export const maxDuration = 60;

const bodySchema = z.object({
  liveMatch: z.object({ fixture: z.object({ id: z.string() }).passthrough() }).passthrough(),
  overrideMentality: z.enum(["defensive", "balanced", "attacking"]).optional(),
  liveSubs: z
    .array(z.object({ playerId: z.string().min(1), minute: z.number().int().min(1).max(90) }))
    .max(5)
    .optional(),
  unlockedEntries: z.array(z.tuple([z.string(), z.string()])).default([]),
});

export async function POST(req: NextRequest) {
  try {
    const raw: unknown = await readJsonBody(req);
    const parsed = bodySchema.safeParse(raw);
    if (!parsed.success) {
      return NextResponse.json({ error: "Dados da partida inválidos." }, { status: 400 });
    }
    const result = commitLiveMatch(
      parsed.data.liveMatch as unknown as LiveMatchSessionDto,
      parsed.data.overrideMentality,
      parsed.data.liveSubs,
      new Map(parsed.data.unlockedEntries),
    );
    return jsonGzipResponse(result);
  } catch (err) {
    console.error("[api/game/match/commit]", err);
    return NextResponse.json(
      { error: "Não foi possível concluir a rodada." },
      { status: 500 },
    );
  }
}

