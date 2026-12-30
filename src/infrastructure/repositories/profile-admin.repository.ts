import type { SupabaseClient } from "@supabase/supabase-js";
import { isAdminFromMetadata } from "@/domain/services/admin-access";

interface AdminCheckUser {
  readonly id: string;
  readonly app_metadata?: Record<string, unknown>;
}

/**
 * Resolves whether the signed-in account has administrator access (fail-closed).
 */
export async function resolveIsAdmin(
  client: SupabaseClient,
  user: AdminCheckUser,
): Promise<boolean> {
  try {
    const { data, error } = await client
      .from("profiles")
      .select("role")
      .eq("id", user.id)
      .maybeSingle();

    if (error) {
      return isAdminFromMetadata(user.app_metadata, null);
    }

    const role =
      data && typeof data === "object" && "role" in data && typeof data.role === "string"
        ? data.role
        : null;

    return isAdminFromMetadata(user.app_metadata, role);
  } catch {
    return isAdminFromMetadata(user.app_metadata, null);
  }
}

