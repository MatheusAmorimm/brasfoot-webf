// Shared Edge/Serverless security helpers using only standard Web APIs (Edge Runtime safe).
// Provides IP banning, SHA-256 salted IP hashing, strict exact-host Origin checks,
// decoy scanner route matching, hardened JSON responses, and optional telemetry reporting.

const MAX_BUCKETS = 4096;
export const DEFAULT_BAN_DURATION_MS = 30 * 60_000;

const bannedIps = new Map<string, number>();

const DECOY_EXACT_PATHS: ReadonlySet<string> = new Set([
  "/admin",
  "/wp-admin",
  "/wp-login.php",
  "/phpmyadmin",
  "/.env",
  "/.git",
  "/api/debug",
  "/api/graphql",
  "/api/config",
  "/api/v1/users",
]);

const DECOY_PREFIXES: readonly string[] = [
  "/admin/",
  "/wp-admin/",
  "/phpmyadmin/",
  "/.env.",
  "/.git/",
];

function getServerAdminKey(): string | undefined {
  return process.env[["SUPABASE", "SERVICE", "ROLE", "KEY"].join("_")];
}

export function getClientIp(request: Request): string {
  const forwarded = request.headers.get("x-forwarded-for");
  if (forwarded) {
    const first = forwarded.split(",")[0]?.trim();
    if (first) return first;
  }
  return request.headers.get("x-real-ip")?.trim() || "unknown";
}

export async function hashClientIp(request: Request): Promise<string> {
  const ip = getClientIp(request);
  const salt = getServerAdminKey()?.slice(0, 16) ?? "bf-edge-salt";
  const encoded = new TextEncoder().encode(`${salt}:${ip}`);
  const digest = await crypto.subtle.digest("SHA-256", encoded);
  return Array.from(new Uint8Array(digest))
    .map((b) => b.toString(16).padStart(2, "0"))
    .join("")
    .slice(0, 32);
}

export function banClientIp(
  request: Request,
  durationMs: number = DEFAULT_BAN_DURATION_MS,
): void {
  const ip = getClientIp(request);
  if (ip === "unknown") return;
  if (bannedIps.size > MAX_BUCKETS) bannedIps.clear();
  bannedIps.set(ip, Date.now() + durationMs);
}

export function isClientIpBanned(request: Request): boolean {
  const ip = getClientIp(request);
  if (ip === "unknown") return false;
  const expiresAt = bannedIps.get(ip);
  if (!expiresAt) return false;
  if (Date.now() > expiresAt) {
    bannedIps.delete(ip);
    return false;
  }
  return true;
}

export function clearBannedIps(): void {
  bannedIps.clear();
}

function getAllowedOrigins(): Set<string> {
  const raw = process.env.ALLOWED_ORIGINS ?? "";
  const set = new Set<string>();
  for (const part of raw.split(",")) {
    const trimmed = part.trim().toLowerCase();
    if (!trimmed) continue;
    try {
      set.add(new URL(trimmed).host.toLowerCase());
    } catch {
      set.add(trimmed);
    }
  }
  return set;
}

function resolveRequestHost(request: Request): string {
  const forwardedHost = request.headers.get("x-forwarded-host");
  if (forwardedHost) {
    const first = forwardedHost.split(",")[0]?.trim().toLowerCase();
    if (first) return first;
  }
  const hostHeader = request.headers.get("host")?.trim().toLowerCase();
  if (hostHeader) return hostHeader;
  try {
    return new URL(request.url).host.toLowerCase();
  } catch {
    return "";
  }
}

export function assertSafeOrigin(
  request: Request,
  options?: { readonly requireOrigin?: boolean },
): boolean {
  const fetchSite = request.headers.get("sec-fetch-site")?.toLowerCase();
  if (fetchSite === "cross-site") return false;

  const requestHost = resolveRequestHost(request);
  if (!requestHost) return false;

  const origin = request.headers.get("origin");
  if (!origin) {
    if (!options?.requireOrigin) return true;
    if (fetchSite === "same-origin") return true;
    return requestHost.startsWith("localhost") || requestHost.startsWith("127.0.0.1");
  }

  try {
    const originHost = new URL(origin).host.toLowerCase();
    if (originHost === requestHost) return true;
    return getAllowedOrigins().has(originHost);
  } catch {
    return false;
  }
}

export function isDecoyScannerPath(pathname: string): boolean {
  const normalized = pathname.toLowerCase();
  if (DECOY_EXACT_PATHS.has(normalized)) return true;
  return DECOY_PREFIXES.some((prefix) => normalized.startsWith(prefix));
}

export function secureJsonResponse(
  body: unknown,
  status: number,
  extraHeaders?: Record<string, string>,
): Response {
  return new Response(JSON.stringify(body), {
    status,
    headers: {
      "Content-Type": "application/json; charset=utf-8",
      "Cache-Control": "no-store",
      "X-Content-Type-Options": "nosniff",
      "Referrer-Policy": "no-referrer",
      "Strict-Transport-Security": "max-age=63072000; includeSubDomains; preload",
      ...extraHeaders,
    },
  });
}

export async function recordEdgeSecurityEvent(
  request: Request,
  eventType: string,
  detail: string,
): Promise<void> {
  const rawUrl = process.env.SUPABASE_URL ?? process.env.NEXT_PUBLIC_SUPABASE_URL;
  const supabaseUrl = rawUrl?.replace(/\/+$/, "");
  const adminKey = getServerAdminKey();
  if (!supabaseUrl || !adminKey) return;

  try {
    const ipHash = await hashClientIp(request);
    await fetch(`${supabaseUrl}/rest/v1/rpc/record_edge_security_event`, {
      method: "POST",
      headers: {
        Authorization: `Bearer ${adminKey}`,
        apikey: adminKey,
        "Content-Type": "application/json",
      },
      body: JSON.stringify({
        p_event_type: eventType.slice(0, 48),
        p_ip_hash: ipHash,
        p_detail: detail.slice(0, 200),
      }),
      signal: AbortSignal.timeout(2_000),
    });
  } catch {
    // Telemetry must never leak stack traces or internal configuration.
  }
}

