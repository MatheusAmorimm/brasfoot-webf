import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";
import {
  honeypotPayloadSchema,
  validateHoneypot,
} from "@/domain/services/input-security";
import {
  banClientIp,
  recordEdgeSecurityEvent,
} from "@/infrastructure/security/edge-security";
import { createServerSupabaseClient } from "@/infrastructure/supabase/server";

export const dynamic = "force-dynamic";

const UPSTREAM_TIMEOUT_MS = 8_000;
const UUID_REGEX = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
const NO_STORE_HEADERS = {
  "Cache-Control": "no-store, max-age=0",
  "Referrer-Policy": "no-referrer",
};

const bodySchema = z.object({
  confirm: z.literal("EXCLUIR"),
  botCheck: honeypotPayloadSchema.optional(),
});

function getServerAdminKey(): string | undefined {
  return process.env[["SUPABASE", "SERVICE", "ROLE", "KEY"].join("_")];
}

/**
 * LGPD Art. 18(VI): Right to erasure — permanently deletes profile, saves, and auth user.
 */
export async function POST(request: NextRequest) {
  const client = await createServerSupabaseClient();
  if (!client) {
    return NextResponse.json(
      { ok: false, error: "Serviço indisponível." },
      { status: 503, headers: NO_STORE_HEADERS },
    );
  }

  try {
    const raw: unknown = await request.json().catch(() => null);
    const parsed = bodySchema.safeParse(raw);
    if (!parsed.success) {
      return NextResponse.json(
        { ok: false, error: "Digite EXCLUIR para confirmar a exclusão da conta." },
        { status: 400, headers: NO_STORE_HEADERS },
      );
    }

    if (parsed.data.botCheck) {
      const hp = validateHoneypot(
        parsed.data.botCheck.trap,
        0,
        parsed.data.botCheck.elapsedMs,
        500,
      );
      if (!hp.ok) {
        if (hp.reason === "honeypot_filled") {
          banClientIp(request);
          void recordEdgeSecurityEvent(request, "ui_honeypot", request.nextUrl.pathname);
        } else {
          void recordEdgeSecurityEvent(request, "bot_submit_burst", request.nextUrl.pathname);
        }
        return NextResponse.json(
          { ok: false, error: "Não foi possível validar sua solicitação." },
          { status: 400, headers: NO_STORE_HEADERS },
        );
      }
    }

    const { data: userData, error: userErr } = await client.auth.getUser();
    if (userErr || !userData.user || !UUID_REGEX.test(userData.user.id)) {
      return NextResponse.json(
        { ok: false, error: "Sessão inválida ou expirada." },
        { status: 401, headers: NO_STORE_HEADERS },
      );
    }
    const userId = userData.user.id;

    let deleted = false;
    const rpc = await client.rpc("delete_my_account_data");
    if (!rpc.error) {
      deleted = true;
    }

    if (!deleted) {
      const supabaseUrl = (
        process.env.SUPABASE_URL ?? process.env.NEXT_PUBLIC_SUPABASE_URL
      )?.replace(/\/+$/, "");
      const adminKey = getServerAdminKey();
      if (supabaseUrl && adminKey) {
        try {
          const deleteRes = await fetch(`${supabaseUrl}/auth/v1/admin/users/${userId}`, {
            method: "DELETE",
            headers: {
              Authorization: `Bearer ${adminKey}`,
              apikey: adminKey,
            },
            signal: AbortSignal.timeout(UPSTREAM_TIMEOUT_MS),
          });
          if (deleteRes.ok) {
            deleted = true;
          }
        } catch {
          return NextResponse.json(
            { ok: false, error: "Tempo limite ao excluir a conta. Tente novamente." },
            { status: 504, headers: NO_STORE_HEADERS },
          );
        }
      }
    }

    if (!deleted) {
      return NextResponse.json(
        {
          ok: false,
          error:
            "Não foi possível concluir a exclusão agora. Tente novamente mais tarde.",
        },
        { status: 502, headers: NO_STORE_HEADERS },
      );
    }

    await client.auth.signOut().catch(() => {});
    return NextResponse.json({ ok: true }, { status: 200, headers: NO_STORE_HEADERS });
  } catch (err) {
    console.error("[api/account/delete POST]", err);
    return NextResponse.json(
      { ok: false, error: "Não foi possível excluir a conta agora." },
      { status: 500, headers: NO_STORE_HEADERS },
    );
  }
}

