import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";
import {
  honeypotPayloadSchema,
  safeEmailSchema,
  validateHoneypot,
} from "@/domain/services/input-security";
import { loadUserProfileBundle } from "@/infrastructure/repositories/profile-bundle.repository";
import { SupabaseSaveRepository } from "@/infrastructure/repositories/supabase-save.repository";
import { SupabaseTransferOverrideRepository } from "@/infrastructure/repositories/supabase-transfer-override.repository";
import { banClientIp, recordEdgeSecurityEvent } from "@/infrastructure/security/edge-security";
import { toSafeAuthErrorMessage } from "@/infrastructure/security/safe-auth-error";
import { createServerSupabaseClient } from "@/infrastructure/supabase/server";

export const dynamic = "force-dynamic";

const bodySchema = z.object({
  email: safeEmailSchema,
  password: z.string().min(1).max(128),
  botCheck: honeypotPayloadSchema.optional(),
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

    if (parsed.data.botCheck) {
      const hp = validateHoneypot(
        parsed.data.botCheck.trap,
        0,
        parsed.data.botCheck.elapsedMs,
        300,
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

    const saveRepo = new SupabaseSaveRepository(client);
    const overrideRepo = new SupabaseTransferOverrideRepository(client);
    const [profile, saves, transferOverrides] = await Promise.all([
      loadUserProfileBundle(client, data.user),
      saveRepo.listSaveSummaries(data.user.id).catch(() => []),
      overrideRepo.listOverrides(data.user.id).catch(() => []),
    ]);

    return NextResponse.json(
      {
        ok: true,
        user: {
          id: data.user.id,
          email: data.user.email ?? parsed.data.email,
          isAdmin: profile.isAdmin,
        },
        preferredTheme: profile.preferredTheme,
        unlockedAchievements: profile.unlockedAchievements,
        saves,
        transferOverrides,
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

