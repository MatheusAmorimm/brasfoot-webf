import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";
import { transferOverrideSchema } from "@/application/use-cases/apply-transfer-override.use-case";
import { createSaveFromCatalog } from "@/application/use-cases/create-save.use-case";
import { loadImportedCatalog } from "@/infrastructure/catalog/catalog-loader";

export const dynamic = "force-dynamic";

const bootstrapBodySchema = z.object({
  name: z.string().min(1).max(80),
  gameMode: z.enum(["classic", "realistic"]),
  userClubId: z.string().uuid(),
  selectedCountryCodes: z.array(z.string().min(2).max(5)).default([]),
  baseYear: z.number().int().min(2024).max(2035).optional(),
  seed: z.number().int().optional(),
  overrides: z.array(transferOverrideSchema).default([]),
});

export async function POST(req: NextRequest) {
  try {
    const raw: unknown = await req.json();
    const parsed = bootstrapBodySchema.safeParse(raw);
    if (!parsed.success) {
      return NextResponse.json(
        { error: "Dados inválidos para iniciar a carreira." },
        { status: 400 },
      );
    }
    const catalog = loadImportedCatalog();
    const save = createSaveFromCatalog(catalog, parsed.data, parsed.data.overrides);
    return NextResponse.json({ save });
  } catch (err) {
    console.error("[api/saves/bootstrap]", err);
    return NextResponse.json(
      { error: "Não foi possível iniciar a carreira. Tente novamente." },
      { status: 500 },
    );
  }
}
