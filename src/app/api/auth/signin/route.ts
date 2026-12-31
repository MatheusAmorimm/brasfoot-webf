import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";
import { safeEmailSchema } from "@/domain/services/input-security";
import { loadCloudAchievements } from "@/infrastructure/repositories/profile-achievements.repository";
import { resolveIsAdmin } from "@/infrastructure/repositories/profile-admin.repository";
import { loadCloudTheme } from "@/infrastructure/repositories/profile-preferences.repository";
import { toSafeAuthErrorMessage } from "@/infrastructure/security/safe-auth-error";
import { createServerSupabaseClient } from "@/infrastructure/supabase/server";

export const dynamic = "force-dynamic";

const bodySchema = z.object({
  email: safeEmailSchema,
  password: z.string().min(1).max(128),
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
    if (!parsed.success) {
      return NextResponse.json(
        { ok: false, error: "E-mail ou senha inválidos." },
        { status: 400 },
      );
    }

    const { data, error } = await client.auth.signInWithPassword({
      email: parsed.data.email,
      password: parsed.data.password,
    });
    if (error || !data.user) {
      return NextResponse.json(
        { ok: false, error: toSafeAuthErrorMessage(error?.message) },
        { status: 401 },
      );
    }

    const [isAdmin, preferredTheme, achMap] = await Promise.all([
      resolveIsAdmin(client, data.user),
      loadCloudTheme(client),
      loadCloudAchievements(client),
    ]);

    return NextResponse.json(
      {
        ok: true,
        user: {
          id: data.user.id,
          email: data.user.email ?? parsed.data.email,
          isAdmin,
        },
        preferredTheme,
        unlockedAchievements: [...achMap.entries()],
      },
      { headers: { "Cache-Control": "no-store, max-age=0" } },
    );
  } catch (err) {
    console.error("[api/auth/signin]", err);
    return NextResponse.json(
      { ok: false, error: "Não foi possível concluir o acesso agora. Tente novamente." },
      { status: 500 },
    );
  }
}

