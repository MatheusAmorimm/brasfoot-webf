import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";
import { resolveIsAdmin } from "@/infrastructure/repositories/profile-admin.repository";
import { SupabaseTransferOverrideRepository } from "@/infrastructure/repositories/supabase-transfer-override.repository";
import { createServerSupabaseClient } from "@/infrastructure/supabase/server";

export const dynamic = "force-dynamic";

const idSchema = z.string().uuid();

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
    const isAdmin = await resolveIsAdmin(client, userData.user);
    if (!isAdmin) {
      return NextResponse.json(
        { error: "Ação exclusiva para contas administradoras." },
        { status: 403 },
      );
    }

    const repo = new SupabaseTransferOverrideRepository(client);
    await repo.removeOverride(id);
    return NextResponse.json({ ok: true });
  } catch (err) {
    console.error("[api/overrides/[id] DELETE]", err);
    return NextResponse.json(
      { error: "Não foi possível remover a atualização da base." },
      { status: 500 },
    );
  }
}

