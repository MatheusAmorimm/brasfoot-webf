import { NextResponse } from "next/server";
import {
  getCatalogRegionsSummary,
  getCatalogStats,
} from "@/infrastructure/catalog/catalog-loader";

export const dynamic = "force-dynamic";

export async function GET() {
  try {
    const regions = getCatalogRegionsSummary();
    const stats = getCatalogStats();
    return NextResponse.json({ stats, regions });
  } catch (err) {
    const message = err instanceof Error ? err.message : "Erro ao carregar regiões";
    return NextResponse.json({ error: message }, { status: 500 });
  }
}

