import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";
import { saveCloudTheme } from "@/infrastructure/repositories/profile-preferences.repository";
import { createServerSupabaseClient } from "@/infrastructure/supabase/server";

export const dynamic = "force-dynamic";

const bodySchema = z.object({
  theme: z.enum(["dark", "classic", "light"]),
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
      return NextResponse.json({ error: "Preferência inválida." }, { status: 400 });
    }
    const { data: userData, error: userErr } = await client.auth.getUser();
    if (userErr || !userData.user) {
      return NextResponse.json({ error: "Não autenticado." }, { status: 401 });
    }

    await saveCloudTheme(client, parsed.data.theme);
    return NextResponse.json({ ok: true });
  } catch (err) {
    console.error("[api/profile/preferences PUT]", err);
    return NextResponse.json({ ok: false }, { status: 500 });
  }
}

