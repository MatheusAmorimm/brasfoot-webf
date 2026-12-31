import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";
import { searchTransferMarket } from "@/application/use-cases/search-transfer-market.use-case";
import type { GameSave } from "@/domain/entities/save";
import { jsonGzipResponse } from "@/infrastructure/http/json-response";
import { readJsonBody } from "@/infrastructure/http/read-json-body";

export const dynamic = "force-dynamic";
export const maxDuration = 60;

const filtersSchema = z.object({
  query: z.string().max(100).optional(),
  position: z.string().max(10).optional(),
  listingStatus: z
    .enum(["all", "transfer_listed", "loan_listed", "free_agent", "not_listed", "expiring"])
    .optional(),
  willingness: z.enum(["all", "interested"]).optional(),
  nationality: z.string().max(8).optional(),
  ageBracket: z.enum(["all", "u21", "prime", "veteran"]).optional(),
  minOvr: z.number().int().min(1).max(99).optional(),
  maxPrice: z.number().min(0).max(2_000_000_000).optional(),
  sortBy: z.enum(["ovr", "potential", "price_asc", "age_asc", "willingness"]).optional(),
  limit: z.number().int().min(10).max(80).optional(),
});

const bodySchema = z.object({
  save: z.object({ id: z.string().min(1), world: z.object({}).passthrough() }).passthrough(),
  filters: filtersSchema.optional(),
});

export async function POST(req: NextRequest) {
  try {
    const raw: unknown = await readJsonBody(req);
    const parsed = bodySchema.safeParse(raw);
    if (!parsed.success) {
      return NextResponse.json({ error: "Filtros de busca inválidos." }, { status: 400 });
    }
    const result = searchTransferMarket(
      parsed.data.save as unknown as GameSave,
      parsed.data.filters ?? {},
    );
    return jsonGzipResponse(result);
  } catch (err) {
    console.error("[api/game/market/search]", err);
    return NextResponse.json(
      { error: "Não foi possível consultar o mercado agora." },
      { status: 500 },
    );
  }
}
