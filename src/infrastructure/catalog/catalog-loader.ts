import fs from "node:fs";
import path from "node:path";
import type { ImportedCatalog } from "@/infrastructure/parsers/brasfoot-reference-parser";
import { normalizeKey } from "@/infrastructure/parsers/brasfoot-reference-parser";

export interface CatalogRegionSummary {
  readonly id: string;
  readonly countryCode: string;
  readonly name: string;
  readonly confederation: string;
  readonly calendarType: "annual" | "european";
  readonly climateZone: string;
  readonly hemisphere: "north" | "south";
  readonly clubCount: number;
  readonly leagueCount: number;
}

export interface CatalogClubSummary {
  readonly id: string;
  readonly countryCode: string;
  readonly countryName: string;
  readonly name: string;
  readonly slug: string;
  readonly assetKey: string;
  readonly reputation: number;
  readonly stadiumName: string;
  readonly stadiumCapacity: number;
  readonly coachName: string;
  readonly primaryColor: string;
  readonly secondaryColor: string;
  readonly playerCount: number;
  readonly avgOverall: number;
}

export interface CatalogPlayerSummary {
  readonly id: string;
  readonly name: string;
  readonly age: number;
  readonly nationalityCode: string;
  readonly primaryPosition: string;
  readonly overall: number;
  readonly potential: number;
  readonly marketValue: number;
  readonly wage: number;
  readonly clubId: string;
  readonly clubName: string;
  readonly clubCountryCode: string;
  readonly clubAssetKey: string;
}

let cachedCatalog: ImportedCatalog | null = null;
let cachedRegions: CatalogRegionSummary[] | null = null;
let cachedClubs: CatalogClubSummary[] | null = null;
let cachedPlayers: CatalogPlayerSummary[] | null = null;

function resolveCatalogPath(): string {
  return path.join(process.cwd(), "data", "generated", "catalog.json");
}

export function loadImportedCatalog(): ImportedCatalog {
  if (cachedCatalog) return cachedCatalog;
  const filePath = resolveCatalogPath();
  if (!fs.existsSync(filePath)) {
    throw new Error(
      "Catálogo ainda não gerado. Execute 'npm run import:references' no terminal.",
    );
  }
  const raw = fs.readFileSync(filePath, "utf8");
  cachedCatalog = JSON.parse(raw) as ImportedCatalog;
  return cachedCatalog;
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
  const limit = Math.min(Math.max(params.limit ?? 80, 1), 250);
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

