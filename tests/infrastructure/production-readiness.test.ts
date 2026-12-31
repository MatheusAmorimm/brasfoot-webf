import fs from "node:fs";
import path from "node:path";
import zlib from "node:zlib";
import { afterEach, describe, expect, it, vi } from "vitest";
import {
  extractSaveSummary,
} from "@/application/dtos/save-summary.dto";
import type { GameSave } from "@/domain/entities/save";
import {
  ensureCatalogLoaded,
  resetCatalogCache,
} from "@/infrastructure/catalog/catalog-loader";
import { jsonGzipResponse } from "@/infrastructure/http/json-response";
import { readJsonBody } from "@/infrastructure/http/read-json-body";
import {
  compressWorldState,
  decompressWorldState,
} from "@/infrastructure/repositories/supabase-save.repository";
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

  it("parses JSON base64-gzip envelope and enforces gzip bomb limit", async () => {
    const payload = { club: "Juventus-SP", players: Array.from({ length: 10 }, (_, i) => i) };
    const compressed = zlib.gzipSync(Buffer.from(JSON.stringify(payload), "utf8"));
    const envelopeReq = new Request("http://localhost/api/test", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ __gz: "v1", data: compressed.toString("base64") }),
    });
    expect(await readJsonBody(envelopeReq)).toEqual(payload);

    const huge = JSON.stringify({ data: "B".repeat(4096) });
    const hugeCompressed = zlib.gzipSync(Buffer.from(huge, "utf8"));
    const bombReq = new Request("http://localhost/api/test", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ __gz: "v1", data: hugeCompressed.toString("base64") }),
    });
    await expect(readJsonBody(bombReq, 512)).rejects.toThrow();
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

function makeMinimalSave(): GameSave {
  return {
    id: "00000000-0000-4000-8000-000000000001",
    name: "Carreira Teste",
    gameMode: "classic",
    currentDate: "2026-01-15",
    userClubId: "00000000-0000-4000-8000-000000000010",
    boardConfidence: 75,
    activeCountryCodes: ["BRA"],
    rngState: 12345,
    snapshotVersion: 1,
    world: {
      regions: [],
      leagues: [
        {
          id: "00000000-0000-4000-8000-000000000100",
          regionId: "00000000-0000-4000-8000-000000000200",
          name: "Paulistão A2",
          competitionType: "state_cup",
          division: 2,
          clubCount: 16,
          promotedCount: 2,
          relegatedCount: 2,
          doubleRoundRobin: false,
          stateCode: "SP",
          seasonStartMonth: 1,
          seasonEndMonth: 4,
        },
      ],
      seasons: [],
      clubs: [
        {
          id: "00000000-0000-4000-8000-000000000010",
          regionId: "00000000-0000-4000-8000-000000000200",
          leagueId: null,
          stateLeagueId: "00000000-0000-4000-8000-000000000100",
          stateCode: "SP",
          slug: "juventussp",
          assetKey: "juventussp_bra",
          name: "Juventus-SP",
          primaryColor: "#7f1d1d",
          secondaryColor: "#ffffff",
          stadiumName: "Rua Javari",
          stadiumCapacity: 4000,
          stadiumNamingRights: null,
          pitchCondition: 90,
          coachName: "Técnico",
          reputation: 50,
          youthLevel: 50,
          cohesion: 60,
          finances: {
            balance: 2_500_000,
            totalDebt: 0,
            monthlyWageBill: 200_000,
            missedPayments: 0,
            transferbanUntil: null,
            ffpPointsDeducted: 0,
          },
          tactics: {
            formation: "4-4-2",
            mentality: "balanced",
            starterIds: [],
            captainId: null,
          },
        },
      ],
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

describe("compressed cloud saves & summaries", () => {
  it("extracts SaveSummaryDto cleanly from a full save", () => {
    const save = makeMinimalSave();
    const summary = extractSaveSummary(save);
    expect(summary).toEqual({
      id: save.id,
      name: "Carreira Teste",
      gameMode: "classic",
      currentDate: "2026-01-15",
      userClubId: save.userClubId,
      clubName: "Juventus-SP",
      clubAssetKey: "juventussp_bra",
      primaryColor: "#7f1d1d",
      secondaryColor: "#ffffff",
      natLeagueName: null,
      stateLeagueName: "Paulistão A2",
      balance: 2_500_000,
    });
  });

  it("round-trips compressed world_state envelope and supports legacy uncompressed objects", () => {
    const save = makeMinimalSave();
    const envelope = compressWorldState(save);
    expect(envelope.__gz).toBe("v1");
    expect(typeof envelope.data).toBe("string");
    expect(envelope.summary.clubName).toBe("Juventus-SP");

    const restored = decompressWorldState(envelope);
    expect(restored?.clubs[0]?.name).toBe("Juventus-SP");

    const legacyRestored = decompressWorldState(save.world);
    expect(legacyRestored?.clubs[0]?.name).toBe("Juventus-SP");
  });
});

describe("jsonGzipResponse", () => {
  it("returns plain JSON for small payloads", async () => {
    const res = jsonGzipResponse({ ok: true, count: 3 });
    expect(res.headers.get("content-encoding")).toBeNull();
    expect(await res.json()).toEqual({ ok: true, count: 3 });
  });

  it("returns plain JSON base64-gzip envelope for payloads larger than 256 KB", async () => {
    const large = { data: "Brasfoot".repeat(40_000) };
    const res = jsonGzipResponse(large);
    expect(res.headers.get("content-encoding")).toBeNull();
    const envelope = (await res.json()) as { __gz: string; data: string };
    expect(envelope.__gz).toBe("v1");
    expect(typeof envelope.data).toBe("string");
    const decoded = JSON.parse(
      zlib.gunzipSync(Buffer.from(envelope.data, "base64")).toString("utf8"),
    ) as { data: string };
    expect(decoded.data.length).toBe(large.data.length);
  });
});
