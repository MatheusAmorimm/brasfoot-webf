import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";
import {
  honeypotPayloadSchema,
  safeEmailSchema,
  validateHoneypot,
} from "@/domain/services/input-security";
import { isPasswordPolicyValid } from "@/domain/services/password-policy";
import { banClientIp, recordEdgeSecurityEvent } from "@/infrastructure/security/edge-security";

export const dynamic = "force-dynamic";

const preflightSchema = honeypotPayloadSchema.extend({
  email: safeEmailSchema,
  mode: z.enum(["login", "signup", "forgot"]).optional(),
  password: z.string().max(128).optional(),
});

export async function POST(req: NextRequest) {
  try {
    const raw: unknown = await req.json();
    const parsed = preflightSchema.safeParse(raw);
    if (!parsed.success) {
      return NextResponse.json(
        { error: "Verifique os dados informados e tente novamente." },
        { status: 400 },
      );
    }

    const hp = validateHoneypot(parsed.data.trap, 0, parsed.data.elapsedMs, 800);
    if (!hp.ok) {
      if (hp.reason === "honeypot_filled") {
        banClientIp(req);
        void recordEdgeSecurityEvent(req, "ui_honeypot", req.nextUrl.pathname);
      } else {
        void recordEdgeSecurityEvent(req, "bot_submit_burst", req.nextUrl.pathname);
      }
      return NextResponse.json(
        { error: "Não foi possível validar sua solicitação." },
        { status: 400 },
      );
    }

    if (
      parsed.data.mode === "signup" &&
      parsed.data.password !== undefined &&
      !isPasswordPolicyValid(parsed.data.password)
    ) {
      return NextResponse.json(
        { error: "Sua senha ainda não atende a todos os requisitos de segurança." },
        { status: 400 },
      );
    }

    return NextResponse.json({ ok: true });
  } catch {
    return NextResponse.json(
      { error: "Solicitação inválida." },
      { status: 400 },
    );
  }
}

