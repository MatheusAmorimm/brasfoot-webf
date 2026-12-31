import { cookies } from "next/headers";
import { createServerClient, type CookieOptions } from "@supabase/ssr";
import type { SupabaseClient } from "@supabase/supabase-js";
import { resolveIsAdmin } from "@/infrastructure/repositories/profile-admin.repository";

/**
 * Converts persistent auth cookies into browser session-only cookies so closing
 * the browser ends the authenticated session. Preserves explicit deletion cookies
 * (`maxAge: 0` or past `expires`) used by sign-out.
 */
export function toSessionCookieOptions(options?: CookieOptions): CookieOptions {
  const isDeletion =
    options?.maxAge === 0 ||
    (options?.expires instanceof Date && options.expires.getTime() <= Date.now());

  const base: CookieOptions = {
    path: options?.path ?? "/",
    domain: options?.domain,
    sameSite: options?.sameSite ?? "lax",
    httpOnly: true,
    secure: process.env.NODE_ENV === "production",
  };

  if (isDeletion) {
    return {
      ...base,
      maxAge: 0,
      expires: new Date(0),
    };
  }
  return base;
}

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
            cookieStore.set(name, value, toSessionCookieOptions(options));
          }
        } catch {
          // Server Components cannot mutate cookies directly; route handlers handle writes.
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
