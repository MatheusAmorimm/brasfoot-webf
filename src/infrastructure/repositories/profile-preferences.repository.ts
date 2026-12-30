import type { SupabaseClient } from "@supabase/supabase-js";
import type { ThemeId } from "@/domain/types/enums";

function isThemeId(value: unknown): value is ThemeId {
  return value === "dark" || value === "classic" || value === "light";
}

export async function loadCloudTheme(
  client: SupabaseClient,
): Promise<ThemeId | null> {
  try {
    const { data: userData } = await client.auth.getUser();
    if (!userData.user) return null;
    const { data } = await client
      .from("profiles")
      .select("preferred_theme")
      .eq("id", userData.user.id)
      .maybeSingle();
    const raw =
      data && typeof data === "object" && "preferred_theme" in data
        ? data.preferred_theme
        : null;
    return isThemeId(raw) ? raw : null;
  } catch {
    return null;
  }
}

export async function saveCloudTheme(
  client: SupabaseClient,
  theme: ThemeId,
): Promise<void> {
  try {
    const { data: userData } = await client.auth.getUser();
    if (!userData.user) return;
    await client.from("profiles").upsert(
      {
        id: userData.user.id,
        preferred_theme: theme,
        updated_at: new Date().toISOString(),
      },
      { onConflict: "id" },
    );
  } catch {
    // Non-critical preference sync failure should not interrupt gameplay.
  }
}

