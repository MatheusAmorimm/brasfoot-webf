import { NextRequest, NextResponse } from "next/server";
import { searchCatalogPlayers } from "@/infrastructure/catalog/catalog-loader";

export const dynamic = "force-dynamic";

export async function GET(req: NextRequest) {
  try {
    const { searchParams } = req.nextUrl;
    const countryCode = searchParams.get("country") ?? undefined;
    const clubId = searchParams.get("clubId") ?? undefined;
    const query = searchParams.get("q") ?? undefined;
    const limitParam = Number(searchParams.get("limit") ?? "60");
    const limit = Number.isFinite(limitParam) ? limitParam : 60;

    const players = searchCatalogPlayers({ countryCode, clubId, query, limit });
    return NextResponse.json({ players });
  } catch (err) {
    const message = err instanceof Error ? err.message : "Erro ao buscar jogadores";
    return NextResponse.json({ error: message }, { status: 500 });
  }
}

