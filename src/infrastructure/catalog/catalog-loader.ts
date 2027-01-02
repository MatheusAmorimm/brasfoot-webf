import fs from "node:fs";
import path from "node:path";
import zlib from "node:zlib";
import type {
  CatalogClubSummary,
  CatalogPlayerSummary,
  CatalogRegionSummary,
} from "@/application/dtos/catalog.dto";
import type { ImportedCatalog } from "@/infrastructure/parsers/brasfoot-reference-parser";
import { normalizeKey } from "@/infrastructure/parsers/brasfoot-reference-parser";
import { applySeason2027Overlay } from "@/infrastructure/catalog/season-2027-overlay";

export type { CatalogClubSummary, CatalogPlayerSummary, CatalogRegionSummary };

let cachedCatalog: ImportedCatalog | null = null;
let cachedRegions: CatalogRegionSummary[] | null = null;
let cachedClubs: CatalogClubSummary[] | null = null;
let cachedPlayers: CatalogPlayerSummary[] | null = null;
let inflightCatalogLoad: Promise<ImportedCatalog> | null = null;

function resolveCatalogPath(): string {
  return path.join(process.cwd(), "data", "generated", "catalog.json");
}

function resolveCatalogGzipPath(): string {
  return path.join(process.cwd(), "data", "generated", "catalog.json.gz");
}

function isGzipBuffer(buf: Buffer): boolean {
  return buf.length >= 2 && buf[0] === 0x1f && buf[1] === 0x8b;
}

function resolveRemoteCatalogUrl(): string | null {
  const explicit = process.env.CATALOG_URL?.trim();
  if (explicit) return explicit;
  const assetsBase = process.env.NEXT_PUBLIC_ASSETS_BASE_URL?.trim();
  if (assetsBase) {
    return `${assetsBase.replace(/\/+$/, "")}/catalog.json.gz`;
  }
  return null;
}

function setCatalogCache(catalog: ImportedCatalog): ImportedCatalog {
  cachedCatalog = applySeason2027Overlay(catalog);
  cachedRegions = null;
  cachedClubs = null;
  cachedPlayers = null;
  return cachedCatalog;
}

export function resetCatalogCache(): void {
  cachedCatalog = null;
  cachedRegions = null;
  cachedClubs = null;
  cachedPlayers = null;
  inflightCatalogLoad = null;
}

export function loadImportedCatalog(): ImportedCatalog {
  if (cachedCatalog) return cachedCatalog;
  const filePath = resolveCatalogPath();
  if (fs.existsSync(filePath)) {
    const raw = fs.readFileSync(filePath, "utf8");
    return setCatalogCache(JSON.parse(raw) as ImportedCatalog);
  }
  const gzPath = resolveCatalogGzipPath();
  if (fs.existsSync(gzPath)) {
    const compressed = fs.readFileSync(gzPath);
    const raw = zlib.gunzipSync(compressed).toString("utf8");
    return setCatalogCache(JSON.parse(raw) as ImportedCatalog);
  }
  throw new Error(
    "Catálogo ainda não disponível. Configure CATALOG_URL / NEXT_PUBLIC_ASSETS_BASE_URL ou execute 'yarn import:references'.",
  );
}

export async function ensureCatalogLoaded(): Promise<ImportedCatalog> {
  if (cachedCatalog) return cachedCatalog;
  if (inflightCatalogLoad) return inflightCatalogLoad;

  inflightCatalogLoad = (async () => {
    const localJson = resolveCatalogPath();
    if (fs.existsSync(localJson)) {
      const raw = fs.readFileSync(localJson, "utf8");
      return setCatalogCache(JSON.parse(raw) as ImportedCatalog);
    }

    const localGz = resolveCatalogGzipPath();
    if (fs.existsSync(localGz)) {
      const compressed = fs.readFileSync(localGz);
      const raw = zlib.gunzipSync(compressed).toString("utf8");
      return setCatalogCache(JSON.parse(raw) as ImportedCatalog);
    }

    const remoteUrl = resolveRemoteCatalogUrl();
    if (!remoteUrl) {
      throw new Error(
        "Catálogo ainda não disponível. Configure CATALOG_URL / NEXT_PUBLIC_ASSETS_BASE_URL ou execute 'yarn import:references'.",
      );
    }

    const res = await fetch(remoteUrl);
    if (!res.ok) {
      throw new Error(`Falha ao baixar catálogo remoto (HTTP ${res.status}).`);
    }
    const buffer = Buffer.from(await res.arrayBuffer());
    const jsonText =
      isGzipBuffer(buffer) || remoteUrl.toLowerCase().endsWith(".gz")
        ? zlib.gunzipSync(buffer).toString("utf8")
        : buffer.toString("utf8");
    return setCatalogCache(JSON.parse(jsonText) as ImportedCatalog);
  })().finally(() => {
    inflightCatalogLoad = null;
  });

  return inflightCatalogLoad;
}

export function getCatalogStats(): ImportedCatalog["stats"] {
  return loadImportedCatalog().stats;
}

export function getCatalogRegionsSummary(): readonly CatalogRegionSummary[] {
  if (cachedRegions) return cachedRegions;
  const catalog = loadImportedCatalog();
  const clubsByCountry = new Map<string, number>();
  for (const club of catalog.clubs) {
    clubsByCountry.set(club.countryCode, (clubsByCountry.get(club.countryCode) ?? 0) + 1);
  }
  const leaguesByCountry = new Map<string, number>();
  for (const league of catalog.leagues) {
    leaguesByCountry.set(league.countryCode, (leaguesByCountry.get(league.countryCode) ?? 0) + 1);
  }
  cachedRegions = catalog.regions
    .map((r) => ({
      ...r,
      clubCount: clubsByCountry.get(r.countryCode) ?? 0,
      leagueCount: leaguesByCountry.get(r.countryCode) ?? 0,
    }))
    .sort((a, b) => a.name.localeCompare(b.name, "pt-BR"));
  return cachedRegions;
}

function getClubSummaries(): readonly CatalogClubSummary[] {
  if (cachedClubs) return cachedClubs;
  const catalog = loadImportedCatalog();
  cachedClubs = catalog.clubs
    .map((c) => {
      const totalOvr = c.players.reduce((sum, p) => sum + p.overall, 0);
      const avgOverall = c.players.length > 0 ? Math.round(totalOvr / c.players.length) : 60;
      return {
        id: c.id,
        countryCode: c.countryCode,
        countryName: c.countryName,
        name: c.name,
        slug: c.slug,
        assetKey: c.assetKey ?? c.slug,
        reputation: c.reputation,
        stadiumName: c.stadiumName,
        stadiumCapacity: c.stadiumCapacity,
        coachName: c.coachName,
        primaryColor: c.primaryColor,
        secondaryColor: c.secondaryColor,
        playerCount: c.players.length,
        avgOverall,
      };
    })
    .sort((a, b) => b.reputation - a.reputation || a.name.localeCompare(b.name, "pt-BR"));
  return cachedClubs;
}

export function searchCatalogClubs(params: {
  readonly countryCode?: string;
  readonly query?: string;
  readonly limit?: number;
}): readonly CatalogClubSummary[] {
  const limit = Math.min(Math.max(params.limit ?? 80, 1), 600);
  const country = params.countryCode?.trim().toUpperCase();
  const qNorm = params.query ? normalizeKey(params.query) : "";
  const results: CatalogClubSummary[] = [];

  for (const club of getClubSummaries()) {
    if (country && country !== "ALL" && club.countryCode !== country) continue;
    if (qNorm && !normalizeKey(club.name).includes(qNorm) && !club.slug.includes(qNorm)) {
      continue;
    }
    results.push(club);
    if (results.length >= limit) break;
  }
  return results;
}

function getPlayerSummaries(): readonly CatalogPlayerSummary[] {
  if (cachedPlayers) return cachedPlayers;
  const catalog = loadImportedCatalog();
  const list: CatalogPlayerSummary[] = [];
  for (const club of catalog.clubs) {
    for (const p of club.players) {
      list.push({
        id: p.id,
        name: p.name,
        age: p.age,
        nationalityCode: p.nationalityCode,
        primaryPosition: p.primaryPosition,
        overall: p.overall,
        potential: p.potential,
        marketValue: p.marketValue,
        wage: p.wage,
        clubId: club.id,
        clubName: club.name,
        clubCountryCode: club.countryCode,
        clubAssetKey: club.assetKey ?? club.slug,
      });
    }
  }
  list.sort((a, b) => b.overall - a.overall);
  cachedPlayers = list;
  return cachedPlayers;
}

export function searchCatalogPlayers(params: {
  readonly countryCode?: string;
  readonly clubId?: string;
  readonly query?: string;
  readonly limit?: number;
}): readonly CatalogPlayerSummary[] {
  const limit = Math.min(Math.max(params.limit ?? 60, 1), 200);
  const country = params.countryCode?.trim().toUpperCase();
  const clubId = params.clubId?.trim();
  const qNorm = params.query ? normalizeKey(params.query) : "";
  const results: CatalogPlayerSummary[] = [];

  for (const p of getPlayerSummaries()) {
    if (country && country !== "ALL" && p.clubCountryCode !== country) continue;
    if (clubId && p.clubId !== clubId) continue;
    if (qNorm && !normalizeKey(p.name).includes(qNorm) && !normalizeKey(p.clubName).includes(qNorm)) {
      continue;
    }
    results.push(p);
    if (results.length >= limit) break;
  }
  return results;
}

