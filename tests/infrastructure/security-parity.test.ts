import { readFileSync } from "node:fs";
import path from "node:path";
import { beforeEach, describe, expect, it } from "vitest";
import { GET as canaryGet } from "@/app/api/canary/route";
import { GET as healthGet } from "@/app/api/health/route";
import {
  containsBlockedLanguage,
  isBlockedName,
} from "@/domain/services/content-moderation";
import { safeEntityNameSchema } from "@/domain/services/input-security";
import {
  assertSafeOrigin,
  banClientIp,
  clearBannedIps,
  hashClientIp,
  isClientIpBanned,
  isDecoyScannerPath,
} from "@/infrastructure/security/edge-security";
import {
  sealLocalValue,
  unsealLocalValue,
} from "@/infrastructure/security/secure-storage";
import {
  fetchWithTimeout,
  RequestTimeoutError,
  withTimeout,
} from "@/presentation/lib/http-timeout";

describe("Security Parity with WAR (Moderation, Edge, Canary, Sealing, Timeouts, LGPD)", () => {
  beforeEach(() => {
    clearBannedIps();
  });

  it("blocks hate figures, profanity, and leetspeak while allowing legitimate club/player names", () => {
    const blocked = [
      "Hitler",
      "h1tl3r",
      "H.i.t.l.e.r",
      "Hiiiitler",
      "Mussolini",
      "Epstein",
      "3pst31n",
      "Goebbels",
      "nazi",
      "porra",
      "fuck",
      "caralho",
    ];
    for (const sample of blocked) {
      expect(isBlockedName(sample), `expected blocked: ${sample}`).toBe(true);
      expect(containsBlockedLanguage(`texto ${sample}`), `expected language blocked: ${sample}`).toBe(
        true,
      );
      expect(safeEntityNameSchema.safeParse(sample).success).toBe(false);
    }

    const allowed = [
      "São Paulo",
      "Juventus-SP",
      "Fúria Novorizontino",
      "O'Connor",
      "Classificação",
      "Passos",
      "Associação",
      "Cássio",
      "Treinador",
      "Matheus Amorim",
    ];
    for (const sample of allowed) {
      expect(isBlockedName(sample), `expected allowed: ${sample}`).toBe(false);
      expect(safeEntityNameSchema.safeParse(sample).success).toBe(true);
    }
  });

  it("enforces exact-host Origin checks (no *.vercel.app wildcard) and ALLOWED_ORIGINS", () => {
    const makeReq = (url: string, headers: Record<string, string>) =>
      new Request(url, { headers });

    expect(
      assertSafeOrigin(
        makeReq("https://brasfoot.example.com/api/saves", {
          origin: "https://evil-attacker.vercel.app",
        }),
        { requireOrigin: true },
      ),
    ).toBe(false);

    expect(
      assertSafeOrigin(
        makeReq("https://brasfoot.example.com/api/saves", {}),
        { requireOrigin: true },
      ),
    ).toBe(false);

    expect(
      assertSafeOrigin(
        makeReq("https://brasfoot.example.com/api/saves", {
          origin: "https://brasfoot.example.com",
        }),
        { requireOrigin: true },
      ),
    ).toBe(true);

    expect(
      assertSafeOrigin(
        makeReq("https://brasfoot.example.com/api/saves", {
          origin: "https://brasfoot.example.com",
          "sec-fetch-site": "cross-site",
        }),
        { requireOrigin: true },
      ),
    ).toBe(false);

    expect(
      assertSafeOrigin(
        makeReq("http://localhost:3000/api/saves", {}),
        { requireOrigin: true },
      ),
    ).toBe(true);

    const prevAllowed = process.env.ALLOWED_ORIGINS;
    process.env.ALLOWED_ORIGINS = "https://treinador-brasilfute.matheuscamorim.com.br";
    try {
      expect(
        assertSafeOrigin(
          makeReq("https://preview.example.com/api/saves", {
            origin: "https://treinador-brasilfute.matheuscamorim.com.br",
          }),
          { requireOrigin: true },
        ),
      ).toBe(true);
    } finally {
      if (prevAllowed === undefined) delete process.env.ALLOWED_ORIGINS;
      else process.env.ALLOWED_ORIGINS = prevAllowed;
    }
  });

  it("matches decoy scanner paths without false positives and enforces IP bans + SHA-256 hashing", async () => {
    const decoys = [
      "/admin",
      "/admin/panel",
      "/wp-admin",
      "/wp-admin/index.php",
      "/wp-login.php",
      "/phpmyadmin",
      "/phpmyadmin/sql.php",
      "/.env",
      "/.env.local",
      "/.git/config",
      "/api/debug",
      "/api/graphql",
      "/api/config",
      "/api/v1/users",
    ];
    for (const p of decoys) {
      expect(isDecoyScannerPath(p), `expected decoy: ${p}`).toBe(true);
    }

    const legitimate = [
      "/",
      "/game",
      "/transfer-manager",
      "/api/saves",
      "/api/game/command",
      "/api/auth/signin",
      "/api/health",
    ];
    for (const p of legitimate) {
      expect(isDecoyScannerPath(p), `expected non-decoy: ${p}`).toBe(false);
    }

    const req = new Request("https://brasfoot.example.com/api/saves", {
      headers: { "x-forwarded-for": "203.0.113.77" },
    });
    expect(isClientIpBanned(req)).toBe(false);
    banClientIp(req, 60_000);
    expect(isClientIpBanned(req)).toBe(true);

    const hashed = await hashClientIp(req);
    expect(hashed).toMatch(/^[0-9a-f]{32}$/);
    expect(hashed).not.toContain("203.0.113.77");
  });

  it("returns hardened 404 from /api/canary and bans scanner IP, and 200 from /api/health", async () => {
    const trapReq = new Request("https://brasfoot.example.com/api/canary", {
      headers: {
        "x-forwarded-for": "198.51.100.42",
        "x-canary-original-path": "/wp-login.php",
        "user-agent": "ScannerBot/1.0",
      },
    });
    const res = await canaryGet(trapReq);
    expect(res.status).toBe(404);
    expect(res.headers.get("cache-control")).toBe("no-store");
    expect(res.headers.get("x-content-type-options")).toBe("nosniff");
    expect(res.headers.get("referrer-policy")).toBe("no-referrer");
    expect(res.headers.get("strict-transport-security")).toContain("max-age=63072000");
    expect(isClientIpBanned(trapReq)).toBe(true);

    const healthRes = await healthGet();
    expect(healthRes.status).toBe(200);
    expect(healthRes.headers.get("cache-control")).toBe("no-store");
    expect(await healthRes.json()).toEqual({ ok: true });
  });

  it("seals local fallback values with per-write random nonces and rejects tampering or wrong key", () => {
    const payload = JSON.stringify({ theme: "dark", save: "Juventus-SP" });
    const s1 = sealLocalValue("bf:test", payload);
    const s2 = sealLocalValue("bf:test", payload);

    expect(s1.startsWith("bf:s1:")).toBe(true);
    expect(s1).not.toContain("Juventus-SP");
    expect(s1).not.toBe(s2);
    expect(unsealLocalValue("bf:test", s1)).toBe(payload);
    expect(unsealLocalValue("bf:other-key", s1)).toBeNull();

    const parts = s1.slice("bf:s1:".length).split(".");
    const flipFirst = (str: string) => `${str[0] === "A" ? "B" : "A"}${str.slice(1)}`;
    const tamperedTag = `bf:s1:${parts[0]}.${parts[1]}.${flipFirst(parts[2] ?? "")}`;
    const tamperedCipher = `bf:s1:${parts[0]}.${flipFirst(parts[1] ?? "")}.${parts[2]}`;
    const tamperedPadding = `${s1.slice(0, -1)}${s1.endsWith("A") ? "B" : "A"}`;
    expect(unsealLocalValue("bf:test", tamperedTag)).toBeNull();
    expect(unsealLocalValue("bf:test", tamperedCipher)).toBeNull();
    expect(unsealLocalValue("bf:test", tamperedPadding)).toBeNull();
  });

  it("rejects hanging async calls and fetches with RequestTimeoutError", async () => {
    const never = new Promise<string>(() => undefined);
    await expect(withTimeout(never, 25, "timeout")).rejects.toThrow(RequestTimeoutError);
    await expect(withTimeout(Promise.resolve("ok"), 250)).resolves.toBe("ok");

    const origFetch = globalThis.fetch;
    globalThis.fetch = ((_input: RequestInfo | URL, init?: RequestInit) =>
      new Promise<Response>((_resolve, reject) => {
        init?.signal?.addEventListener("abort", () => {
          reject(new DOMException("Aborted", "AbortError"));
        });
      })) as typeof fetch;
    try {
      await expect(fetchWithTimeout("http://localhost/never", {}, 25)).rejects.toThrow(
        RequestTimeoutError,
      );
    } finally {
      globalThis.fetch = origFetch;
    }
  });

  it("enforces hardened Next.js build settings and LGPD/honeypot Supabase migration invariants", () => {
    const nextCfg = readFileSync(path.resolve(process.cwd(), "next.config.ts"), "utf8");
    expect(nextCfg).toContain("productionBrowserSourceMaps: false");
    expect(nextCfg).toContain("removeConsole:");
    expect(nextCfg).toContain("poweredByHeader: false");
    expect(nextCfg).toContain("manifest-src 'self'");
    expect(nextCfg).toContain("worker-src 'self'");
    expect(nextCfg).toContain("upgrade-insecure-requests");

    const sql = readFileSync(
      path.resolve(
        process.cwd(),
        "supabase/migrations/20270102000000_security_hardening_lgpd_honeypots.sql",
      ),
      "utf8",
    );
    expect(sql).toContain("revoke all on table private.security_events from public, anon, authenticated;");
    expect(sql).toContain("public.get_all_users_export()");
    expect(sql).toContain("public.grant_operator_role(");
    expect(sql).toContain(
      "grant execute on function public.record_edge_security_event(text, text, text) to service_role;",
    );
    expect(sql).toContain("trg_guard_save_insert");
    expect(sql).toContain("trg_delete_auth_user_on_profile_delete");
    expect(sql).toContain("public.export_my_lgpd_data()");
    expect(sql).toContain("public.delete_my_account_data()");
    expect(sql).toContain("public.get_security_telemetry()");
    // Ensure we never run destructive retroactive auth.users cleanup on lazy-profile schema.
    expect(sql).not.toMatch(/delete\s+from\s+auth\.users\s+u\s+where\s+not\s+exists/i);
  });
});

