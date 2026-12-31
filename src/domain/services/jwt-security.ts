export interface JwtInspectionResult {
  readonly valid: boolean;
  readonly reason?:
    | "malformed_format"
    | "invalid_encoding"
    | "unsupported_algorithm"
    | "missing_subject"
    | "missing_expiration"
    | "expired";
  readonly alg?: string;
  readonly sub?: string;
  readonly exp?: number;
  readonly aud?: string;
  readonly role?: string;
}

const BASE64URL_RE = /^[A-Za-z0-9_-]+$/;

function decodeBase64UrlJson(segment: string): Record<string, unknown> | null {
  if (!segment || !BASE64URL_RE.test(segment)) return null;
  const padded = segment
    .replace(/-/g, "+")
    .replace(/_/g, "/")
    .padEnd(Math.ceil(segment.length / 4) * 4, "=");
  try {
    const raw = globalThis.atob(padded);
    const parsed: unknown = JSON.parse(raw);
    return parsed && typeof parsed === "object" && !Array.isArray(parsed)
      ? (parsed as Record<string, unknown>)
      : null;
  } catch {
    return null;
  }
}

/**
 * Pure structural & claim sanity check for JWTs (never replaces server-side
 * cryptographic signature verification via auth provider).
 * Rejects alg="none", missing sub/exp, and expired tokens.
 * Never reads or trusts user_metadata for authorization.
 */
export function inspectJwtStructure(
  token: string,
  nowSeconds: number = Math.floor(Date.now() / 1000),
): JwtInspectionResult {
  const parts = token.trim().split(".");
  if (parts.length !== 3) {
    return { valid: false, reason: "malformed_format" };
  }
  const [headerSeg, payloadSeg, sigSeg] = parts;
  if (!headerSeg || !payloadSeg || !sigSeg || !BASE64URL_RE.test(sigSeg)) {
    return { valid: false, reason: "malformed_format" };
  }

  const header = decodeBase64UrlJson(headerSeg);
  const payload = decodeBase64UrlJson(payloadSeg);
  if (!header || !payload) {
    return { valid: false, reason: "invalid_encoding" };
  }

  const alg = typeof header.alg === "string" ? header.alg : "";
  if (!alg || alg.toLowerCase() === "none") {
    return { valid: false, reason: "unsupported_algorithm" };
  }

  const sub = typeof payload.sub === "string" ? payload.sub : "";
  if (!sub) {
    return { valid: false, reason: "missing_subject", alg };
  }

  const exp = typeof payload.exp === "number" ? payload.exp : undefined;
  if (exp === undefined || !Number.isFinite(exp)) {
    return { valid: false, reason: "missing_expiration", alg, sub };
  }
  if (exp <= nowSeconds) {
    return { valid: false, reason: "expired", alg, sub, exp };
  }

  const aud = typeof payload.aud === "string" ? payload.aud : undefined;
  const role = typeof payload.role === "string" ? payload.role : undefined;

  return { valid: true, alg, sub, exp, aud, role };
}

