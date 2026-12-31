import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";
import { buildGameView } from "@/application/use-cases/build-game-view.use-case";
import type { GameSave } from "@/domain/entities/save";
import {
  buildAchievementList,
  evaluateAchievements,
} from "@/domain/services/achievement-service";

import { readJsonBody } from "@/infrastructure/http/read-json-body";

export const dynamic = "force-dynamic";
export const maxDuration = 60;

const bodySchema = z.object({
  save: z.object({ id: z.string().min(1), world: z.object({}).passthrough() }).passthrough(),
  unlockedEntries: z.array(z.tuple([z.string(), z.string()])).default([]),
});

export async function POST(req: NextRequest) {
  try {
    const raw: unknown = await readJsonBody(req);
    const parsed = bodySchema.safeParse(raw);
    if (!parsed.success) {
      return NextResponse.json({ error: "Dados inválidos." }, { status: 400 });
    }
    const save = parsed.data.save as unknown as GameSave;
    const map = new Map(parsed.data.unlockedEntries);
    const newlyUnlocked = evaluateAchievements(save, new Set(map.keys()), save.currentDate);
    for (const a of newlyUnlocked) map.set(a.key, a.unlockedAt ?? save.currentDate);

    return NextResponse.json({
      view: buildGameView(save),
      unlockedAchievements: buildAchievementList(map),
      newlyUnlocked,
    });
  } catch (err) {
    console.error("[api/game/view]", err);
    return NextResponse.json(
      { error: "Não foi possível carregar os dados da carreira." },
      { status: 500 },
    );
  }
}

