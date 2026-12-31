import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";
import { saveCloudAchievements } from "@/infrastructure/repositories/profile-achievements.repository";
import { createServerSupabaseClient } from "@/infrastructure/supabase/server";

export const dynamic = "force-dynamic";

const bodySchema = z.object({
  entries: z.array(z.tuple([z.string().min(1).max(80), z.string().min(1).max(40)])).max(200),
});

export async function PUT(req: NextRequest) {
  const client = await createServerSupabaseClient();
  if (!client) {
    return NextResponse.json({ ok: false }, { status: 503 });
  }

  try {
    const raw: unknown = await req.json();
    const parsed = bodySchema.safeParse(raw);
    if (!parsed.success) {
      return NextResponse.json({ error: "Dados inválidos." }, { status: 400 });
    }
    const { data: userData, error: userErr } = await client.auth.getUser();
    if (userErr || !userData.user) {
      return NextResponse.json({ error: "Não autenticado." }, { status: 401 });
    }

    await saveCloudAchievements(client, new Map(parsed.data.entries));
    return NextResponse.json({ ok: true });
  } catch (err) {
    console.error("[api/profile/achievements PUT]", err);
    return NextResponse.json({ ok: false }, { status: 500 });
  }
}

