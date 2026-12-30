import { NextRequest, NextResponse } from "next/server";
import { searchCatalogClubs } from "@/infrastructure/catalog/catalog-loader";

export const dynamic = "force-dynamic";

export async function GET(req: NextRequest) {
  try {
    const { searchParams } = req.nextUrl;
    const countryCode = searchParams.get("country") ?? undefined;
    const query = searchParams.get("q") ?? undefined;
    const limitParam = Number(searchParams.get("limit") ?? "80");
    const limit = Number.isFinite(limitParam) ? limitParam : 80;

    const clubs = searchCatalogClubs({ countryCode, query, limit });
    return NextResponse.json({ clubs });
  } catch (err) {
    const message = err instanceof Error ? err.message : "Erro ao buscar clubes";
    return NextResponse.json({ error: message }, { status: 500 });
  }
}

