import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";
import { safeEmailSchema } from "@/domain/services/input-security";
import { isPasswordPolicyValid } from "@/domain/services/password-policy";
import { resolveIsAdmin } from "@/infrastructure/repositories/profile-admin.repository";
import { toSafeAuthErrorMessage } from "@/infrastructure/security/safe-auth-error";
import { createServerSupabaseClient } from "@/infrastructure/supabase/server";

export const dynamic = "force-dynamic";

const bodySchema = z.object({
  email: safeEmailSchema,
  password: z.string().min(8).max(128),
});

export async function POST(req: NextRequest) {
  const client = await createServerSupabaseClient();
  if (!client) {
    return NextResponse.json(
      { ok: false, error: "Acesso online indisponível no momento. Use o modo offline." },
      { status: 503 },
    );
  }

  try {
    const raw: unknown = await req.json();
    const parsed = bodySchema.safeParse(raw);
    if (!parsed.success || !isPasswordPolicyValid(parsed.data.password)) {
      return NextResponse.json(
        { ok: false, error: "Sua senha ainda não atende a todos os requisitos de segurança." },
        { status: 400 },
      );
    }

    const { data, error } = await client.auth.signUp({
      email: parsed.data.email,
      password: parsed.data.password,
      options: { emailRedirectTo: `${req.nextUrl.origin}/` },
    });
    if (error) {
      return NextResponse.json(
        { ok: false, error: toSafeAuthErrorMessage(error.message) },
        { status: 400 },
      );
    }

    if (data.session && data.user) {
      const isAdmin = await resolveIsAdmin(client, data.user);
      return NextResponse.json(
        {
          ok: true,
          signedIn: true,
          user: {
            id: data.user.id,
            email: data.user.email ?? parsed.data.email,
            isAdmin,
          },
          message: "Conta criada! Bom jogo!",
        },
        { headers: { "Cache-Control": "no-store, max-age=0" } },
      );
    }

    return NextResponse.json(
      {
        ok: true,
        signedIn: false,
        message: "Quase lá! Confira seu e-mail para ativar sua conta.",
      },
      { headers: { "Cache-Control": "no-store, max-age=0" } },
    );
  } catch (err) {
    console.error("[api/auth/signup]", err);
    return NextResponse.json(
      { ok: false, error: "Não foi possível concluir o cadastro agora. Tente novamente." },
      { status: 500 },
    );
  }
}

