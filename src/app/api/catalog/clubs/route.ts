import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";
import { safeSearchQuerySchema } from "@/domain/services/input-security";
import {
  ensureCatalogLoaded,
  searchCatalogClubs,
} from "@/infrastructure/catalog/catalog-loader";

export const dynamic = "force-dynamic";
export const maxDuration = 60;

const querySchema = z.object({
  country: z.string().regex(/^[A-Za-z]{2,5}$/).optional(),
  q: safeSearchQuerySchema.optional(),
  limit: z.coerce.number().int().min(1).max(500).default(80),
});

export async function GET(req: NextRequest) {
  try {
    const { searchParams } = req.nextUrl;
    const parsed = querySchema.safeParse({
      country: searchParams.get("country") || undefined,
      q: searchParams.get("q") || undefined,
      limit: searchParams.get("limit") || undefined,
    });
    if (!parsed.success) {
      return NextResponse.json(
        { error: "Parâmetros de busca inválidos." },
        { status: 400 },
      );
    }

    await ensureCatalogLoaded();
    const clubs = searchCatalogClubs({
      countryCode: parsed.data.country,
      query: parsed.data.q,
      limit: parsed.data.limit,
    });
    return NextResponse.json(
      { clubs },
      {
        headers: {
          "Cache-Control": "public, s-maxage=3600, stale-while-revalidate=86400",
        },
      },
    );
  } catch (err) {
    console.error("[api/catalog/clubs]", err);
    return NextResponse.json(
      { error: "Não foi possível carregar os clubes agora." },
      { status: 500 },
    );
  }
}
