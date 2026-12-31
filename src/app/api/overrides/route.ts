import { NextRequest, NextResponse } from "next/server";
import { transferOverrideSchema } from "@/application/use-cases/apply-transfer-override.use-case";
import { resolveIsAdmin } from "@/infrastructure/repositories/profile-admin.repository";
import { SupabaseTransferOverrideRepository } from "@/infrastructure/repositories/supabase-transfer-override.repository";
import { createServerSupabaseClient } from "@/infrastructure/supabase/server";

export const dynamic = "force-dynamic";

export async function GET() {
  const client = await createServerSupabaseClient();
  if (!client) {
    return NextResponse.json({ overrides: [] }, { headers: { "Cache-Control": "no-store" } });
  }

  try {
    const { data: userData, error: userErr } = await client.auth.getUser();
    if (userErr || !userData.user) {
      return NextResponse.json({ error: "Não autenticado." }, { status: 401 });
    }
    const repo = new SupabaseTransferOverrideRepository(client);
    const overrides = await repo.listOverrides();
    return NextResponse.json({ overrides }, { headers: { "Cache-Control": "no-store" } });
  } catch (err) {
    console.error("[api/overrides GET]", err);
    return NextResponse.json(
      { error: "Não foi possível carregar as atualizações da base." },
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
    const isAdmin = await resolveIsAdmin(client, userData.user);
    if (!isAdmin) {
      return NextResponse.json(
        { error: "Ação exclusiva para contas administradoras." },
        { status: 403 },
      );
    }

    const raw: unknown = await req.json();
    const parsed = transferOverrideSchema.safeParse(raw);
    if (!parsed.success) {
      return NextResponse.json({ error: "Dados de atualização inválidos." }, { status: 400 });
    }

    const repo = new SupabaseTransferOverrideRepository(client);
    await repo.addOverride(parsed.data);
    return NextResponse.json({ ok: true });
  } catch (err) {
    console.error("[api/overrides POST]", err);
    return NextResponse.json(
      { error: "Não foi possível salvar a atualização da base." },
      { status: 500 },
    );
  }
}

