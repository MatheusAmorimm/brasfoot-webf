import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";
import { safeSearchQuerySchema } from "@/domain/services/input-security";
import {
  ensureCatalogLoaded,
  searchCatalogPlayers,
} from "@/infrastructure/catalog/catalog-loader";

export const dynamic = "force-dynamic";
export const maxDuration = 60;

const querySchema = z.object({
  country: z.string().regex(/^[A-Za-z]{2,5}$/).optional(),
  clubId: z.string().uuid().optional(),
  q: safeSearchQuerySchema.optional(),
  limit: z.coerce.number().int().min(1).max(200).default(60),
});

export async function GET(req: NextRequest) {
  try {
    const { searchParams } = req.nextUrl;
    const parsed = querySchema.safeParse({
      country: searchParams.get("country") || undefined,
      clubId: searchParams.get("clubId") || undefined,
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
    const players = searchCatalogPlayers({
      countryCode: parsed.data.country,
      clubId: parsed.data.clubId,
      query: parsed.data.q,
      limit: parsed.data.limit,
    });
    return NextResponse.json({ players });
  } catch (err) {
    console.error("[api/catalog/players]", err);
    return NextResponse.json(
      { error: "Não foi possível carregar os atletas agora." },
      { status: 500 },
    );
  }
}
