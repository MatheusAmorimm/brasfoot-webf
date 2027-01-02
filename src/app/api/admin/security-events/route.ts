import { NextResponse } from "next/server";
import {
  createServerSupabaseClient,
  getVerifiedAuthUser,
} from "@/infrastructure/supabase/server";

export const dynamic = "force-dynamic";

const NO_STORE_HEADERS = {
  "Cache-Control": "no-store, max-age=0",
  "Referrer-Policy": "no-referrer",
};

const EMPTY_TELEMETRY = {
  hits_24h: 0,
  hits_7d: 0,
  total_events: 0,
  recent_events: [],
};

export async function GET() {
  const session = await getVerifiedAuthUser();
  if (!session.authenticated) {
    return NextResponse.json(
      { error: "Não autenticado." },
      { status: 401, headers: NO_STORE_HEADERS },
    );
  }
  if (!session.isAdmin) {
    return NextResponse.json(
      { error: "Ação exclusiva para contas administradoras." },
      { status: 403, headers: NO_STORE_HEADERS },
    );
  }

  const client = await createServerSupabaseClient();
  if (!client) {
    return NextResponse.json(
      { ok: true, migrationPending: true, telemetry: EMPTY_TELEMETRY },
      { status: 200, headers: NO_STORE_HEADERS },
    );
  }

  try {
    const { data, error } = await client.rpc("get_security_telemetry");
    if (error || !data) {
      return NextResponse.json(
        { ok: true, migrationPending: true, telemetry: EMPTY_TELEMETRY },
        { status: 200, headers: NO_STORE_HEADERS },
      );
    }

    return NextResponse.json(
      { ok: true, migrationPending: false, telemetry: data },
      { status: 200, headers: NO_STORE_HEADERS },
    );
  } catch (err) {
    console.error("[api/admin/security-events GET]", err);
    return NextResponse.json(
      { ok: true, migrationPending: true, telemetry: EMPTY_TELEMETRY },
      { status: 200, headers: NO_STORE_HEADERS },
    );
  }
}

