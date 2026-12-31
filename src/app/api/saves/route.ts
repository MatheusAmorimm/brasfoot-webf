import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";
import { extractSaveSummary } from "@/application/dtos/save-summary.dto";
import type { GameSave } from "@/domain/entities/save";
import { readJsonBody } from "@/infrastructure/http/read-json-body";
import { SupabaseSaveRepository } from "@/infrastructure/repositories/supabase-save.repository";
import { createServerSupabaseClient } from "@/infrastructure/supabase/server";

export const dynamic = "force-dynamic";
export const maxDuration = 60;

const saveBodySchema = z.object({
  save: z
    .object({
      id: z.string().uuid(),
      name: z.string().min(1).max(120),
      gameMode: z.enum(["classic", "realistic"]),
      currentDate: z.string().regex(/^\d{4}-\d{2}-\d{2}$/),
      world: z.object({}).passthrough(),
    })
    .passthrough(),
});

export async function GET() {
  const client = await createServerSupabaseClient();
  if (!client) {
    return NextResponse.json({ saves: [] }, { headers: { "Cache-Control": "no-store" } });
  }

  try {
    const { data: userData, error: userErr } = await client.auth.getUser();
    if (userErr || !userData.user) {
      return NextResponse.json({ error: "Não autenticado." }, { status: 401 });
    }
    const repo = new SupabaseSaveRepository(client);
    const saves = await repo.listSaveSummaries(userData.user.id);
    return NextResponse.json({ saves }, { headers: { "Cache-Control": "no-store" } });
  } catch (err) {
    console.error("[api/saves GET]", err);
    return NextResponse.json(
      { error: "Não foi possível carregar suas carreiras agora." },
      { status: 500 },
    );
  }
}

export async function POST(req: NextRequest) {
  const client = await createServerSupabaseClient();
  if (!client) {
    return NextResponse.json({ error: "Serviço indisponível." }, { status: 503 });
  }

  try {
    const { data: userData, error: userErr } = await client.auth.getUser();
    if (userErr || !userData.user) {
      return NextResponse.json({ error: "Não autenticado." }, { status: 401 });
    }

    const raw: unknown = await readJsonBody(req);
    const parsed = saveBodySchema.safeParse(raw);
    if (!parsed.success) {
      return NextResponse.json({ error: "Dados de carreira inválidos." }, { status: 400 });
    }

    const gameSave = parsed.data.save as unknown as GameSave;
    const repo = new SupabaseSaveRepository(client);
    await repo.save(gameSave, userData.user.id);

    return NextResponse.json(
      { ok: true, summary: extractSaveSummary(gameSave) },
      { headers: { "Cache-Control": "no-store" } },
    );
  } catch (err) {
    console.error("[api/saves POST]", err);
    return NextResponse.json(
      { error: "Não foi possível salvar sua carreira agora." },
      { status: 500 },
    );
  }
}

