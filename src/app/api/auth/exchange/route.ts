import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";
import { createServerSupabaseClient } from "@/infrastructure/supabase/server";

export const dynamic = "force-dynamic";

const bodySchema = z.object({
  accessToken: z.string().min(10).max(4096),
  refreshToken: z.string().min(10).max(4096),
});

export async function POST(req: NextRequest) {
  const client = await createServerSupabaseClient();
  if (!client) {
    return NextResponse.json({ ok: false }, { status: 503 });
  }

  try {
    const raw: unknown = await req.json();
    const parsed = bodySchema.safeParse(raw);
    if (!parsed.success) {
      return NextResponse.json({ ok: false }, { status: 400 });
    }

    const { error } = await client.auth.setSession({
      access_token: parsed.data.accessToken,
      refresh_token: parsed.data.refreshToken,
    });
    if (error) {
      return NextResponse.json({ ok: false }, { status: 401 });
    }

    return NextResponse.json(
      { ok: true },
      { headers: { "Cache-Control": "no-store, max-age=0" } },
    );
  } catch (err) {
    console.error("[api/auth/exchange]", err);
    return NextResponse.json({ ok: false }, { status: 500 });
  }
}

