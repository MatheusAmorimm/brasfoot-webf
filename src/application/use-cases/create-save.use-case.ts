import { applyTransferOverrides } from "@/application/use-cases/apply-transfer-override.use-case";
import type { Club } from "@/domain/entities/club";
import type { League, Region, Season } from "@/domain/entities/competition";
import type { Fixture } from "@/domain/entities/fixture";
import {
  createEmptySeasonStats,
  type Player,
  type PlayerAttributes,
} from "@/domain/entities/player";
import type { GameSave, SaveWorldState, TransferOverride } from "@/domain/entities/save";
import {
  createInitialStandings,
  generateKnockoutOpeningFixtures,
  generateRoundRobinFixtures,
  getSeasonDateRange,
} from "@/domain/services/calendar-scheduler";
import { selectBestStarters } from "@/domain/services/chemistry-calculator";
import { runSeasonSanityCheck } from "@/domain/services/season-transition-service";
import { createSeededRng } from "@/domain/services/seeded-rng";
import type {
  ClimateZone,
  Confederation,
  GameMode,
  Hemisphere,
  PlayStyle,
  Position,
} from "@/domain/types/enums";
import type { ImportedCatalog } from "@/infrastructure/parsers/brasfoot-reference-parser";

export interface CreateSaveInput {
  readonly name: string;
  readonly gameMode: GameMode;
  readonly userClubId: string;
  readonly selectedCountryCodes: readonly string[];
  readonly baseYear?: number;
  readonly seed?: number;
}

function toPlayerAttributes(raw: Record<string, string | number>): PlayerAttributes {
  if (raw.kind === "goalkeeper") {
    return {
      kind: "goalkeeper",
      diving: Number(raw.diving ?? 60),
      handling: Number(raw.handling ?? 60),
      kicking: Number(raw.kicking ?? 58),
      reflexes: Number(raw.reflexes ?? 62),
      speed: Number(raw.speed ?? 45),
      positioning: Number(raw.positioning ?? 60),
    };
  }
  return {
    kind: "outfield",
    pace: Number(raw.pace ?? 65),
    shooting: Number(raw.shooting ?? 60),
    passing: Number(raw.passing ?? 62),
    dribbling: Number(raw.dribbling ?? 62),
    defending: Number(raw.defending ?? 55),
    physical: Number(raw.physical ?? 64),
  };
}

function evenSlice<T>(items: readonly T[], targetCount: number): T[] {
  const capped = Math.min(items.length, targetCount);
  const even = capped % 2 === 0 ? capped : capped - 1;
  return even >= 4 ? items.slice(0, even) : [];
}

/**
 * Builds a complete, sanity-checked GameSave from the imported catalog.
 * - Classic mode activates only selectedCountryCodes (always including user club's country).
 * - Realistic mode activates ALL 44 countries under the hood (FIFA-style).
 * Always creates National Cups, State Cup (Brazil), and Continental Cups (Libertadores / Champions).
 */
export function createSaveFromCatalog(
  catalog: ImportedCatalog,
  input: CreateSaveInput,
  overrides: readonly TransferOverride[] = [],
): GameSave {
  const baseYear = input.baseYear ?? 2026;
  const rng = createSeededRng(input.seed ?? Date.now());
  const userCatalogClub = catalog.clubs.find((c) => c.id === input.userClubId);
  if (!userCatalogClub) {
    throw new Error("Clube selecionado não encontrado no catálogo.");
  }

  const activeCodeSet =
    input.gameMode === "realistic"
      ? new Set(catalog.regions.map((r) => r.countryCode))
      : new Set([...input.selectedCountryCodes.map((c) => c.toUpperCase()), userCatalogClub.countryCode]);

  const regions: Region[] = [];
  const leagues: League[] = [];
  const seasons: Season[] = [];
  const clubs: Club[] = [];
  const players: Player[] = [];
  const fixtures: Fixture[] = [];

  const clubsByCountry = new Map<string, ImportedCatalog["clubs"]>();
  for (const c of catalog.clubs) {
    if (!activeCodeSet.has(c.countryCode)) continue;
    const arr = clubsByCountry.get(c.countryCode) ?? [];
    arr.push(c);
    clubsByCountry.set(c.countryCode, arr);
  }

  const conmebolPool: string[] = [];
  const uefaPool: string[] = [];
  const regionByCode = new Map<string, Region>();

  for (const rawRegion of catalog.regions) {
    if (!activeCodeSet.has(rawRegion.countryCode)) continue;
    const countryClubs = [...(clubsByCountry.get(rawRegion.countryCode) ?? [])].sort(
      (a, b) => b.reputation - a.reputation,
    );
    if (countryClubs.length < 4) continue;

    const region: Region = {
      id: rawRegion.id,
      countryCode: rawRegion.countryCode,
      name: rawRegion.name,
      confederation: rawRegion.confederation as Confederation,
      calendarType: rawRegion.calendarType,
      climateZone: rawRegion.climateZone as ClimateZone,
      hemisphere: rawRegion.hemisphere as Hemisphere,
    };
    regions.push(region);
    regionByCode.set(region.countryCode, region);

    const isPrimary =
      rawRegion.countryCode === userCatalogClub.countryCode ||
      ["BRA", "ING", "ESP", "ITA", "ALE", "FRA", "POR", "ARG"].includes(rawRegion.countryCode);
    const maxDivisions = input.gameMode === "classic" || rawRegion.countryCode === userCatalogClub.countryCode ? 2 : isPrimary ? 2 : 1;
    const maxDivSize = input.gameMode === "realistic" && !isPrimary ? 8 : isPrimary ? 16 : 12;

    const div1Size = evenSlice(countryClubs, maxDivSize).length;
    if (div1Size < 4) continue;

    const div1Raw = countryClubs.slice(0, div1Size);
    const remaining = countryClubs.slice(div1Size);
    const div2Size = maxDivisions >= 2 ? evenSlice(remaining, Math.min(maxDivSize, remaining.length)).length : 0;
    const div2Raw = div2Size >= 4 ? remaining.slice(0, div2Size) : [];

    // Guarantee user's chosen club is included inside its country's active divisions
    if (rawRegion.countryCode === userCatalogClub.countryCode) {
      const inDiv1 = div1Raw.some((c) => c.id === userCatalogClub.id);
      const inDiv2 = div2Raw.some((c) => c.id === userCatalogClub.id);
      if (!inDiv1 && !inDiv2) {
        if (div2Raw.length >= 4) div2Raw[div2Raw.length - 1] = userCatalogClub;
        else div1Raw[div1Raw.length - 1] = userCatalogClub;
      }
    }

    const rawCfg = catalog.leagues
      .filter((l) => l.countryCode === rawRegion.countryCode)
      .sort((a, b) => a.division - b.division);
    const range = getSeasonDateRange(region.calendarType, baseYear);

    const divDefs: Array<{ division: number; rawClubs: typeof div1Raw; name: string; promoted: number; relegated: number }> = [
      {
        division: 1,
        rawClubs: div1Raw,
        name: rawCfg[0]?.name ?? `${region.name} Série A`,
        promoted: 0,
        relegated: div2Raw.length >= 4 ? 2 : 0,
      },
    ];
    if (div2Raw.length >= 4) {
      divDefs.push({
        division: 2,
        rawClubs: div2Raw,
        name: rawCfg[1]?.name ?? `${region.name} Série B`,
        promoted: 2,
        relegated: 0,
      });
    }

    const regionClubIds: string[] = [];
    for (const def of divDefs) {
      const league: League = {
        id: rng.uuid(),
        regionId: region.id,
        name: def.name,
        competitionType: "league",
        division: def.division,
        clubCount: def.rawClubs.length,
        promotedCount: def.promoted,
        relegatedCount: def.relegated,
        doubleRoundRobin: true,
        stateCode: null,
        seasonStartMonth: region.calendarType === "annual" ? 1 : 8,
        seasonEndMonth: region.calendarType === "annual" ? 12 : 5,
      };
      leagues.push(league);

      const divClubIds: string[] = [];
      for (const rc of def.rawClubs) {
        divClubIds.push(rc.id);
        regionClubIds.push(rc.id);
        if (def.division === 1 && divClubIds.length <= 4) {
          if (region.confederation === "CONMEBOL") conmebolPool.push(rc.id);
          if (region.confederation === "UEFA") uefaPool.push(rc.id);
        }

        const clubPlayers: Player[] = rc.players.map((rp) => ({
          id: rp.id,
          clubId: rc.id,
          name: rp.name,
          age: rp.age,
          nationalityCode: rp.nationalityCode,
          primaryPosition: rp.primaryPosition as Position,
          secondaryPositions: rp.secondaryPositions as Position[],
          preferredFoot: rp.preferredFoot,
          attributes: toPlayerAttributes(rp.attributes),
          overall: rp.overall,
          potential: rp.potential,
          playStyles: rp.playStyles as PlayStyle[],
          marketValue: rp.marketValue,
          wage: rp.wage,
          contractEndDate: `${baseYear + rng.int(1, 4)}-12-31`,
          releaseClauseDomestic: rp.marketValue * 2,
          releaseClauseInternational: rp.marketValue * 3,
          morale: 76,
          stamina: 100,
          injuredUntil: null,
          suspendedMatches: 0,
          isYouth: false,
          isStarter: rp.isStarter,
          seasonsAtClub: rng.int(1, 3),
          seasonStats: createEmptySeasonStats(),
          loanFromClubId: null,
        }));
        const starters = selectBestStarters(clubPlayers, "4-3-3", range.startDate);
        const monthlyWageBill = clubPlayers.reduce((sum, p) => sum + p.wage, 0);

        clubs.push({
          id: rc.id,
          regionId: region.id,
          leagueId: league.id,
          stateCode: rawRegion.countryCode === "BRA" ? "SP" : null,
          slug: rc.slug,
          assetKey: rc.assetKey ?? rc.slug,
          name: rc.name,
          primaryColor: rc.primaryColor,
          secondaryColor: rc.secondaryColor,
          stadiumName: rc.stadiumName,
          stadiumCapacity: rc.stadiumCapacity,
          stadiumNamingRights: null,
          pitchCondition: 95,
          coachName: rc.coachName,
          reputation: rc.reputation,
          youthLevel: Math.max(40, Math.min(95, rc.reputation)),
          cohesion: 68,
          finances: {
            balance: Math.round(2_000_000 + rc.reputation * 350_000),
            totalDebt: 0,
            monthlyWageBill,
            missedPayments: 0,
            transferbanUntil: null,
            ffpPointsDeducted: 0,
          },
          tactics: {
            formation: "4-3-3",
            mentality: "balanced",
            starterIds: starters.map((s) => s.id),
            captainId: starters[0]?.id ?? null,
          },
        });
        players.push(...clubPlayers);
      }

      const seasonId = rng.uuid();
      seasons.push({
        id: seasonId,
        leagueId: league.id,
        seasonNumber: 1,
        label: range.label,
        startDate: range.startDate,
        endDate: range.endDate,
        status: "active",
        championClubId: null,
        standings: createInitialStandings(divClubIds),
      });
      fixtures.push(...generateRoundRobinFixtures(league, seasonId, divClubIds, range.startDate, range.endDate, rng));
    }

    // National Cup
    const cupLeague: League = {
      id: rng.uuid(),
      regionId: region.id,
      name: `Copa ${region.name}`,
      competitionType: "national_cup",
      division: 1,
      clubCount: regionClubIds.length,
      promotedCount: 0,
      relegatedCount: 0,
      doubleRoundRobin: false,
      stateCode: null,
      seasonStartMonth: region.calendarType === "annual" ? 2 : 9,
      seasonEndMonth: region.calendarType === "annual" ? 11 : 5,
    };
    const cupSeasonId = rng.uuid();
    leagues.push(cupLeague);
    seasons.push({
      id: cupSeasonId,
      leagueId: cupLeague.id,
      seasonNumber: 1,
      label: range.label,
      startDate: range.startDate,
      endDate: range.endDate,
      status: "active",
      championClubId: null,
      standings: createInitialStandings(regionClubIds),
    });
    fixtures.push(...generateKnockoutOpeningFixtures(cupLeague, cupSeasonId, regionClubIds, range.startDate, rng));

    // State Championship for Brazil
    if (rawRegion.countryCode === "BRA" && regionClubIds.length >= 8) {
      const statePool = regionClubIds.slice(0, Math.min(16, regionClubIds.length));
      const stateLeague: League = {
        id: rng.uuid(),
        regionId: region.id,
        name: "Campeonato Estadual",
        competitionType: "state_cup",
        division: 1,
        clubCount: statePool.length,
        promotedCount: 0,
        relegatedCount: 0,
        doubleRoundRobin: false,
        stateCode: "SP",
        seasonStartMonth: 1,
        seasonEndMonth: 4,
      };
      const stateSeasonId = rng.uuid();
      leagues.push(stateLeague);
      seasons.push({
        id: stateSeasonId,
        leagueId: stateLeague.id,
        seasonNumber: 1,
        label: `${baseYear}`,
        startDate: `${baseYear}-01-20`,
        endDate: `${baseYear}-04-12`,
        status: "active",
        championClubId: null,
        standings: createInitialStandings(statePool),
      });
      fixtures.push(...generateKnockoutOpeningFixtures(stateLeague, stateSeasonId, statePool, `${baseYear}-01-20`, rng));
    }
  }

  // Continental Cups (Libertadores & Champions League)
  const addContinental = (name: string, pool: readonly string[], anchorRegion: Region | undefined): void => {
    const participants = evenSlice(pool, 16);
    if (participants.length < 4 || !anchorRegion) return;
    const range = getSeasonDateRange(anchorRegion.calendarType, baseYear);
    const league: League = {
      id: rng.uuid(),
      regionId: anchorRegion.id,
      name,
      competitionType: "continental_cup",
      division: 1,
      clubCount: participants.length,
      promotedCount: 0,
      relegatedCount: 0,
      doubleRoundRobin: false,
      stateCode: null,
      seasonStartMonth: anchorRegion.calendarType === "annual" ? 3 : 9,
      seasonEndMonth: anchorRegion.calendarType === "annual" ? 11 : 5,
    };
    const seasonId = rng.uuid();
    leagues.push(league);
    seasons.push({
      id: seasonId,
      leagueId: league.id,
      seasonNumber: 1,
      label: range.label,
      startDate: range.startDate,
      endDate: range.endDate,
      status: "active",
      championClubId: null,
      standings: createInitialStandings(participants),
    });
    fixtures.push(...generateKnockoutOpeningFixtures(league, seasonId, participants, range.startDate, rng));
  };

  addContinental("Copa Libertadores", conmebolPool, regionByCode.get("BRA") ?? regions.find((r) => r.confederation === "CONMEBOL"));
  addContinental("UEFA Champions League", uefaPool, regionByCode.get("ING") ?? regions.find((r) => r.confederation === "UEFA"));

  // Apply manual transfer overrides from the Transfer Manager screen
  const validClubIds = new Set(clubs.map((c) => c.id));
  const safeOverrides = overrides.filter((o) => o.toClubId === null || validClubIds.has(o.toClubId));
  const patchedPlayers = applyTransferOverrides(players, safeOverrides);

  const world: SaveWorldState = {
    regions,
    leagues,
    seasons,
    clubs,
    players: patchedPlayers,
    playerHistory: [],
    contracts: [],
    sponsorships: [],
    loans: [],
    stadiumEvents: [],
    fixtures,
    matchLogs: [],
    awards: [],
    news: [
      {
        id: rng.uuid(),
        publishedDate: `${baseYear}-01-10`,
        category: "season_transition",
        title: `Carreira iniciada no ${userCatalogClub.name}!`,
        body:
          input.gameMode === "realistic"
            ? `Modo Realista ativo com ${regions.length} países e todas as copas rodando em paralelo.`
            : `Modo Clássico ativo com ${regions.length} país(es) selecionado(s). Boa temporada!`,
        relatedClubId: userCatalogClub.id,
      },
    ],
  };

  for (const region of regions) {
    const check = runSeasonSanityCheck(world, region.id);
    if (!check.ok) {
      throw new Error(`Sanity check falhou em ${region.name}: ${check.errors.join("; ")}`);
    }
  }

  const userRegion = regionByCode.get(userCatalogClub.countryCode);
  const startDate = userRegion?.calendarType === "european" ? `${baseYear}-08-01` : `${baseYear}-01-10`;

  return {
    id: rng.uuid(),
    name: input.name.trim() || `Carreira — ${userCatalogClub.name}`,
    gameMode: input.gameMode,
    currentDate: startDate,
    userClubId: userCatalogClub.id,
    boardConfidence: 72,
    activeCountryCodes: regions.map((r) => r.countryCode),
    rngState: rng.state,
    snapshotVersion: 1,
    world,
  };
}

