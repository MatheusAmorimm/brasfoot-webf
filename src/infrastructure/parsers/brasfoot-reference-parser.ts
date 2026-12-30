import crypto from "node:crypto";
import fs from "node:fs";
import path from "node:path";
import { z } from "zod";
import type { PlayerAttributes } from "@/domain/entities/player";
import {
  calculateMarketValue,
  calculateMonthlyWage,
  calculateOverall,
} from "@/domain/services/overall-calculator";
import { clamp } from "@/domain/services/seeded-rng";
import type { PlayStyle, Position } from "@/domain/types/enums";
import {
  BRAZIL_STATE_CODES,
  COUNTRY_BY_CODE,
  getCountryMetadataById,
} from "@/infrastructure/parsers/country-catalog";
import {
  isJavaObject,
  JavaSerializationReader,
  type JavaObject,
} from "@/infrastructure/parsers/java-serialization-reader";

const UUID_NAMESPACE = "6ba7b810-9dad-11d1-80b4-00c04fd430c8";

export function deterministicUuidV5(name: string): string {
  const nsBytes = Buffer.from(UUID_NAMESPACE.replace(/-/g, ""), "hex");
  const hash = crypto
    .createHash("sha1")
    .update(nsBytes)
    .update(Buffer.from(name, "utf8"))
    .digest();
  hash[6] = ((hash[6] ?? 0) & 0x0f) | 0x50;
  hash[8] = ((hash[8] ?? 0) & 0x3f) | 0x80;
  const hex = hash.subarray(0, 16).toString("hex");
  return `${hex.slice(0, 8)}-${hex.slice(8, 12)}-${hex.slice(12, 16)}-${hex.slice(16, 20)}-${hex.slice(20, 32)}`;
}

export function normalizeKey(input: string): string {
  return input
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, "");
}

function hashSeed(input: string): number {
  const digest = crypto.createHash("md5").update(input).digest();
  return digest.readUInt32BE(0);
}

const catalogClubSchema = z.object({
  id: z.string().uuid(),
  source: z.enum(["ref2", "ref1"]),
  countryCode: z.string().min(2),
  countryName: z.string().min(1),
  slug: z.string().min(1),
  assetKey: z.string().min(1),
  name: z.string().min(1),
  stadiumName: z.string(),
  stadiumCapacity: z.number().int().min(1000),
  coachName: z.string(),
  reputation: z.number().int().min(1).max(100),
  rawStrength: z.number().int().min(0).max(30).default(10),
  tierLevel: z.number().int().min(0).max(10).default(1),
  stateCode: z.string().nullable().default(null),
  primaryColor: z.string(),
  secondaryColor: z.string(),
  players: z.array(
    z.object({
      id: z.string().uuid(),
      name: z.string().min(1),
      age: z.number().int().min(15).max(50),
      nationalityCode: z.string().min(2),
      primaryPosition: z.string(),
      secondaryPositions: z.array(z.string()),
      preferredFoot: z.enum(["left", "right", "both"]),
      overall: z.number().int().min(1).max(99),
      potential: z.number().int().min(1).max(99),
      playStyles: z.array(z.string()),
      marketValue: z.number().int().min(0),
      wage: z.number().int().min(0),
      isStarter: z.boolean(),
      attributes: z.record(z.string(), z.union([z.string(), z.number()])),
    }),
  ),
});

export const catalogSchema = z.object({
  generatedAt: z.string(),
  stats: z.object({
    countries: z.number().int(),
    nationalLeagues: z.number().int(),
    stateCompetitions: z.number().int(),
    clubsTotal: z.number().int(),
    clubsFromRef2: z.number().int(),
    clubsFromRef1Fallback: z.number().int(),
    duplicatesMerged: z.number().int(),
    playersTotal: z.number().int(),
  }),
  regions: z.array(
    z.object({
      id: z.string().uuid(),
      countryCode: z.string(),
      name: z.string(),
      confederation: z.string(),
      calendarType: z.enum(["annual", "european"]),
      climateZone: z.string(),
      hemisphere: z.enum(["north", "south"]),
    }),
  ),
  leagues: z.array(
    z.object({
      id: z.string().uuid(),
      countryCode: z.string(),
      name: z.string(),
      division: z.number().int().min(1),
      clubCount: z.number().int().min(0),
      relegatedCount: z.number().int().min(0),
      relegatedDirect: z.number().int().min(0).default(0),
      promotedPlayoffSlots: z.number().int().min(0).default(0),
      doubleRoundRobin: z.boolean(),
      formula: z.number().int().default(2),
      groupCount: z.number().int().min(0).default(0),
      knockoutCount: z.number().int().min(0).default(0),
      relegationPlayoff: z.number().int().min(0).default(0),
    }),
  ),
  stateCompetitions: z.array(
    z.object({
      id: z.string().uuid(),
      stateCode: z.string(),
      tier: z.number().int().min(1),
      name: z.string(),
      mode: z.string().default("RR"),
      size: z.number().int(),
      groups: z.number().int().min(0).default(0),
      qualifyCount: z.number().int().min(0).default(0),
      relegatedCount: z.number().int().min(0).default(0),
      turns: z.number().int().min(1).max(2).default(1),
      cross: z.boolean().default(false),
      label: z.string().default(""),
      memberSlugs: z.array(z.string()),
      memberAssetKeys: z.array(z.string()).default([]),
    }),
  ),
  clubs: z.array(catalogClubSchema),
});

export type ImportedCatalog = z.infer<typeof catalogSchema>;

function mapPosition(rawPos: number, preferredFoot: number, seed: number): {
  primary: Position;
  secondary: Position[];
} {
  switch (rawPos) {
    case 0:
      return { primary: "GOL", secondary: [] };
    case 1:
      return preferredFoot === 1
        ? { primary: "LE", secondary: ["ALA", "ME"] }
        : { primary: "LD", secondary: ["ALA", "MD"] };
    case 2:
      return { primary: "ZAG", secondary: seed % 5 === 0 ? ["VOL"] : [] };
    case 3: {
      const mod = seed % 5;
      if (mod === 0) return { primary: "VOL", secondary: ["MC"] };
      if (mod === 1) return { primary: "MEI", secondary: ["MC", "SA"] };
      if (mod === 2) return { primary: "MD", secondary: ["PD", "MC"] };
      if (mod === 3) return { primary: "ME", secondary: ["PE", "MC"] };
      return { primary: "MC", secondary: ["VOL", "MEI"] };
    }
    default: {
      const mod = seed % 4;
      if (mod === 0) return { primary: "PD", secondary: ["MD", "SA"] };
      if (mod === 1) return { primary: "PE", secondary: ["ME", "SA"] };
      if (mod === 2) return { primary: "SA", secondary: ["ATA", "MEI"] };
      return { primary: "ATA", secondary: ["SA"] };
    }
  }
}

function deriveAttributes(
  primary: Position,
  clubStrength: number,
  isStarter: boolean,
  isStar: boolean,
  seed: number,
): PlayerAttributes {
  const jitter = (offset: number): number => ((seed >>> offset) % 9) - 4;
  const base = clamp(
    Math.round(44 + clubStrength * 1.65 + (isStarter ? 4 : -2) + (isStar ? 7 : 0)),
    40,
    92,
  );

  if (primary === "GOL") {
    return {
      kind: "goalkeeper",
      diving: clamp(base + jitter(0), 38, 97),
      handling: clamp(base + jitter(4), 38, 97),
      kicking: clamp(base - 4 + jitter(8), 35, 94),
      reflexes: clamp(base + 2 + jitter(12), 40, 98),
      speed: clamp(Math.round(base * 0.68) + jitter(16), 30, 82),
      positioning: clamp(base + jitter(20), 38, 97),
    };
  }

  const isDef = primary === "ZAG" || primary === "LD" || primary === "LE" || primary === "ALA";
  const isMid = primary === "VOL" || primary === "MC" || primary === "MEI" || primary === "MD" || primary === "ME";
  const isAtt = primary === "PD" || primary === "PE" || primary === "SA" || primary === "ATA";

  return {
    kind: "outfield",
    pace: clamp(base + (primary === "ZAG" ? -8 : isAtt || primary === "LD" || primary === "LE" ? 5 : 0) + jitter(0), 35, 99),
    shooting: clamp(base + (isAtt ? 6 : isDef ? -16 : -2) + jitter(4), 28, 98),
    passing: clamp(base + (isMid ? 5 : primary === "ZAG" ? -6 : 0) + jitter(8), 32, 97),
    dribbling: clamp(base + (primary === "MEI" || primary === "PD" || primary === "PE" ? 6 : primary === "ZAG" ? -12 : 0) + jitter(12), 30, 98),
    defending: clamp(base + (isDef ? 7 : primary === "VOL" ? 5 : isAtt ? -24 : -4) + jitter(16), 24, 98),
    physical: clamp(base + (primary === "ZAG" || primary === "ATA" || primary === "VOL" ? 4 : -2) + jitter(20), 35, 97),
  };
}

function derivePlayStyles(primary: Position, isStar: boolean, seed: number): PlayStyle[] {
  const styles: PlayStyle[] = [];
  if (primary === "GOL") {
    if (isStar) styles.push("penalty_saver");
    if (seed % 3 === 0) styles.push("sweeper_keeper");
    return styles.slice(0, 3);
  }
  if (isStar) {
    styles.push(primary === "ATA" || primary === "SA" ? "clinical_finisher" : "playmaker");
  }
  if (primary === "VOL" && seed % 2 === 0) styles.push("ball_winner");
  if ((primary === "PD" || primary === "PE") && seed % 2 === 0) styles.push("speedster");
  if (primary === "ZAG" && seed % 3 === 0) styles.push("leader");
  if (primary === "MC" && seed % 3 === 1) styles.push("engine");
  return styles.slice(0, 3);
}

function num(obj: JavaObject, key: string, fallback = 0): number {
  const v = obj[key];
  return typeof v === "number" && Number.isFinite(v) ? v : fallback;
}

function str(obj: JavaObject, key: string, fallback = ""): string {
  const v = obj[key];
  return typeof v === "string" && v.trim().length > 0 ? v.trim() : fallback;
}

function bool(obj: JavaObject, key: string): boolean {
  return obj[key] === true;
}

export function parseClubBanFile(
  filePath: string,
  source: "ref2" | "ref1",
): ImportedCatalog["clubs"][number] | null {
  const buf = fs.readFileSync(filePath);
  const root = new JavaSerializationReader(buf).readRoot();
  if (!isJavaObject(root)) return null;

  const country = getCountryMetadataById(num(root, "a", 29));
  const rawSlug = str(root, "d", path.basename(filePath, ".ban"));
  const name = str(root, "e", rawSlug);
  const clubStrength = clamp(num(root, "c", 10), 1, 25);
  const tierLevel = clamp(num(root, "n", 1), 0, 10);
  const stateIdx = num(root, "b", -1);
  const stateCode =
    country.code === "BRA" && stateIdx >= 0 && stateIdx < BRAZIL_STATE_CODES.length
      ? (BRAZIL_STATE_CODES[stateIdx] ?? null)
      : null;
  const reputation = clamp(Math.round(clubStrength * 3.8 + tierLevel * 1.5), 15, 98);
  const clubUuid = deterministicUuidV5(`club:${country.code}:${normalizeKey(name)}`);

  const rawPlayers = Array.isArray(root.l) ? root.l : [];
  const players = rawPlayers
    .filter(isJavaObject)
    .map((p, idx) => {
      const pName = str(p, "a", `Jogador ${idx + 1}`);
      const age = clamp(num(p, "d", 24), 16, 45);
      const nat = getCountryMetadataById(num(p, "c", country.numericId));
      const rawPos = num(p, "e", 3);
      const isStarter = num(p, "f", 0) === 1;
      const isStar = bool(p, "b");
      const rawFoot = num(p, "i", 0);
      const seed = hashSeed(`${clubUuid}:${normalizeKey(pName)}:${idx}`);
      const { primary, secondary } = mapPosition(rawPos, rawFoot, seed);
      const attrs = deriveAttributes(primary, clubStrength, isStarter, isStar, seed);
      const overall = calculateOverall(primary, attrs);
      const potential = clamp(
        overall + (age <= 21 ? 6 + (seed % 12) : age <= 24 ? 2 + (seed % 6) : 0),
        overall,
        96,
      );

      return {
        id: deterministicUuidV5(`player:${clubUuid}:${normalizeKey(pName)}:${idx}`),
        name: pName,
        age,
        nationalityCode: nat.code,
        primaryPosition: primary,
        secondaryPositions: secondary,
        preferredFoot: rawFoot === 1 ? ("left" as const) : ("right" as const),
        overall,
        potential,
        playStyles: derivePlayStyles(primary, isStar, seed),
        marketValue: calculateMarketValue(overall, age, potential, reputation),
        wage: calculateMonthlyWage(overall, reputation),
        isStarter,
        attributes: attrs as unknown as Record<string, string | number>,
      };
    });

  return {
    id: clubUuid,
    source,
    countryCode: country.code,
    countryName: country.name,
    slug: normalizeKey(rawSlug) || normalizeKey(name),
    assetKey: rawSlug.toLowerCase(),
    name,
    stadiumName: str(root, "f", "Estádio Municipal"),
    stadiumCapacity: Math.max(1000, num(root, "g", 12000)),
    coachName: str(root, "h", "Técnico"),
    reputation,
    rawStrength: clubStrength,
    tierLevel,
    stateCode,
    primaryColor: str(root, "cor1", "#16a34a"),
    secondaryColor: str(root, "cor2", "#ffffff"),
    players,
  };
}

export function parseCountryCfgFiles(dir: string): ImportedCatalog["leagues"] {
  if (!fs.existsSync(dir)) return [];
  const leagues: ImportedCatalog["leagues"] = [];
  const files = fs.readdirSync(dir).filter((f) => f.endsWith(".cfg")).sort();

  for (const file of files) {
    const code = file.replace(/\.cfg$/i, "").toUpperCase();
    const root = new JavaSerializationReader(fs.readFileSync(path.join(dir, file))).readRoot();
    if (!isJavaObject(root) || !Array.isArray(root.a)) continue;

    for (const item of root.a) {
      if (!isJavaObject(item)) continue;
      const division = Math.max(1, num(item, "divisao", 1));
      const name = str(item, "nomeDivisao", str(item, "nome", `${code} Div ${division}`));
      leagues.push({
        id: deterministicUuidV5(`league:${code}:${division}`),
        countryCode: code,
        name,
        division,
        clubCount: Math.max(0, num(item, "nTimes", 20)),
        relegatedCount: Math.max(0, num(item, "nRebaixados", 0)),
        relegatedDirect: Math.max(0, num(item, "rebaixadosDireto", 0)),
        promotedPlayoffSlots: Math.max(0, num(item, "vagasSobemPeloMataMata", 0)),
        doubleRoundRobin: item.doisTurnos === true || num(item, "doisTurnos", 1) === 1,
        formula: num(item, "formula", 2),
        groupCount: Math.max(0, num(item, "nGrupos", 0)),
        knockoutCount: Math.max(0, num(item, "numeroTimesMataMata", 0)),
        relegationPlayoff: Math.max(0, num(item, "playoffRebaixamento", 0)),
      });
    }
  }
  return leagues;
}

export function parseStatePropertiesFile(
  filePath: string,
): ImportedCatalog["stateCompetitions"] {
  if (!fs.existsSync(filePath)) return [];
  const text = fs.readFileSync(filePath, "utf8");
  const grouped = new Map<
    string,
    {
      stateCode: string;
      tier: number;
      name?: string;
      mode?: string;
      size?: number;
      groups?: number;
      qualifyCount?: number;
      relegatedCount?: number;
      turns?: number;
      cross?: boolean;
      label?: string;
      members?: string[];
      memberAssetKeys?: string[];
    }
  >();

  for (const rawLine of text.split(/\r?\n/)) {
    const line = rawLine.trim();
    if (!line || line.startsWith("#")) continue;
    const eq = line.indexOf("=");
    if (eq === -1) continue;
    const key = line.slice(0, eq).trim();
    const value = line.slice(eq + 1).trim();
    const match = key.match(/^([A-Z]{2})\.(\d+)\.(name|mode|size|groups|qualify|down|turns|cross|label|members)$/);
    if (!match) continue;
    const [, stateCode = "", tierStr = "1", prop = ""] = match;
    const gKey = `${stateCode}.${tierStr}`;
    const current = grouped.get(gKey) ?? { stateCode, tier: Number(tierStr) };
    if (prop === "name") current.name = value;
    else if (prop === "mode") current.mode = value;
    else if (prop === "size") current.size = Number(value) || 0;
    else if (prop === "groups") current.groups = Number(value) || 0;
    else if (prop === "qualify") current.qualifyCount = Number(value) || 0;
    else if (prop === "down") current.relegatedCount = Number(value) || 0;
    else if (prop === "turns") current.turns = Number(value) === 2 ? 2 : 1;
    else if (prop === "cross") current.cross = value === "true";
    else if (prop === "label") current.label = value;
    else if (prop === "members") {
      const rawList = value.split(",").map((s) => s.trim().toLowerCase()).filter(Boolean);
      current.memberAssetKeys = rawList;
      current.members = rawList.map((s) => normalizeKey(s)).filter(Boolean);
    }
    grouped.set(gKey, current);
  }

  return [...grouped.values()]
    .filter((g) => Boolean(g.name))
    .map((g) => ({
      id: deterministicUuidV5(`state:${g.stateCode}:${g.tier}`),
      stateCode: g.stateCode,
      tier: g.tier,
      name: g.name ?? `${g.stateCode} ${g.tier}`,
      mode: g.mode ?? "RR",
      size: g.size ?? g.memberAssetKeys?.length ?? 0,
      groups: g.groups ?? 0,
      qualifyCount: g.qualifyCount ?? 0,
      relegatedCount: g.relegatedCount ?? 0,
      turns: g.turns ?? 1,
      cross: g.cross ?? false,
      label: g.label ?? "",
      memberSlugs: g.members ?? [],
      memberAssetKeys: g.memberAssetKeys ?? [],
    }));
}

export interface ImportOptions {
  readonly ref2Dir: string;
  readonly ref1Dir: string;
}

/**
 * Loads _referencias-2 FIRST (highest priority), then fills only missing clubs from _referencia.
 * Deduplicates strictly by normalized (countryCode + clubName) and emits deterministic UUIDv5 IDs.
 */
export function importBrasfootCatalog(options: ImportOptions): ImportedCatalog {
  const leagues = parseCountryCfgFiles(path.join(options.ref2Dir, "conf_ligas_nacionais"));
  const ref2StateFile = path.join(options.ref2Dir, "conf_estadual", "brasil-2026.properties");
  const ref1StateFile = path.join(options.ref1Dir, "conf_estadual", "brasil-2026.properties");
  const stateCompetitions = parseStatePropertiesFile(
    fs.existsSync(ref2StateFile) ? ref2StateFile : ref1StateFile,
  );

  const clubMap = new Map<string, ImportedCatalog["clubs"][number]>();
  let clubsFromRef2 = 0;
  let clubsFromRef1Fallback = 0;
  let duplicatesMerged = 0;

  const ingestDir = (baseDir: string, source: "ref2" | "ref1"): void => {
    const teamsDir = path.join(baseDir, "teams");
    if (!fs.existsSync(teamsDir)) return;
    const files = fs.readdirSync(teamsDir).filter((f) => f.endsWith(".ban")).sort();
    for (const file of files) {
      const club = parseClubBanFile(path.join(teamsDir, file), source);
      if (!club) continue;
      const dedupeKey = `${club.countryCode}:${normalizeKey(club.name)}`;
      if (clubMap.has(dedupeKey)) {
        duplicatesMerged += 1;
        continue;
      }
      clubMap.set(dedupeKey, club);
      if (source === "ref2") clubsFromRef2 += 1;
      else clubsFromRef1Fallback += 1;
    }
  };

  ingestDir(options.ref2Dir, "ref2");
  ingestDir(options.ref1Dir, "ref1");

  const clubs = [...clubMap.values()];
  const regions = [...COUNTRY_BY_CODE.values()].map((c) => ({
    id: deterministicUuidV5(`region:${c.code}`),
    countryCode: c.code,
    name: c.name,
    confederation: c.confederation,
    calendarType: c.calendarType,
    climateZone: c.climateZone,
    hemisphere: c.hemisphere,
  }));

  const playersTotal = clubs.reduce((acc, c) => acc + c.players.length, 0);

  return catalogSchema.parse({
    generatedAt: new Date().toISOString(),
    stats: {
      countries: regions.length,
      nationalLeagues: leagues.length,
      stateCompetitions: stateCompetitions.length,
      clubsTotal: clubs.length,
      clubsFromRef2,
      clubsFromRef1Fallback,
      duplicatesMerged,
      playersTotal,
    },
    regions,
    leagues,
    stateCompetitions,
    clubs,
  });
}

