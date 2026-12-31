import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";
import { isPasswordPolicyValid } from "@/domain/services/password-policy";
import { toSafeAuthErrorMessage } from "@/infrastructure/security/safe-auth-error";
import { createServerSupabaseClient } from "@/infrastructure/supabase/server";

export const dynamic = "force-dynamic";

const bodySchema = z.object({
  newPassword: z.string().min(8).max(128),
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
    if (!parsed.success || !isPasswordPolicyValid(parsed.data.newPassword)) {
      return NextResponse.json(
        { ok: false, error: "Sua senha ainda não atende a todos os requisitos de segurança." },
        { status: 400 },
      );
    }

    const { error } = await client.auth.updateUser({ password: parsed.data.newPassword });
    if (error) {
      return NextResponse.json(
        { ok: false, error: toSafeAuthErrorMessage(error.message) },
        { status: 400 },
      );
    }

    return NextResponse.json({
      ok: true,
      message: "Senha atualizada com sucesso!",
    });
  } catch (err) {
    console.error("[api/auth/update-password]", err);
    return NextResponse.json(
      { ok: false, error: "Não foi possível atualizar a senha agora." },
      { status: 500 },
    );
  }
}

