import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";
import {
  honeypotPayloadSchema,
  validateHoneypot,
} from "@/domain/services/input-security";
import { isPasswordPolicyValid } from "@/domain/services/password-policy";
import { banClientIp, recordEdgeSecurityEvent } from "@/infrastructure/security/edge-security";
import { toSafeAuthErrorMessage } from "@/infrastructure/security/safe-auth-error";
import { createServerSupabaseClient } from "@/infrastructure/supabase/server";

export const dynamic = "force-dynamic";

const bodySchema = z.object({
  mode: z.enum(["recovery", "change"]).default("recovery"),
  currentPassword: z.string().min(1).max(128).optional(),
  newPassword: z.string().min(8).max(128),
  botCheck: honeypotPayloadSchema.optional(),
});

const NO_STORE_HEADERS = { "Cache-Control": "no-store, max-age=0" };

export async function POST(req: NextRequest) {
  const client = await createServerSupabaseClient();
  if (!client) {
    return NextResponse.json(
      { ok: false, error: "Acesso online indisponível no momento." },
      { status: 503, headers: NO_STORE_HEADERS },
    );
  }

  try {
    const raw: unknown = await req.json();
    const parsed = bodySchema.safeParse(raw);
    if (!parsed.success) {
      return NextResponse.json(
        { ok: false, error: "Verifique os dados informados e tente novamente." },
        { status: 400, headers: NO_STORE_HEADERS },
      );
    }

    if (parsed.data.botCheck) {
      const hp = validateHoneypot(
        parsed.data.botCheck.trap,
        0,
        parsed.data.botCheck.elapsedMs,
        400,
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
          { status: 400, headers: NO_STORE_HEADERS },
        );
      }
    }

    const { data: userData, error: userError } = await client.auth.getUser();
    if (userError || !userData.user) {
      return NextResponse.json(
        { ok: false, error: "Sessão inválida ou expirada. Tente novamente." },
        { status: 401, headers: NO_STORE_HEADERS },
      );
    }

    if (!isPasswordPolicyValid(parsed.data.newPassword)) {
      return NextResponse.json(
        { ok: false, error: "Sua senha ainda não atende a todos os requisitos de segurança." },
        { status: 400, headers: NO_STORE_HEADERS },
      );
    }

    if (parsed.data.mode === "change") {
      if (!parsed.data.currentPassword) {
        return NextResponse.json(
          { ok: false, error: "Informe sua senha atual." },
          { status: 400, headers: NO_STORE_HEADERS },
        );
      }
      if (!userData.user.email) {
        return NextResponse.json(
          { ok: false, error: "Sua conta não possui e-mail associado para troca de senha." },
          { status: 400, headers: NO_STORE_HEADERS },
        );
      }
      if (parsed.data.newPassword === parsed.data.currentPassword) {
        return NextResponse.json(
          { ok: false, error: "A nova senha precisa ser diferente da senha atual." },
          { status: 400, headers: NO_STORE_HEADERS },
        );
      }

      const { error: verifyErr } = await client.auth.signInWithPassword({
        email: userData.user.email,
        password: parsed.data.currentPassword,
      });
      if (verifyErr) {
        const lower = verifyErr.message.toLowerCase();
        const isWrongPass =
          lower.includes("invalid login credentials") ||
          lower.includes("invalid_credentials");
        return NextResponse.json(
          {
            ok: false,
            error: isWrongPass
              ? "Senha atual incorreta."
              : toSafeAuthErrorMessage(verifyErr.message),
          },
          { status: isWrongPass ? 401 : 400, headers: NO_STORE_HEADERS },
        );
      }

      const { error } = await client.auth.updateUser({ password: parsed.data.newPassword });
      if (error) {
        return NextResponse.json(
          { ok: false, error: toSafeAuthErrorMessage(error.message) },
          { status: 400, headers: NO_STORE_HEADERS },
        );
      }

      return NextResponse.json(
        {
          ok: true,
          signedOut: false,
          message: "Senha alterada com sucesso!",
        },
        { headers: NO_STORE_HEADERS },
      );
    }

    const { error } = await client.auth.updateUser({ password: parsed.data.newPassword });
    if (error) {
      return NextResponse.json(
        { ok: false, error: toSafeAuthErrorMessage(error.message) },
        { status: 400, headers: NO_STORE_HEADERS },
      );
    }

    // End the temporary recovery session so the user must explicitly sign in with the new password.
    await client.auth.signOut().catch(() => {});

    return NextResponse.json(
      {
        ok: true,
        signedOut: true,
        message: "Senha redefinida com sucesso! Faça login com sua nova senha.",
      },
      { headers: NO_STORE_HEADERS },
    );
  } catch (err) {
    console.error("[api/auth/update-password]", err);
    return NextResponse.json(
      { ok: false, error: "Não foi possível atualizar a senha agora." },
      { status: 500, headers: NO_STORE_HEADERS },
    );
  }
}

