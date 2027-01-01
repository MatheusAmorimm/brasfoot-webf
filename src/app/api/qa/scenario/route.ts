import { NextRequest, NextResponse } from "next/server";
import {
  qaScenarioSchema,
  runQaScenario,
} from "@/application/use-cases/run-qa-scenario.use-case";
import { resolveIsAdmin } from "@/infrastructure/repositories/profile-admin.repository";
import { createServerSupabaseClient } from "@/infrastructure/supabase/server";

export const dynamic = "force-dynamic";

export async function POST(req: NextRequest) {
  if (
    process.env.NODE_ENV !== "development" ||
    Boolean(process.env.VERCEL) ||
    Boolean(process.env.VERCEL_ENV)
  ) {
    return NextResponse.json({ error: "Não encontrado." }, { status: 404 });
  }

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
    const parsed = qaScenarioSchema.safeParse(raw);
    if (!parsed.success) {
      return NextResponse.json(
        { error: "Parâmetros de cenário de QA inválidos." },
        { status: 400 },
      );
    }

    const result = runQaScenario(parsed.data);
    return NextResponse.json(result, { headers: { "Cache-Control": "no-store" } });
  } catch (err) {
    console.error("[api/qa/scenario POST]", err);
    return NextResponse.json(
      { error: "Não foi possível executar o cenário de QA." },
      { status: 500 },
    );
  }
}

