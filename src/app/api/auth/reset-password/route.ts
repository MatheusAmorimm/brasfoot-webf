import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";
import {
  honeypotPayloadSchema,
  safeEmailSchema,
  validateHoneypot,
} from "@/domain/services/input-security";
import { banClientIp, recordEdgeSecurityEvent } from "@/infrastructure/security/edge-security";
import { toSafeAuthErrorMessage } from "@/infrastructure/security/safe-auth-error";
import { createServerSupabaseClient } from "@/infrastructure/supabase/server";

export const dynamic = "force-dynamic";

const bodySchema = z.object({
  email: safeEmailSchema,
  botCheck: honeypotPayloadSchema.optional(),
});

export async function POST(req: NextRequest) {
  const client = await createServerSupabaseClient();
  if (!client) {
    return NextResponse.json(
      { ok: false, error: "Acesso online indisponível no momento." },
      { status: 503 },
    );
  }

  try {
    const raw: unknown = await req.json();
    const parsed = bodySchema.safeParse(raw);
    if (!parsed.success) {
      return NextResponse.json(
        { ok: false, error: "Informe um e-mail válido." },
        { status: 400 },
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
          banClientIp(req);
          void recordEdgeSecurityEvent(req, "ui_honeypot", req.nextUrl.pathname);
        } else {
          void recordEdgeSecurityEvent(req, "bot_submit_burst", req.nextUrl.pathname);
        }
        return NextResponse.json(
          { ok: false, error: "Não foi possível validar sua solicitação." },
          { status: 400 },
        );
      }
    }

    const { error } = await client.auth.resetPasswordForEmail(parsed.data.email, {
      redirectTo: `${req.nextUrl.origin}/auth/reset-password`,
    });
    if (error) {
      return NextResponse.json(
        { ok: false, error: toSafeAuthErrorMessage(error.message) },
        { status: 400 },
      );
    }

    return NextResponse.json({
      ok: true,
      message: "Se o e-mail existir, enviamos o link de recuperação.",
    });
  } catch (err) {
    console.error("[api/auth/reset-password]", err);
    return NextResponse.json(
      { ok: false, error: "Não foi possível enviar o link agora. Tente novamente." },
      { status: 500 },
    );
  }
}

