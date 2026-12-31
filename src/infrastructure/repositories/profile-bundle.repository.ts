import type { SupabaseClient } from "@supabase/supabase-js";
import { isAdminFromMetadata } from "@/domain/services/admin-access";
import type { ThemeId } from "@/domain/types/enums";

interface ProfileBundleUser {
  readonly id: string;
  readonly app_metadata?: Record<string, unknown>;
}

export interface UserProfileBundle {
  readonly isAdmin: boolean;
  readonly preferredTheme: ThemeId | null;
  readonly unlockedAchievements: ReadonlyArray<readonly [string, string]>;
}

function isThemeId(value: unknown): value is ThemeId {
  return value === "dark" || value === "classic" || value === "light";
}

/**
 * Fetches role, preferred theme, and achievements in a single round-trip query.
 */
export async function loadUserProfileBundle(
  client: SupabaseClient,
  user: ProfileBundleUser,
): Promise<UserProfileBundle> {
  try {
    const { data, error } = await client
      .from("profiles")
      .select("role, preferred_theme, unlocked_achievements")
      .eq("id", user.id)
      .maybeSingle();

    if (error || !data || typeof data !== "object") {
      return {
        isAdmin: isAdminFromMetadata(user.app_metadata, null),
        preferredTheme: null,
        unlockedAchievements: [],
      };
    }

    const row = data as Record<string, unknown>;
    const role = typeof row.role === "string" ? row.role : null;
    const preferredTheme = isThemeId(row.preferred_theme) ? row.preferred_theme : null;

    const entries: Array<readonly [string, string]> = [];
    if (Array.isArray(row.unlocked_achievements)) {
      for (const item of row.unlocked_achievements) {
        if (
          item &&
          typeof item === "object" &&
          "key" in item &&
          typeof item.key === "string" &&
          "unlockedAt" in item &&
          typeof item.unlockedAt === "string"
        ) {
          entries.push([item.key, item.unlockedAt]);
        }
      }
    }

    return {
      isAdmin: isAdminFromMetadata(user.app_metadata, role),
      preferredTheme,
      unlockedAchievements: entries,
    };
  } catch {
    return {
      isAdmin: isAdminFromMetadata(user.app_metadata, null),
      preferredTheme: null,
      unlockedAchievements: [],
    };
  }
}

