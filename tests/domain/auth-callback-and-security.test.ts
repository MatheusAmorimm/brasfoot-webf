import { describe, expect, it } from "vitest";
import {
  createClientSubmitCooldown,
  parseBrowserAuthCallback,
} from "@/presentation/lib/auth-callback";

describe("parseBrowserAuthCallback", () => {
  it("extracts implicit recovery tokens from hash", () => {
    const parsed = parseBrowserAuthCallback(
      "",
      "#access_token=acc-1&refresh_token=ref-2&type=recovery",
    );
    expect(parsed).toEqual({
      confirmedEmail: false,
      recoveryVerified: false,
      authVerified: false,
      recoveryTokens: { accessToken: "acc-1", refreshToken: "ref-2" },
      recoveryTokenHash: null,
      hasError: false,
    });
  });

  it("extracts recovery token_hash from query or hash", () => {
    expect(parseBrowserAuthCallback("?token_hash=th-q&type=recovery", "")).toEqual({
      confirmedEmail: false,
      recoveryVerified: false,
      authVerified: false,
      recoveryTokens: null,
      recoveryTokenHash: "th-q",
      hasError: false,
    });

    expect(parseBrowserAuthCallback("", "#token_hash=th-h&type=recovery")).toEqual({
      confirmedEmail: false,
      recoveryVerified: false,
      authVerified: false,
      recoveryTokens: null,
      recoveryTokenHash: "th-h",
      hasError: false,
    });
  });

  it("detects expired/denied link errors without tokens", () => {
    expect(
      parseBrowserAuthCallback("", "#error=access_denied&error_code=otp_expired"),
    ).toEqual({
      confirmedEmail: false,
      recoveryVerified: false,
      authVerified: false,
      recoveryTokens: null,
      recoveryTokenHash: null,
      hasError: true,
    });
  });

  it("detects signup confirmation and does not expose tokens as recovery", () => {
    expect(
      parseBrowserAuthCallback("", "#access_token=tok&refresh_token=ref&type=signup"),
    ).toEqual({
      confirmedEmail: true,
      recoveryVerified: false,
      authVerified: false,
      recoveryTokens: null,
      recoveryTokenHash: null,
      hasError: false,
    });
  });

  it("detects recovery_verified=1 and auth_verified=1 flags", () => {
    expect(parseBrowserAuthCallback("?recovery_verified=1", "")).toEqual({
      confirmedEmail: false,
      recoveryVerified: true,
      authVerified: false,
      recoveryTokens: null,
      recoveryTokenHash: null,
      hasError: false,
    });

    expect(parseBrowserAuthCallback("?auth_verified=1", "")).toEqual({
      confirmedEmail: false,
      recoveryVerified: false,
      authVerified: true,
      recoveryTokens: null,
      recoveryTokenHash: null,
      hasError: false,
    });
  });

  it("returns clean defaults for empty URL", () => {
    expect(parseBrowserAuthCallback("", "")).toEqual({
      confirmedEmail: false,
      recoveryVerified: false,
      authVerified: false,
      recoveryTokens: null,
      recoveryTokenHash: null,
      hasError: false,
    });
  });
});

describe("createClientSubmitCooldown", () => {
  it("blocks ultra-fast initial submits and burst retries", () => {
    const guard = createClientSubmitCooldown(500, 1200);
    expect(guard.canSubmit(1000, 0, 1200)).toBe(false); // too fast after mount
    expect(guard.canSubmit(1000, 0, 1500)).toBe(true); // ok after 500ms
    expect(guard.canSubmit(1000, 1500, 2000)).toBe(false); // burst cooldown
    expect(guard.canSubmit(1000, 1500, 2700)).toBe(true); // allowed after 1200ms
  });
});

