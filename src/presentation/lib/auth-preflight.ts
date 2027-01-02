import { fetchWithTimeout } from "@/presentation/lib/http-timeout";

export interface PreflightResult {
  readonly ok: boolean;
  readonly error?: string;
}

/**
 * Sends form metadata (honeypot trap + elapsed time + optional signup check)
 * to the backend preflight endpoint for authoritative validation.
 */
export async function runAuthPreflight(
  email: string,
  trap: string,
  mountedAtMs: number,
  options?: { readonly mode?: "login" | "signup" | "forgot"; readonly password?: string },
): Promise<PreflightResult> {
  if (trap.trim().length > 0) {
    return {
      ok: false,
      error: "Não foi possível validar sua solicitação. Tente novamente.",
    };
  }

  try {
    const res = await fetchWithTimeout("/api/auth/preflight", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        email,
        trap,
        elapsedMs: Math.max(0, Date.now() - mountedAtMs),
        mode: options?.mode,
        password: options?.password,
      }),
    });
    if (!res.ok) {
      const json = (await res.json().catch(() => ({}))) as { error?: string };
      return {
        ok: false,
        error: json.error ?? "Verifique os dados informados e tente novamente.",
      };
    }
    return { ok: true };
  } catch {
    return {
      ok: false,
      error: "Não foi possível validar sua solicitação. Tente novamente.",
    };
  }
}
