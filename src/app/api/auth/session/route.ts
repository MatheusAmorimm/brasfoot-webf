import { NextResponse } from "next/server";
import { loadUserProfileBundle } from "@/infrastructure/repositories/profile-bundle.repository";
import { createServerSupabaseClient } from "@/infrastructure/supabase/server";

export const dynamic = "force-dynamic";

/**
 * Returns minimal server-verified session state (validates JWT with Auth server).
 * Never returns raw access/refresh tokens or backend endpoints to the client.
 */
export async function GET() {
  const client = await createServerSupabaseClient();
  if (!client) {
    return NextResponse.json(
      {
        supabaseEnabled: false,
        authenticated: false,
        user: null,
        preferredTheme: null,
        unlockedAchievements: [],
      },
      { headers: { "Cache-Control": "no-store, max-age=0" } },
    );
  }

  try {
    const { data, error } = await client.auth.getUser();
    if (error || !data.user) {
      return NextResponse.json(
        {
          supabaseEnabled: true,
          authenticated: false,
          user: null,
          preferredTheme: null,
          unlockedAchievements: [],
        },
        { headers: { "Cache-Control": "no-store, max-age=0" } },
      );
    }

    const profile = await loadUserProfileBundle(client, data.user);

    return NextResponse.json(
      {
        supabaseEnabled: true,
        authenticated: true,
        user: {
          id: data.user.id,
          email: data.user.email ?? "usuário",
          isAdmin: profile.isAdmin,
        },
        preferredTheme: profile.preferredTheme,
        unlockedAchievements: profile.unlockedAchievements,
      },
      { headers: { "Cache-Control": "no-store, max-age=0" } },
    );
  } catch (err) {
    console.error("[api/auth/session]", err);
    return NextResponse.json(
      {
        supabaseEnabled: true,
        authenticated: false,
        user: null,
        preferredTheme: null,
        unlockedAchievements: [],
      },
      { headers: { "Cache-Control": "no-store, max-age=0" } },
    );
  }
}

