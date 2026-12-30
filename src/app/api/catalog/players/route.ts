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
    console.error("[api/catalog/players]", err);
    return NextResponse.json(
      { error: "Não foi possível carregar os atletas agora." },
      { status: 500 },
    );
  }
}
