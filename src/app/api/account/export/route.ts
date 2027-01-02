import { NextResponse } from "next/server";
import { createServerSupabaseClient } from "@/infrastructure/supabase/server";

export const dynamic = "force-dynamic";

const NO_STORE_HEADERS = {
  "Cache-Control": "no-store, max-age=0",
  "Referrer-Policy": "no-referrer",
  "X-Content-Type-Options": "nosniff",
  "Content-Disposition": 'attachment; filename="brasfoot-web-dados-lgpd.json"',
};

/**
 * LGPD Art. 18(V): Data portability / export for the authenticated user.
 */
export async function GET() {
  const client = await createServerSupabaseClient();
  if (!client) {
    return NextResponse.json(
      { error: "Serviço indisponível." },
      { status: 503, headers: { "Cache-Control": "no-store" } },
    );
  }

  try {
    const { data: userData, error: userErr } = await client.auth.getUser();
    if (userErr || !userData.user) {
      return NextResponse.json(
        { error: "Não autenticado." },
        { status: 401, headers: { "Cache-Control": "no-store" } },
      );
    }

    const rpc = await client.rpc("export_my_lgpd_data");
    if (!rpc.error && rpc.data) {
      return new NextResponse(JSON.stringify(rpc.data, null, 2), {
        status: 200,
        headers: {
          "Content-Type": "application/json; charset=utf-8",
          ...NO_STORE_HEADERS,
        },
      });
    }

    // Graceful fallback while the latest SQL migration has not yet been executed remotely.
    const uid = userData.user.id;
    const [profileRes, savesRes, overridesRes] = await Promise.all([
      client
        .from("profiles")
        .select("id, display_name, preferred_theme, role, unlocked_achievements, created_at")
        .eq("id", uid)
        .maybeSingle(),
      client
        .from("saves")
        .select(
          "id, name, game_mode, game_date, board_confidence, active_country_codes, created_at, updated_at",
        )
        .eq("user_id", uid)
        .order("updated_at", { ascending: false }),
      client
        .from("catalog_transfer_overrides")
        .select("id", { count: "exact", head: true })
        .eq("user_id", uid),
    ]);

    const payload = {
      exported_at: new Date().toISOString(),
      profile: profileRes.data ?? null,
      saves: savesRes.data ?? [],
      overrides_count: overridesRes.count ?? 0,
    };

    return new NextResponse(JSON.stringify(payload, null, 2), {
      status: 200,
      headers: {
        "Content-Type": "application/json; charset=utf-8",
        ...NO_STORE_HEADERS,
      },
    });
  } catch (err) {
    console.error("[api/account/export GET]", err);
    return NextResponse.json(
      { error: "Não foi possível exportar seus dados agora." },
      { status: 500, headers: { "Cache-Control": "no-store" } },
    );
  }
}

