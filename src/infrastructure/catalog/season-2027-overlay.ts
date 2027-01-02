import type { PlayerAttributes } from "@/domain/entities/player";
import { calculateMarketValue, calculateMonthlyWage, calculateOverall } from "@/domain/services/overall-calculator";
import type { ImportedCatalog } from "@/infrastructure/parsers/brasfoot-reference-parser";

type RawClub = ImportedCatalog["clubs"][number];
type RawPlayer = RawClub["players"][number];

const SERIE_A_2027_KEYS = new Set([
  "flarj",
  "palmeiras",
  "corinthians_bra",
  "atleticomg_bra",
  "flurj",
  "saopaulo_bra",
  "atleticopr_bra",
  "bahia",
  "cruzeiro_bra",
  "gremio",
  "santos",
  "vasco",
  "bragantino_bra",
  "coritiba_bra",
  "miirassol_sp",
  "vitoria",
  "novorinzontino_sp",
  "juventude",
  "vilago",
  "fortaleza",
]);

const RELEGATED_TO_SERIE_B_2027_KEYS = new Set([
  "botafogorj_bra",
  "internacional_bra",
  "remo",
  "chapecoense_bra",
]);

const JUVENTUS_DEPARTURES_2027 = new Set([
  "romário",
  "romario",
  "rodriguinho",
  "paulinho",
  "keven",
  "andrew",
]);

interface NewSigningSpec {
  readonly id: string;
  readonly name: string;
  readonly primaryPosition: RawPlayer["primaryPosition"];
  readonly nationalityCode: string;
  readonly age: number;
  readonly overall: number;
  readonly potential: number;
  readonly preferredFoot: "left" | "right" | "both";
}

const JUVENTUS_SIGNINGS_2027: readonly NewSigningSpec[] = [
  { id: "20270001-0001-4000-8000-000000000001", name: "Juan Zuluaga", primaryPosition: "VOL", nationalityCode: "COL", age: 33, overall: 65, potential: 65, preferredFoot: "right" },
  { id: "20270001-0001-4000-8000-000000000002", name: "Mário Sérgio", primaryPosition: "LE", nationalityCode: "BRA", age: 28, overall: 62, potential: 64, preferredFoot: "left" },
  { id: "20270001-0001-4000-8000-000000000003", name: "Wanderson", primaryPosition: "ZAG", nationalityCode: "BRA", age: 31, overall: 63, potential: 63, preferredFoot: "right" },
  { id: "20270001-0001-4000-8000-000000000004", name: "Zé Marcos", primaryPosition: "ZAG", nationalityCode: "BRA", age: 28, overall: 63, potential: 66, preferredFoot: "left" },
  { id: "20270001-0001-4000-8000-000000000005", name: "Gabriel Silva", primaryPosition: "MEI", nationalityCode: "BRA", age: 25, overall: 62, potential: 69, preferredFoot: "right" },
  { id: "20270001-0001-4000-8000-000000000006", name: "Pedrinho", primaryPosition: "PD", nationalityCode: "BRA", age: 26, overall: 63, potential: 68, preferredFoot: "right" },
  { id: "20270001-0001-4000-8000-000000000007", name: "Max", primaryPosition: "ATA", nationalityCode: "BRA", age: 25, overall: 61, potential: 67, preferredFoot: "right" },
];

function norm(value: string): string {
  return value
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .toLowerCase()
    .trim();
}

function makeRawPlayer(spec: NewSigningSpec, clubRep: number): RawPlayer {
  const b = spec.overall;
  const attrs: PlayerAttributes =
    spec.primaryPosition === "GOL"
      ? {
          kind: "goalkeeper",
          diving: b + 1,
          handling: b,
          kicking: b - 2,
          reflexes: b + 2,
          speed: Math.max(40, b - 10),
          positioning: b,
        }
      : {
          kind: "outfield",
          pace: b + (spec.primaryPosition === "PD" || spec.primaryPosition === "LE" ? 4 : -1),
          shooting: b + (spec.primaryPosition === "ATA" || spec.primaryPosition === "PD" ? 3 : -6),
          passing: b + (spec.primaryPosition === "MEI" || spec.primaryPosition === "VOL" ? 3 : -3),
          dribbling: b + (spec.primaryPosition === "MEI" || spec.primaryPosition === "PD" ? 3 : -4),
          defending: b + (spec.primaryPosition === "ZAG" || spec.primaryPosition === "VOL" || spec.primaryPosition === "LE" ? 4 : -10),
          physical: b + (spec.primaryPosition === "ZAG" || spec.primaryPosition === "VOL" ? 3 : -1),
        };
  const overall = calculateOverall(
    spec.primaryPosition as Parameters<typeof calculateOverall>[0],
    attrs,
  );
  const rawAttrs: Record<string, string | number> =
    attrs.kind === "goalkeeper"
      ? {
          kind: "goalkeeper",
          diving: attrs.diving,
          handling: attrs.handling,
          kicking: attrs.kicking,
          reflexes: attrs.reflexes,
          speed: attrs.speed,
          positioning: attrs.positioning,
        }
      : {
          kind: "outfield",
          pace: attrs.pace,
          shooting: attrs.shooting,
          passing: attrs.passing,
          dribbling: attrs.dribbling,
          defending: attrs.defending,
          physical: attrs.physical,
        };
  return {
    id: spec.id,
    name: spec.name,
    age: spec.age,
    nationalityCode: spec.nationalityCode,
    primaryPosition: spec.primaryPosition,
    secondaryPositions: [],
    preferredFoot: spec.preferredFoot,
    attributes: rawAttrs,
    overall,
    potential: Math.max(overall, spec.potential),
    playStyles: [],
    marketValue: calculateMarketValue(overall, spec.age, Math.max(overall, spec.potential), clubRep),
    wage: calculateMonthlyWage(overall, clubRep),
    isStarter: false,
  };
}

function replaceMemberKeys(
  keys: readonly string[],
  replacements: Readonly<Record<string, string>>,
): string[] {
  const out: string[] = [];
  const seen = new Set<string>();
  for (const k of keys) {
    const next = replacements[k.toLowerCase()] ?? k;
    const lower = next.toLowerCase();
    if (!seen.has(lower)) {
      seen.add(lower);
      out.push(next);
    }
  }
  return out;
}

/**
 * Pure, idempotent Season 2027 overlay applied on catalog load:
 * - Paulistão A1 2027: Juventus-SP & Ferroviária promoted; Ponte Preta & Velo Clube in A2.
 * - Brasileirão Série A 2027: exact 20 clubs (Novorizontino, Juventude, Vila Nova, Fortaleza in;
 *   Botafogo, Internacional, Remo, Chapecoense in Série B).
 * - Juventus-SP 2027 roster, coach Thiago Carvalho, and verified Jan/2027 BRA transfers.
 */
export function applySeason2027Overlay(catalog: ImportedCatalog): ImportedCatalog {
  // 1. Update SP state championship tiers for 2027
  const stateCompetitions = (catalog.stateCompetitions ?? []).map((st) => {
    if (st.stateCode !== "SP") return st;
    if (st.tier === 1) {
      const swap = { pontepreta_bra: "juventussp_bra", veloclubesp_bra: "ferroviaria_sp" };
      return {
        ...st,
        memberAssetKeys: replaceMemberKeys(st.memberAssetKeys, swap),
        memberSlugs: replaceMemberKeys(st.memberSlugs, swap),
        qualifyCount: 8,
        relegatedCount: 2,
        label: "16 clubes · 8 avançam às eliminatórias · vaga Série D",
      };
    }
    if (st.tier === 2) {
      const swap = { juventussp_bra: "pontepreta_bra", ferroviaria_sp: "veloclubesp_bra" };
      return {
        ...st,
        memberAssetKeys: replaceMemberKeys(st.memberAssetKeys, swap),
        memberSlugs: replaceMemberKeys(st.memberSlugs, swap),
      };
    }
    return st;
  });

  // 2. Clone clubs & rank BRA Série A/B 2027 cleanly
  const clubs: RawClub[] = (catalog.clubs ?? []).map((c) => {
    if (c.countryCode !== "BRA") return c;
    const key = (c.assetKey ?? c.slug).toLowerCase();
    if (key === "novorinzontino_sp") {
      return {
        ...c,
        name: "Fúria Novorizontino",
        rawStrength: Math.max(c.rawStrength ?? 0, 20),
        tierLevel: Math.max(c.tierLevel ?? 0, 4),
        players: [...c.players],
      };
    }
    if (SERIE_A_2027_KEYS.has(key)) {
      return {
        ...c,
        rawStrength: Math.max(c.rawStrength ?? 0, 20),
        tierLevel: Math.max(c.tierLevel ?? 0, 4),
        players: [...c.players],
      };
    }
    if (RELEGATED_TO_SERIE_B_2027_KEYS.has(key)) {
      return {
        ...c,
        rawStrength: 19,
        tierLevel: 3,
        players: [...c.players],
      };
    }
    return {
      ...c,
      rawStrength: Math.min(c.rawStrength ?? 0, 18),
      players: [...c.players],
    };
  });

  const clubIdxByKey = new Map<string, number>();
  for (let i = 0; i < clubs.length; i++) {
    const c = clubs[i]!;
    clubIdxByKey.set((c.assetKey ?? c.slug).toLowerCase(), i);
  }

  // Ensure Água Santa stays inside Série D range when available so SP keeps >= 3 Série D berths
  const aguaIdx = clubIdxByKey.get("aguasantasp_bra");
  if (aguaIdx !== undefined) {
    const braRanked = clubs
      .filter((c) => c.countryCode === "BRA")
      .sort(
        (a, b) =>
          (b.rawStrength ?? 0) - (a.rawStrength ?? 0) ||
          (b.tierLevel ?? 0) - (a.tierLevel ?? 0) ||
          a.name.localeCompare(b.name, "pt-BR"),
      );
    const cutoffStrength = braRanked[145]?.rawStrength ?? 8;
    const currentAgua = clubs[aguaIdx]!;
    if ((currentAgua.rawStrength ?? 0) < cutoffStrength) {
      clubs[aguaIdx] = {
        ...currentAgua,
        rawStrength: cutoffStrength,
        tierLevel: Math.max(currentAgua.tierLevel ?? 0, 1),
      };
    }
  }

  // Helper to move an existing player by name (optionally from a specific club) without duplicating IDs
  const movePlayer = (
    playerName: string,
    toClubKey: string,
    fromClubKey?: string,
  ): boolean => {
    const toIdx = clubIdxByKey.get(toClubKey);
    if (toIdx === undefined) return false;
    const toClub = clubs[toIdx]!;
    const targetNorm = norm(playerName);
    if (toClub.players.some((p) => norm(p.name) === targetNorm)) {
      return true;
    }
    const candidateIndices =
      fromClubKey !== undefined && clubIdxByKey.has(fromClubKey)
        ? [clubIdxByKey.get(fromClubKey)!]
        : clubs.map((_, idx) => idx);

    for (const idx of candidateIndices) {
      if (idx === toIdx) continue;
      const srcClub = clubs[idx]!;
      const pIdx = srcClub.players.findIndex((p) => norm(p.name) === targetNorm);
      if (pIdx !== -1) {
        const [moved] = srcClub.players.slice(pIdx, pIdx + 1);
        if (!moved) continue;
        clubs[idx] = {
          ...srcClub,
          players: srcClub.players.filter((_, k) => k !== pIdx),
        };
        clubs[toIdx] = {
          ...toClub,
          players: [...toClub.players, moved],
        };
        return true;
      }
    }
    return false;
  };

  // 3. Juventus-SP 2027 official coach, departures & signings
  const juvIdx = clubIdxByKey.get("juventussp_bra");
  if (juvIdx !== undefined) {
    const juv = clubs[juvIdx]!;
    const keptPlayers = juv.players.filter(
      (p) => !JUVENTUS_DEPARTURES_2027.has(norm(p.name)),
    );
    clubs[juvIdx] = {
      ...juv,
      coachName: "Thiago Carvalho",
      stadiumName: "Estádio Conde Rodolfo Crespi (Arena Javari)",
      stadiumCapacity: 3800,
      reputation: 36,
      rawStrength: 3,
      tierLevel: 1,
      players: keptPlayers,
    };

    for (const signing of JUVENTUS_SIGNINGS_2027) {
      const moved = movePlayer(signing.name, "juventussp_bra");
      if (!moved) {
        const currentJuv: RawClub = clubs[juvIdx]!;
        if (!currentJuv.players.some((p: RawPlayer) => norm(p.name) === norm(signing.name))) {
          clubs[juvIdx] = {
            ...currentJuv,
            players: [...currentJuv.players, makeRawPlayer(signing, currentJuv.reputation)],
          };
        }
      }
    }
  }

  // 4. Verified Jan/2027 Brazilian top-flight transfers
  if (!movePlayer("Raphael Veiga", "palmeiras")) {
    const palIdx = clubIdxByKey.get("palmeiras");
    if (palIdx !== undefined) {
      const pal = clubs[palIdx]!;
      clubs[palIdx] = {
        ...pal,
        players: [
          ...pal.players,
          makeRawPlayer(
            {
              id: "20270001-0001-4000-8000-000000000010",
              name: "Raphael Veiga",
              primaryPosition: "MEI",
              nationalityCode: "BRA",
              age: 31,
              overall: 80,
              potential: 80,
              preferredFoot: "left",
            },
            pal.reputation,
          ),
        ],
      };
    }
  }
  movePlayer("Patrick", "saopaulo_bra", "novorinzontino_sp");
  movePlayer("Kanu", "saopaulo_bra", "bahia");

  // 5. Ensure Baré-RR (9th official club of Roraimense 2026) exists when absent from legacy catalog
  if (!clubIdxByKey.has("barerr_bra")) {
    const bareSpecs: readonly NewSigningSpec[] = Array.from({ length: 18 }, (_, i) => ({
      id: `20260095-0001-4000-8000-${String(i + 1).padStart(12, "0")}`,
      name:
        [
          "Lucas Maciel", "Rafael Boa Vista", "Diego Cauamé", "Thiago Lavrado", "Bruno Murupu",
          "Mateus Roraima", "Felipe Rio Branco", "André Canarinho", "Pedro Caracaraí", "Caio Amajari",
          "Victor Normandia", "Henrique Cantá", "Gabriel Pacaraima", "João Bonfim", "Igor Alto Alegre",
          "Arthur Uiramutã", "Marcos Mucajaí", "Daniel Iracema",
        ][i] ?? `Jogador ${i + 1}`,
      primaryPosition:
        i < 2
          ? "GOL"
          : i < 7
            ? "ZAG"
            : i < 9
              ? "LD"
              : i < 11
                ? "LE"
                : i < 13
                  ? "VOL"
                  : i < 15
                    ? "MC"
                    : i < 16
                      ? "MEI"
                      : "ATA",
      nationalityCode: "BRA",
      age: 20 + (i % 10),
      overall: 49 + (i % 7),
      potential: 58 + (i % 8),
      preferredFoot: i % 4 === 0 ? "left" : "right",
    }));
    const bareClub: RawClub = {
      id: "20260095-0000-4000-8000-000000000001",
      source: "ref2",
      countryCode: "BRA",
      countryName: "Brasil",
      stateCode: "RR",
      slug: "barerr",
      assetKey: "barerr_bra",
      name: "Baré",
      primaryColor: "#dc2626",
      secondaryColor: "#111827",
      stadiumName: "Estádio Canarinho",
      stadiumCapacity: 4500,
      coachName: "Técnico",
      reputation: 42,
      rawStrength: 4,
      tierLevel: 1,
      players: bareSpecs.map((sp) => makeRawPlayer(sp, 42)),
    };
    clubs.push(bareClub);
  }

  return {
    ...catalog,
    stateCompetitions,
    clubs,
  };
}
