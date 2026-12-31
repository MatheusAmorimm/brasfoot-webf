import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";
import { jsonGzipResponse } from "@/infrastructure/http/json-response";
import { SupabaseSaveRepository } from "@/infrastructure/repositories/supabase-save.repository";
import { createServerSupabaseClient } from "@/infrastructure/supabase/server";

export const dynamic = "force-dynamic";
export const maxDuration = 60;

const idSchema = z.string().uuid();

export async function GET(
  _req: NextRequest,
  context: { params: Promise<{ id: string }> },
) {
  const client = await createServerSupabaseClient();
  if (!client) {
    return NextResponse.json({ error: "Serviço indisponível." }, { status: 503 });
  }

  try {
    const { id } = await context.params;
    if (!idSchema.safeParse(id).success) {
      return NextResponse.json({ error: "Identificador inválido." }, { status: 400 });
    }

    const { data: userData, error: userErr } = await client.auth.getUser();
    if (userErr || !userData.user) {
      return NextResponse.json({ error: "Não autenticado." }, { status: 401 });
    }

    const repo = new SupabaseSaveRepository(client);
    const save = await repo.getSave(id);
    if (!save) {
      return NextResponse.json({ error: "Carreira não encontrada." }, { status: 404 });
    }
    return jsonGzipResponse({ save });
  } catch (err) {
    console.error("[api/saves/[id] GET]", err);
    return NextResponse.json(
      { error: "Não foi possível abrir a carreira agora." },
      { status: 500 },
    );
  }
}

export async function DELETE(
  _req: NextRequest,
  context: { params: Promise<{ id: string }> },
) {
  const client = await createServerSupabaseClient();
  if (!client) {
    return NextResponse.json({ error: "Serviço indisponível." }, { status: 503 });
  }

  try {
    const { id } = await context.params;
    if (!idSchema.safeParse(id).success) {
      return NextResponse.json({ error: "Identificador inválido." }, { status: 400 });
    }

    const { data: userData, error: userErr } = await client.auth.getUser();
    if (userErr || !userData.user) {
      return NextResponse.json({ error: "Não autenticado." }, { status: 401 });
    }

    const repo = new SupabaseSaveRepository(client);
    await repo.deleteSave(id);
    return NextResponse.json({ ok: true });
  } catch (err) {
    console.error("[api/saves/[id] DELETE]", err);
    return NextResponse.json(
      { error: "Não foi possível remover a carreira agora." },
      { status: 500 },
    );
  }
}

