import { describe, expect, it } from "vitest";
import {
  evaluatePasswordPolicy,
  isPasswordPolicyValid,
} from "@/domain/services/password-policy";
import { toSafeAuthError } from "@/presentation/lib/safe-error";

describe("Password Policy & Safe Public Errors", () => {
  it("enforces all 5 security rules and scores strength progressively", () => {
    expect(isPasswordPolicyValid("abc")).toBe(false);
    expect(isPasswordPolicyValid("abcdefgh")).toBe(false); // missing upper, digit, special
    expect(isPasswordPolicyValid("Abcdefgh")).toBe(false); // missing digit, special
    expect(isPasswordPolicyValid("Abcdefg1")).toBe(false); // missing special
    expect(isPasswordPolicyValid("Ab1!")).toBe(false); // too short
    expect(isPasswordPolicyValid("Futebol@2026")).toBe(true);

    const partial = evaluatePasswordPolicy("Abcdef12");
    expect(partial.valid).toBe(false);
    expect(partial.score).toBe(4);
    expect(partial.strengthLabel).toBe("Forte");
    expect(partial.rules.find((r) => r.id === "special")?.met).toBe(false);

    const full = evaluatePasswordPolicy("Gol@2026!");
    expect(full.valid).toBe(true);
    expect(full.score).toBe(5);
    expect(full.strengthLabel).toBe("Excelente");
  });

  it("never leaks internal backend names or raw messages to users", () => {
    const raw = toSafeAuthError("Supabase Postgres RLS error: relation saves denied");
    expect(raw.toLowerCase()).not.toContain("supabase");
    expect(raw.toLowerCase()).not.toContain("postgres");
    expect(raw.toLowerCase()).not.toContain("rls");

    expect(toSafeAuthError("Invalid login credentials")).toBe("E-mail ou senha inválidos.");
    expect(toSafeAuthError("Email not confirmed")).toBe("Confirme seu e-mail antes de entrar.");
  });
});

