import { validateHoneypot } from "@/domain/services/input-security";

export interface PreflightResult {
  readonly ok: boolean;
  readonly error?: string;
}

export async function runAuthPreflight(
  email: string,
  trap: string,
  mountedAtMs: number,
): Promise<PreflightResult> {
  const localCheck = validateHoneypot(trap, mountedAtMs, Date.now(), 800);
  if (!localCheck.ok) {
    return {
      ok: false,
      error: "Não foi possível validar sua solicitação. Tente novamente.",
    };
  }

  try {
    const res = await fetch("/api/auth/preflight", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        email,
        trap,
        elapsedMs: Math.max(0, Date.now() - mountedAtMs),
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
    return { ok: true };
  }
}

