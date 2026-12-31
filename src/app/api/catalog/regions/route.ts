import { NextResponse } from "next/server";
import {
  ensureCatalogLoaded,
  getCatalogRegionsSummary,
  getCatalogStats,
} from "@/infrastructure/catalog/catalog-loader";

export const dynamic = "force-dynamic";
export const maxDuration = 60;

export async function GET() {
  try {
    await ensureCatalogLoaded();
    const regions = getCatalogRegionsSummary();
    const stats = getCatalogStats();
    return NextResponse.json(
      { stats, regions },
      {
        headers: {
          "Cache-Control": "public, s-maxage=3600, stale-while-revalidate=86400",
        },
      },
    );
  } catch (err) {
    console.error("[api/catalog/regions]", err);
    return NextResponse.json(
      { error: "Não foi possível carregar os dados agora." },
      { status: 500 },
    );
  }
}
