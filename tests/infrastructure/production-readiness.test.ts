import fs from "node:fs";
import path from "node:path";
import zlib from "node:zlib";
import { afterEach, describe, expect, it, vi } from "vitest";
import {
  ensureCatalogLoaded,
  resetCatalogCache,
} from "@/infrastructure/catalog/catalog-loader";
import { readJsonBody } from "@/infrastructure/http/read-json-body";
import { getRefAssetUrl } from "@/presentation/lib/assets-url";

describe("readJsonBody", () => {
  it("parses plain JSON request body", async () => {
    const req = new Request("http://localhost/api/test", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ hello: "world", count: 42 }),
    });
    const parsed = await readJsonBody(req);
    expect(parsed).toEqual({ hello: "world", count: 42 });
  });

  it("parses gzip-compressed JSON request body", async () => {
    const payload = { club: "Juventus-SP", players: Array.from({ length: 20 }, (_, i) => i) };
    const compressed = zlib.gzipSync(Buffer.from(JSON.stringify(payload), "utf8"));
    const req = new Request("http://localhost/api/test", {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        "Content-Encoding": "gzip",
      },
      body: compressed,
    });
    const parsed = await readJsonBody(req);
    expect(parsed).toEqual(payload);
  });

  it("rejects corrupted gzip body", async () => {
    const req = new Request("http://localhost/api/test", {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        "Content-Encoding": "gzip",
      },
      body: Buffer.from("not-valid-gzip-data"),
    });
    await expect(readJsonBody(req)).rejects.toThrow();
  });

  it("rejects gzip payload exceeding maxDecompressedBytes (gzip bomb protection)", async () => {
    const huge = JSON.stringify({ data: "A".repeat(4096) });
    const compressed = zlib.gzipSync(Buffer.from(huge, "utf8"));
    const req = new Request("http://localhost/api/test", {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        "Content-Encoding": "gzip",
      },
      body: compressed,
    });
    await expect(readJsonBody(req, 512)).rejects.toThrow();
  });
});

describe("getRefAssetUrl", () => {
  it("falls back to local /assets/ref path when no base URL is set", () => {
    expect(getRefAssetUrl("escudos/flamengo.png", "")).toBe("/assets/ref/escudos/flamengo.png");
    expect(getRefAssetUrl("/sons/gol1.wav", "")).toBe("/assets/ref/sons/gol1.wav");
  });

  it("resolves remote URL without double slashes when base URL has trailing slash", () => {
    expect(
      getRefAssetUrl(
        "/escudos/juventus.png",
        "https://abc.supabase.co/storage/v1/object/public/game-assets///",
      ),
    ).toBe("https://abc.supabase.co/storage/v1/object/public/game-assets/escudos/juventus.png");
  });

  it("strips diacritics for remote Storage URLs while keeping local paths untouched", () => {
    const remoteBase = "https://abc.supabase.co/storage/v1/object/public/game-assets";
    expect(getRefAssetUrl("escudos/puskás_hun.png", remoteBase)).toBe(
      `${remoteBase}/escudos/puskas_hun.png`,
    );
    expect(getRefAssetUrl("camisas/ProgrèsNiederkorn_lux.png", remoteBase)).toBe(
      `${remoteBase}/camisas/ProgresNiederkorn_lux.png`,
    );
    expect(getRefAssetUrl("escudos/clubdeportivoguabirá_bol.png", remoteBase)).toBe(
      `${remoteBase}/escudos/clubdeportivoguabira_bol.png`,
    );
    expect(getRefAssetUrl("camisas/cracóvia_pl.png", remoteBase)).toBe(
      `${remoteBase}/camisas/cracovia_pl.png`,
    );
    expect(getRefAssetUrl("escudos/puskás_hun.png", "")).toBe(
      "/assets/ref/escudos/puskás_hun.png",
    );
  });
});

describe("ensureCatalogLoaded", () => {
  const hasLocalCatalog =
    fs.existsSync(path.join(process.cwd(), "data", "generated", "catalog.json")) ||
    fs.existsSync(path.join(process.cwd(), "data", "generated", "catalog.json.gz"));

  afterEach(() => {
    resetCatalogCache();
    vi.restoreAllMocks();
  });

  it.skipIf(!hasLocalCatalog)("loads catalog cleanly from local generated files when present", async () => {
    resetCatalogCache();
    const catalog = await ensureCatalogLoaded();
    expect(catalog.clubs.length).toBeGreaterThan(0);
    expect(catalog.regions.length).toBeGreaterThan(0);
  });

  it("downloads and decompresses remote gzipped catalog when local files are absent", async () => {
    resetCatalogCache();
    const prevBase = process.env.NEXT_PUBLIC_ASSETS_BASE_URL;
    process.env.NEXT_PUBLIC_ASSETS_BASE_URL =
      "https://example.supabase.co/storage/v1/object/public/game-assets/";
    const fakeCatalog = {
      stats: { regions: 1, leagues: 0, clubs: 1, players: 0, duplicatesMerged: 0 },
      regions: [{ countryCode: "BRA", name: "Brasil", calendarType: "annual" }],
      leagues: [],
      clubs: [],
    };
    const gzBytes = zlib.gzipSync(Buffer.from(JSON.stringify(fakeCatalog), "utf8"));
    vi.spyOn(fs, "existsSync").mockReturnValue(false);
    const fetchSpy = vi
      .spyOn(globalThis, "fetch")
      .mockResolvedValue(new Response(gzBytes, { status: 200 }));

    try {
      const loaded = await ensureCatalogLoaded();
      expect(fetchSpy).toHaveBeenCalledWith(
        "https://example.supabase.co/storage/v1/object/public/game-assets/catalog.json.gz",
        { cache: "no-store" },
      );
      expect(loaded.regions).toHaveLength(1);
      expect(loaded.regions[0]?.countryCode).toBe("BRA");
    } finally {
      if (prevBase === undefined) {
        delete process.env.NEXT_PUBLIC_ASSETS_BASE_URL;
      } else {
        process.env.NEXT_PUBLIC_ASSETS_BASE_URL = prevBase;
      }
    }
  });
});
