import { cookies } from "next/headers";
import { createServerClient } from "@supabase/ssr";
import type { SupabaseClient } from "@supabase/supabase-js";
import { resolveIsAdmin } from "@/infrastructure/repositories/profile-admin.repository";

export async function createServerSupabaseClient(): Promise<SupabaseClient | null> {
  const url = process.env.NEXT_PUBLIC_SUPABASE_URL;
  const key = process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY;
  if (!url || !key) return null;

  const cookieStore = await cookies();
  return createServerClient(url, key, {
    cookies: {
      getAll() {
        return cookieStore.getAll();
      },
      setAll(cookiesToSet) {
        try {
          for (const { name, value, options } of cookiesToSet) {
            cookieStore.set(name, value, options);
          }
        } catch {
          // Server Components cannot mutate cookies directly; middleware handles refresh.
        }
      },
    },
  });
}

export interface VerifiedServerSession {
  readonly authenticated: boolean;
  readonly userId: string | null;
  readonly isAdmin: boolean;
}

/**
 * Validates the user JWT directly against Supabase Auth (never trusts getSession alone).
 */
export async function getVerifiedAuthUser(): Promise<VerifiedServerSession> {
  const client = await createServerSupabaseClient();
  if (!client) {
    return { authenticated: false, userId: null, isAdmin: false };
  }
  const { data, error } = await client.auth.getUser();
  if (error || !data.user) {
    return { authenticated: false, userId: null, isAdmin: false };
  }
  const isAdmin = await resolveIsAdmin(client, data.user);
  return {
    authenticated: true,
    userId: data.user.id,
    isAdmin,
  };
}
