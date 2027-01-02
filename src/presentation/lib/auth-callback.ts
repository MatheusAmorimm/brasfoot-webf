export interface BrowserAuthCallback {
  readonly confirmedEmail: boolean;
  readonly recoveryVerified: boolean;
  readonly authVerified: boolean;
  readonly recoveryTokens: {
    readonly accessToken: string;
    readonly refreshToken: string;
  } | null;
  readonly recoveryTokenHash: string | null;
  readonly hasError: boolean;
}

/**
 * Pure URL parser for Supabase email confirmation and password recovery callbacks.
 */
export function parseBrowserAuthCallback(search: string, hash: string): BrowserAuthCallback {
  const searchParams = new URLSearchParams(search);
  const hashParams = new URLSearchParams(hash.startsWith("#") ? hash.slice(1) : hash);

  const searchType = searchParams.get("type")?.toLowerCase() ?? "";
  const hashType = hashParams.get("type")?.toLowerCase() ?? "";

  const confirmedEmail = hashType === "signup" || searchType === "signup";
  const recoveryVerified = searchParams.get("recovery_verified") === "1";
  const authVerified = searchParams.get("auth_verified") === "1";

  const accessToken = hashParams.get("access_token")?.trim() ?? "";
  const refreshToken = hashParams.get("refresh_token")?.trim() ?? "";
  const tokenHash = (searchParams.get("token_hash") ?? hashParams.get("token_hash") ?? "").trim();

  const recoveryTokens =
    !confirmedEmail &&
    (hashType === "recovery" || hashType === "") &&
    accessToken.length > 0 &&
    refreshToken.length > 0
      ? { accessToken, refreshToken }
      : null;

  const recoveryTokenHash =
    recoveryTokens === null &&
    (searchType === "recovery" || hashType === "recovery") &&
    tokenHash.length > 0
      ? tokenHash
      : null;

  const hasError =
    recoveryTokens === null &&
    recoveryTokenHash === null &&
    !confirmedEmail &&
    Boolean(
      hashParams.get("error") ||
        searchParams.get("error") ||
        hashParams.get("error_code") ||
        searchParams.get("error_code"),
    );

  return {
    confirmedEmail,
    recoveryVerified,
    authVerified,
    recoveryTokens,
    recoveryTokenHash,
    hasError,
  };
}

/**
 * Purges any legacy Supabase Auth JWT entries left in browser storage by older builds.
 */
export function purgeLegacySupabaseStorage(): void {
  if (typeof window === "undefined") return;
  for (const store of [window.localStorage, window.sessionStorage]) {
    try {
      const keysToRemove: string[] = [];
      for (let i = 0; i < store.length; i += 1) {
        const key = store.key(i);
        if (key && /^sb-.*-auth-token/i.test(key)) {
          keysToRemove.push(key);
        }
      }
      for (const key of keysToRemove) {
        store.removeItem(key);
      }
    } catch {
      // Ignore restricted storage errors (private browsing / sandboxed iframes).
    }
  }
}

export function createClientSubmitCooldown(minElapsedMs = 500, cooldownMs = 1200) {
  return {
    canSubmit(mountedAtMs: number, lastSubmittedAtMs: number, now: number = Date.now()): boolean {
      if (now - mountedAtMs < minElapsedMs) return false;
      if (lastSubmittedAtMs > 0 && now - lastSubmittedAtMs < cooldownMs) return false;
      return true;
    },
  };
}

