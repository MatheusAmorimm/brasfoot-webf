import { randomInt } from "node:crypto";
import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";
import { extractSaveSummary } from "@/application/dtos/save-summary.dto";
import { transferOverrideSchema } from "@/application/use-cases/apply-transfer-override.use-case";
import { buildGameView } from "@/application/use-cases/build-game-view.use-case";
import { createSaveFromCatalog } from "@/application/use-cases/create-save.use-case";
import {
  buildAchievementList,
  evaluateAchievements,
} from "@/domain/services/achievement-service";
import {
  honeypotPayloadSchema,
  safeEntityNameSchema,
  validateHoneypot,
} from "@/domain/services/input-security";
import { ensureCatalogLoaded } from "@/infrastructure/catalog/catalog-loader";
import { jsonGzipResponse } from "@/infrastructure/http/json-response";
import { readJsonBody } from "@/infrastructure/http/read-json-body";
import { SupabaseSaveRepository } from "@/infrastructure/repositories/supabase-save.repository";
import { createServerSupabaseClient } from "@/infrastructure/supabase/server";

export const dynamic = "force-dynamic";
export const maxDuration = 60;

const bootstrapBodySchema = z.object({
  name: safeEntityNameSchema,
  managerName: safeEntityNameSchema.optional(),
  gameMode: z.enum(["classic", "realistic"]),
  userClubId: z.string().uuid(),
  selectedCountryCodes: z.array(z.string().regex(/^[A-Za-z]{2,5}$/)).default([]),
  baseYear: z.number().int().min(2024).max(2040).optional(),
  seed: z.number().int().optional(),
  overrides: z.array(transferOverrideSchema).default([]),
  unlockedEntries: z.array(z.tuple([z.string(), z.string()])).default([]),
  botCheck: honeypotPayloadSchema.optional(),
});

export async function POST(req: NextRequest) {
  try {
    const raw: unknown = await readJsonBody(req);
    const parsed = bootstrapBodySchema.safeParse(raw);
    if (!parsed.success) {
      return NextResponse.json(
        { error: "Dados inválidos para iniciar a carreira." },
        { status: 400 },
      );
    }
    if (parsed.data.botCheck) {
      const hp = validateHoneypot(
        parsed.data.botCheck.trap,
        0,
        parsed.data.botCheck.elapsedMs,
        500,
      );
      if (!hp.ok) {
        return NextResponse.json(
          { error: "Não foi possível validar sua solicitação." },
          { status: 400 },
        );
      }
    }
    const catalog = await ensureCatalogLoaded();
    const save = createSaveFromCatalog(
      catalog,
      { ...parsed.data, seed: parsed.data.seed ?? randomInt(1, 0x7fffffff) },
      parsed.data.overrides,
    );

    let persistedToCloud = false;
    const cloudSavePromise = (async () => {
      const client = await createServerSupabaseClient();
      if (!client) return false;
      const { data: userData } = await client.auth.getUser();
      if (!userData.user) return false;
      const repo = new SupabaseSaveRepository(client);
      await repo.save(save, userData.user.id);
      return true;
    })();

    // Overlap CPU view/summary/achievement computation with Supabase network write
    const summary = extractSaveSummary(save);
    const view = buildGameView(save);
    const achMap = new Map(parsed.data.unlockedEntries);
    const newlyUnlocked = evaluateAchievements(save, new Set(achMap.keys()), save.currentDate);
    for (const a of newlyUnlocked) achMap.set(a.key, a.unlockedAt ?? save.currentDate);

    persistedToCloud = await cloudSavePromise;

    return jsonGzipResponse({
      save,
      persistedToCloud,
      summary,
      view,
      unlockedAchievements: buildAchievementList(achMap),
    });
  } catch (err) {
    console.error("[api/saves/bootstrap]", err);
    return NextResponse.json(
      { error: "Não foi possível iniciar a carreira. Tente novamente." },
      { status: 500 },
    );
  }
}
