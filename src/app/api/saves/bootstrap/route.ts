import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";
import { transferOverrideSchema } from "@/application/use-cases/apply-transfer-override.use-case";
import { createSaveFromCatalog } from "@/application/use-cases/create-save.use-case";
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

const bootstrapBodySchema = z.object({
  name: safeEntityNameSchema,
  gameMode: z.enum(["classic", "realistic"]),
  userClubId: z.string().uuid(),
  selectedCountryCodes: z.array(z.string().regex(/^[A-Za-z]{2,5}$/)).default([]),
  baseYear: z.number().int().min(2024).max(2035).optional(),
  seed: z.number().int().optional(),
  overrides: z.array(transferOverrideSchema).default([]),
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
    const save = createSaveFromCatalog(catalog, parsed.data, parsed.data.overrides);

    let persistedToCloud = false;
    const client = await createServerSupabaseClient();
    if (client) {
      const { data: userData } = await client.auth.getUser();
      if (userData.user) {
        const repo = new SupabaseSaveRepository(client);
        await repo.save(save);
        persistedToCloud = true;
      }
    }

    return jsonGzipResponse({ save, persistedToCloud });
  } catch (err) {
    console.error("[api/saves/bootstrap]", err);
    return NextResponse.json(
      { error: "Não foi possível iniciar a carreira. Tente novamente." },
      { status: 500 },
    );
  }
}
