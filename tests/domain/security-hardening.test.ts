import { describe, expect, it } from "vitest";
import type { GameSave } from "@/domain/entities/save";
import {
  hasSqlInjectionPattern,
  safeEmailSchema,
  safeSearchQuerySchema,
  sanitizeTextInput,
  validateHoneypot,
} from "@/domain/services/input-security";
import { inspectJwtStructure } from "@/domain/services/jwt-security";
import {
  decryptAtRest,
  decryptWithPassphrase,
  encryptAtRest,
  encryptWithPassphrase,
} from "@/infrastructure/security/crypto-e2e";
import {
  isEncryptedBackupJson,
  parseEncryptedSaveBackup,
  serializeEncryptedSaveBackup,
} from "@/infrastructure/security/encrypted-backup";
import {
  checkRateLimit,
  clearRateLimitBuckets,
} from "@/infrastructure/security/rate-limiter";
import {
  readEncryptedLocal,
  writeEncryptedLocal,
} from "@/infrastructure/security/secure-storage";

function b64url(obj: Record<string, unknown>): string {
  return Buffer.from(JSON.stringify(obj), "utf8").toString("base64url");
}

function makeMinimalSave(): GameSave {
  return {
    id: "22222222-2222-4222-8222-222222222222",
    name: "Carreira Segura",
    gameMode: "realistic",
    currentDate: "2026-04-01",
    userClubId: null,
    boardConfidence: 80,
    activeCountryCodes: ["BRA"],
    rngState: 42,
    snapshotVersion: 1,
    world: {
      regions: [],
      leagues: [],
      seasons: [],
      clubs: [],
      players: [],
      playerHistory: [],
      contracts: [],
      sponsorships: [],
      loans: [],
      stadiumEvents: [],
      fixtures: [],
      matchLogs: [],
      awards: [],
      news: [],
    },
  };
}

describe("Security Hardening", () => {
  it("sanitizes HTML/control chars and detects SQL injection while allowing real names", () => {
    expect(sanitizeTextInput("<b>São Paulo</b>\u0000")).toBe("São Paulo");
    expect(hasSqlInjectionPattern("São Paulo")).toBe(false);
    expect(hasSqlInjectionPattern("O'Connor")).toBe(false);
    expect(hasSqlInjectionPattern("Juventus-SP")).toBe(false);

    expect(hasSqlInjectionPattern("1' UNION SELECT * FROM users --")).toBe(true);
    expect(hasSqlInjectionPattern("' OR 1=1 --")).toBe(true);
    expect(hasSqlInjectionPattern("foo; DROP TABLE saves;")).toBe(true);
    expect(hasSqlInjectionPattern("pg_sleep(5)")).toBe(true);

    expect(safeSearchQuerySchema.safeParse("Flamengo").success).toBe(true);
    expect(safeSearchQuerySchema.safeParse("a' OR 1=1 --").success).toBe(false);
    expect(safeEmailSchema.safeParse("tecnico@clube.com").success).toBe(true);
    expect(safeEmailSchema.safeParse("a@b.com; DROP TABLE users").success).toBe(false);
  });

  it("validates honeypot trap and human submit timing", () => {
    expect(validateHoneypot("http://spam.bot", 1000, 5000).ok).toBe(false);
    expect(validateHoneypot("http://spam.bot", 1000, 5000).reason).toBe("honeypot_filled");
    expect(validateHoneypot("", 1000, 1200, 800).ok).toBe(false);
    expect(validateHoneypot("", 1000, 1200, 800).reason).toBe("too_fast");
    expect(validateHoneypot("", 1000, 3000, 800).ok).toBe(true);
  });

  it("inspects JWT structure and rejects alg=none, missing claims, and expired tokens", () => {
    const now = 1_700_000_000;
    const valid = `${b64url({ alg: "HS256", typ: "JWT" })}.${b64url({ sub: "user-123", exp: now + 3600, role: "authenticated" })}.sig123`;
    const algNone = `${b64url({ alg: "none", typ: "JWT" })}.${b64url({ sub: "user-123", exp: now + 3600 })}.sig123`;
    const expired = `${b64url({ alg: "HS256" })}.${b64url({ sub: "user-123", exp: now - 10 })}.sig123`;
    const missingSub = `${b64url({ alg: "HS256" })}.${b64url({ exp: now + 3600 })}.sig123`;

    expect(inspectJwtStructure(valid, now)).toMatchObject({ valid: true, sub: "user-123" });
    expect(inspectJwtStructure(algNone, now).reason).toBe("unsupported_algorithm");
    expect(inspectJwtStructure(expired, now).reason).toBe("expired");
    expect(inspectJwtStructure(missingSub, now).reason).toBe("missing_subject");
    expect(inspectJwtStructure("not-a-jwt", now).reason).toBe("malformed_format");
  });

  it("encrypts and decrypts E2E AES-256-GCM payloads with random IV and tamper detection", async () => {
    const enc1 = await encryptWithPassphrase("segredo-do-clube", "SenhaForte@2026");
    const enc2 = await encryptWithPassphrase("segredo-do-clube", "SenhaForte@2026");
    expect(enc1.iv).not.toBe(enc2.iv);
    expect(enc1.ct).not.toBe(enc2.ct);

    expect(await decryptWithPassphrase(enc1, "SenhaForte@2026")).toBe("segredo-do-clube");
    await expect(decryptWithPassphrase(enc1, "SenhaErrada@2026")).rejects.toThrow();

    const tampered = { ...enc1, ct: enc1.ct.slice(0, -2) + (enc1.ct.endsWith("AA") ? "BB" : "AA") };
    await expect(decryptWithPassphrase(tampered, "SenhaForte@2026")).rejects.toThrow();
  });

  it("supports device-bound at-rest encryption and encrypted local storage", async () => {
    const env = await encryptAtRest('{"ok":true}');
    expect(await decryptAtRest(env)).toBe('{"ok":true}');

    await writeEncryptedLocal("test:sec", '{"coins":999}');
    expect(await readEncryptedLocal("test:sec")).toBe('{"coins":999}');
  });

  it("round-trips E2E encrypted save backups and rejects wrong passphrases", async () => {
    const save = makeMinimalSave();
    const raw = await serializeEncryptedSaveBackup(save, "Backup@2026!");
    expect(isEncryptedBackupJson(raw)).toBe(true);
    expect(raw).not.toContain("Carreira Segura");

    const ok = await parseEncryptedSaveBackup(raw, "Backup@2026!");
    expect(ok.ok).toBe(true);
    if (ok.ok) expect(ok.save.name).toBe("Carreira Segura");

    const bad = await parseEncryptedSaveBackup(raw, "errada");
    expect(bad.ok).toBe(false);
  });

  it("enforces sliding-window rate limits per key", () => {
    clearRateLimitBuckets();
    const t = 100_000;
    expect(checkRateLimit("ip1:auth", 2, 60_000, t).allowed).toBe(true);
    expect(checkRateLimit("ip1:auth", 2, 60_000, t + 10).allowed).toBe(true);
    const blocked = checkRateLimit("ip1:auth", 2, 60_000, t + 20);
    expect(blocked.allowed).toBe(false);
    expect(blocked.retryAfterSeconds).toBeGreaterThan(0);
    expect(checkRateLimit("ip2:auth", 2, 60_000, t + 20).allowed).toBe(true);
  });
});

