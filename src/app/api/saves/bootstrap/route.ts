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
import { banClientIp, recordEdgeSecurityEvent } from "@/infrastructure/security/edge-security";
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
  overrides: z.array(z.unknown()).default([]),
  unlockedEntries: z.array(z.unknown()).default([]),
  botCheck: honeypotPayloadSchema.optional(),
});

export async function POST(req: NextRequest) {
  try {
    const raw: unknown = await readJsonBody(req);
    const parsed = bootstrapBodySchema.safeParse(raw);
    if (!parsed.success) {
      console.error("[api/saves/bootstrap validation]", parsed.error.issues);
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
        if (hp.reason === "honeypot_filled") {
          banClientIp(req);
          void recordEdgeSecurityEvent(req, "ui_honeypot", req.nextUrl.pathname);
        } else {
          void recordEdgeSecurityEvent(req, "bot_submit_burst", req.nextUrl.pathname);
        }
        console.warn("[api/saves/bootstrap honeypot]", hp.reason);
        return NextResponse.json(
          { error: "Não foi possível validar sua solicitação." },
          { status: 400 },
        );
      }
    }

    const validOverrides = parsed.data.overrides.flatMap((item, idx) => {
      const res = transferOverrideSchema.safeParse(item);
      if (!res.success) {
        console.warn(
          "[api/saves/bootstrap] Ignorando override inválido:",
          idx,
          res.error.issues,
        );
        return [];
      }
      return [res.data];
    });

    const validUnlockedEntries = parsed.data.unlockedEntries.filter(
      (entry): entry is [string, string] =>
        Array.isArray(entry) &&
        entry.length === 2 &&
        typeof entry[0] === "string" &&
        typeof entry[1] === "string",
    );

    const catalog = await ensureCatalogLoaded();
    const save = createSaveFromCatalog(
      catalog,
      { ...parsed.data, seed: parsed.data.seed ?? randomInt(1, 0x7fffffff) },
      validOverrides,
    );

    const cloudSavePromise = (async (): Promise<{
      persistedToCloud: boolean;
      cloudSaveFailed: boolean;
    }> => {
      try {
        const client = await createServerSupabaseClient();
        if (!client) return { persistedToCloud: false, cloudSaveFailed: false };
        const { data: userData } = await client.auth.getUser();
        if (!userData.user) return { persistedToCloud: false, cloudSaveFailed: false };
        const repo = new SupabaseSaveRepository(client);
        await repo.save(save, userData.user.id);
        return { persistedToCloud: true, cloudSaveFailed: false };
      } catch (err) {
        console.error("[api/saves/bootstrap cloud-save]", err);
        return { persistedToCloud: false, cloudSaveFailed: true };
      }
    })();

    // Overlap CPU view/summary/achievement computation with Supabase network write
    const summary = extractSaveSummary(save);
    const view = buildGameView(save);
    const achMap = new Map(validUnlockedEntries);
    const newlyUnlocked = evaluateAchievements(save, new Set(achMap.keys()), save.currentDate);
    for (const a of newlyUnlocked) achMap.set(a.key, a.unlockedAt ?? save.currentDate);

    const { persistedToCloud, cloudSaveFailed } = await cloudSavePromise;

    return jsonGzipResponse({
      save,
      persistedToCloud,
      cloudSaveFailed,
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
