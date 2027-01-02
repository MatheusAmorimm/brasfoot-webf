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
  generateGroupedRoundRobinFixtures,
  generateKnockoutOpeningFixtures,
  generateRoundRobinFixtures,
  getCompetitionDateRange,
  getSeasonDateRange,
  resolveFixtureDateConflicts,
} from "@/domain/services/calendar-scheduler";
import { selectBestStarters } from "@/domain/services/chemistry-calculator";
import {
  calculateInitialClubBudget,
  calibrateSquadWagesToBudget,
} from "@/domain/services/club-budget-service";
import { createInitialInternationalTournaments } from "@/domain/services/national-team-service";
import { createInitialInboxEmails } from "@/domain/services/inbox-service";
import {
  DEFAULT_FAN_CONFIDENCE,
  createInitialPresentationInterview,
} from "@/domain/services/press-interview-service";
import { runSeasonSanityCheck } from "@/domain/services/season-transition-service";
import { createSeededRng } from "@/domain/services/seeded-rng";
import { initializeStateChampionshipSeason } from "@/domain/services/state-championship-engine";
import {
  getOfficialStateQualifyCount,
  getStateChampionshipRegulation,
} from "@/domain/services/state-championship-regulations";
import { seedInitialYouthSquad } from "@/domain/services/youth-academy-service";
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
  readonly managerName?: string;
  readonly gameMode: GameMode;
  readonly userClubId: string;
  readonly selectedCountryCodes: readonly string[];
  readonly baseYear?: number;
  readonly seed?: number;
}

type RawClub = ImportedCatalog["clubs"][number];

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

function rankClubsLikeBrasfoot(list: readonly RawClub[]): RawClub[] {
  return [...list].sort(
    (a, b) =>
      (b.rawStrength ?? 0) - (a.rawStrength ?? 0) ||
      (b.tierLevel ?? 0) - (a.tierLevel ?? 0) ||
      a.name.localeCompare(b.name, "pt-BR"),
  );
}

function buildClubAndPlayers(
  rc: RawClub,
  region: Region,
  leagueId: string | null,
  stateLeagueId: string | null,
  nationalDivision: number | null,
  stateTier: number | null,
  baseYear: number,
  startDate: string,
  rng: ReturnType<typeof createSeededRng>,
): { club: Club; clubPlayers: Player[] } {
  const ageDelta = Math.max(0, baseYear - 2026);
  const rawClubPlayers: Player[] = rc.players.map((rp) => ({
    id: rp.id,
    clubId: rc.id,
    name: rp.name,
    age: Math.min(41, rp.age + ageDelta),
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
  const initialBudget = calculateInitialClubBudget({
    assetKey: rc.assetKey ?? rc.slug,
    slug: rc.slug,
    countryCode: region.countryCode,
    nationalDivision,
    stateTier,
    reputation: rc.reputation,
    stadiumCapacity: rc.stadiumCapacity,
    monthlyWageBill: 0,
  });
  const calibratedWages = calibrateSquadWagesToBudget(rawClubPlayers, initialBudget);
  const clubPlayers = calibratedWages.players;
  const monthlyWageBill = calibratedWages.monthlyWageBill;
  const startingBalance = Math.max(
    initialBudget.balance,
    Math.round(monthlyWageBill * 8),
  );
  const starters = selectBestStarters(clubPlayers, "4-3-3", startDate);

  return {
    club: {
      id: rc.id,
      regionId: region.id,
      leagueId,
      stateLeagueId,
      stateCode: rc.stateCode ?? null,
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
        balance: startingBalance,
        totalDebt: initialBudget.totalDebt,
        monthlyWageBill,
        missedPayments: 0,
        transferbanUntil: null,
        ffpPointsDeducted: 0,
        officialAnnualRevenue: initialBudget.officialAnnualRevenue,
        budgetSourceNote: initialBudget.budgetSourceNote,
      },
      tactics: {
        formation: "4-3-3",
        mentality: "balanced",
        starterIds: starters.map((s) => s.id),
        captainId: starters[0]?.id ?? null,
      },
    },
    clubPlayers,
  };
}

/**
 * Builds a complete GameSave respecting ALL real rules from _referencias-2:
 * - Exact club ranking by rawStrength (c) -> tierLevel (n) -> name.
 * - Full national divisions from .cfg for user's country & Brazil (Série A 20, B 20, C 20, D 96).
 * - Clubs below the lowest national division (e.g. Juventus-SP) remain leagueId: null
 *   and compete in their EXACT state tier from brasil-2026.properties (Paulistão A2!).
 */
export function createSaveFromCatalog(
  catalog: ImportedCatalog,
  input: CreateSaveInput,
  overrides: readonly TransferOverride[] = [],
): GameSave {
  const baseYear = input.baseYear ?? 2027;
  const cleanManagerName = input.managerName?.trim() || "Treinador";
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
  const clubMap = new Map<string, Club>();
  const players: Player[] = [];
  const fixtures: Fixture[] = [];

  const clubsByCountry = new Map<string, RawClub[]>();
  const clubByAssetKey = new Map<string, RawClub>();
  for (const c of catalog.clubs) {
    clubByAssetKey.set((c.assetKey ?? c.slug).toLowerCase(), c);
    if (!activeCodeSet.has(c.countryCode)) continue;
    const arr = clubsByCountry.get(c.countryCode) ?? [];
    arr.push(c);
    clubsByCountry.set(c.countryCode, arr);
  }

  const conmebolPool: string[] = [];
  const conmebolSudaPool: string[] = [];
  const uefaPool: string[] = [];
  const uefaEuropaPool: string[] = [];
  const regionByCode = new Map<string, Region>();

  // Determine which Brazilian state(s) to instantiate with full tiers from brasil-2026.properties
  const userStateCode = userCatalogClub.countryCode === "BRA" ? (userCatalogClub.stateCode ?? "SP") : "SP";

  for (const rawRegion of catalog.regions) {
    if (!activeCodeSet.has(rawRegion.countryCode)) continue;
    const countryClubs = rankClubsLikeBrasfoot(clubsByCountry.get(rawRegion.countryCode) ?? []);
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

    const isUserCountry = rawRegion.countryCode === userCatalogClub.countryCode;
    const isBrazil = rawRegion.countryCode === "BRA";
    const isMajor = ["BRA", "ING", "ESP", "ITA", "ALE", "FRA", "POR", "ARG"].includes(rawRegion.countryCode);
    const rawCfg = catalog.leagues
      .filter((l) => l.countryCode === rawRegion.countryCode)
      .sort((a, b) => a.division - b.division);
    const range = getSeasonDateRange(region.calendarType, baseYear);

    const useFullCfg = isUserCountry || isBrazil;
    const cfgList = useFullCfg
      ? rawCfg
      : rawCfg.slice(0, input.gameMode === "classic" || isMajor ? 2 : 1);

    const userAssetKeyLower = (userCatalogClub.assetKey ?? userCatalogClub.slug).toLowerCase();
    const stateDefs = isBrazil
      ? catalog.stateCompetitions
          .filter((s) => s.stateCode === userStateCode)
          .sort((a, b) => a.tier - b.tier)
      : [];
    const viableStateDefs = isBrazil
      ? stateDefs
          .map((st) => {
            const assetKeys = st.memberAssetKeys.length > 0 ? st.memberAssetKeys : st.memberSlugs;
            const memberClubs: RawClub[] = [];
            const seenMembers = new Set<string>();
            for (const key of assetKeys) {
              const found = clubByAssetKey.get(key.toLowerCase());
              if (found && !seenMembers.has(found.id)) {
                seenMembers.add(found.id);
                memberClubs.push(found);
              }
            }
            const reg2026 = st.tier === 1 ? getStateChampionshipRegulation(st.stateCode) : null;
            const validMembers =
              reg2026 && memberClubs.length === reg2026.clubCount
                ? [...memberClubs]
                : evenSlice(memberClubs, memberClubs.length);
            return { st, memberClubs, validMembers };
          })
          .filter((entry) => entry.validMembers.length >= 4)
      : [];
    const userInAnyStateDef =
      isBrazil &&
      isUserCountry &&
      viableStateDefs.length > 0 &&
      stateDefs.some((st) => {
        const assetKeys = st.memberAssetKeys.length > 0 ? st.memberAssetKeys : st.memberSlugs;
        return assetKeys.some((k) => k.toLowerCase() === userAssetKeyLower);
      });

    let cursor = 0;
    const regionClubIds: string[] = [];

    for (let cfgIdx = 0; cfgIdx < cfgList.length; cfgIdx++) {
      const cfg = cfgList[cfgIdx]!;
      const remaining = countryClubs.slice(cursor);
      const targetSize = useFullCfg
        ? cfg.clubCount
        : Math.min(cfg.clubCount, input.gameMode === "realistic" && !isMajor ? 8 : 16);
      const chosen = evenSlice(remaining, targetSize);
      if (chosen.length < 4) break;
      if (
        cfgIdx === cfgList.length - 1 &&
        isUserCountry &&
        !clubMap.has(userCatalogClub.id) &&
        !userInAnyStateDef &&
        !chosen.some((c) => c.id === userCatalogClub.id) &&
        remaining.some((c) => c.id === userCatalogClub.id)
      ) {
        chosen[chosen.length - 1] = userCatalogClub;
      }
      cursor += chosen.length;

      const groupCount =
        cfg.groupCount && cfg.groupCount > 1 && chosen.length / cfg.groupCount >= 4
          ? cfg.groupCount
          : chosen.length > 24
            ? Math.max(2, Math.floor(chosen.length / 8))
            : 0;

      const league: League = {
        id: rng.uuid(),
        regionId: region.id,
        name: cfg.name,
        competitionType: "league",
        division: cfg.division,
        clubCount: chosen.length,
        promotedCount: cfg.division > 1 ? Math.max(2, rawCfg[cfg.division - 2]?.relegatedCount ?? 2) : 0,
        relegatedCount:
          isBrazil && cfg.division === 4
            ? Math.max(4, cfg.relegatedCount || 8)
            : cfg.division < cfgList.length
              ? cfg.relegatedCount
              : 0,
        doubleRoundRobin: cfg.doubleRoundRobin,
        stateCode: null,
        seasonStartMonth: region.calendarType === "annual" ? 1 : 8,
        seasonEndMonth: region.calendarType === "annual" ? 12 : 5,
        tier: cfg.division,
        groupCount,
        knockoutCount: cfg.knockoutCount ?? 0,
        ruleLabel:
          groupCount > 1
            ? `${chosen.length} clubes · ${groupCount} grupos`
            : `${chosen.length} clubes · ${cfg.doubleRoundRobin ? "Turno e returno" : "Turno único"}`,
      };
      leagues.push(league);

      const divClubIds: string[] = [];
      for (const rc of chosen) {
        divClubIds.push(rc.id);
        regionClubIds.push(rc.id);
        if (cfg.division === 1 && divClubIds.length <= 4) {
          if (region.confederation === "CONMEBOL") conmebolPool.push(rc.id);
          if (region.confederation === "UEFA") uefaPool.push(rc.id);
        } else if (cfg.division === 1 && divClubIds.length <= 8) {
          if (region.confederation === "CONMEBOL") conmebolSudaPool.push(rc.id);
          if (region.confederation === "UEFA") uefaEuropaPool.push(rc.id);
        }
        const built = buildClubAndPlayers(rc, region, league.id, null, cfg.division, null, baseYear, range.startDate, rng);
        clubMap.set(rc.id, built.club);
        players.push(...built.clubPlayers);
      }

      const leagueRange = getCompetitionDateRange({
        countryCode: region.countryCode,
        competitionType: "league",
        division: cfg.division,
        calendarType: region.calendarType,
        baseYear,
      });

      const seasonId = rng.uuid();
      seasons.push({
        id: seasonId,
        leagueId: league.id,
        seasonNumber: 1,
        label: leagueRange.label,
        startDate: leagueRange.startDate,
        endDate: leagueRange.endDate,
        status: "active",
        championClubId: null,
        standings: createInitialStandings(divClubIds),
      });

      const leagueFixtures =
        groupCount > 1
          ? generateGroupedRoundRobinFixtures(
              league,
              seasonId,
              divClubIds,
              groupCount,
              leagueRange.startDate,
              leagueRange.endDate,
              rng,
              leagueRange.blockedRanges,
            )
          : generateRoundRobinFixtures(
              league,
              seasonId,
              divClubIds,
              leagueRange.startDate,
              leagueRange.endDate,
              rng,
              leagueRange.blockedRanges,
            );
      fixtures.push(...leagueFixtures);
    }

    // Brazil State Championship tiers from brasil-2026.properties (EXACT members & rules!)
    if (isBrazil) {
      for (let stIdx = 0; stIdx < viableStateDefs.length; stIdx++) {
        const { st, memberClubs, validMembers } = viableStateDefs[stIdx]!;
        if (isUserCountry) {
          if (
            memberClubs.some((c) => c.id === userCatalogClub.id) &&
            !validMembers.some((c) => c.id === userCatalogClub.id)
          ) {
            validMembers[validMembers.length - 1] = userCatalogClub;
          } else if (
            stIdx === viableStateDefs.length - 1 &&
            !clubMap.has(userCatalogClub.id) &&
            !validMembers.some((c) => c.id === userCatalogClub.id)
          ) {
            validMembers[validMembers.length - 1] = userCatalogClub;
          }
        }

        const reg2026 = st.tier === 1 ? getStateChampionshipRegulation(st.stateCode) : null;
        const officialRelegatedCount = reg2026
          ? reg2026.relegation.kind === "direct_bottom_overall"
            ? reg2026.relegation.count
            : reg2026.relegation.kind === "relegation_quadrangular"
              ? reg2026.relegation.relegatedCount
              : reg2026.relegation.directBottomCount + reg2026.relegation.pairs.length
          : st.relegatedCount;

        const stateLeague: League = {
          id: rng.uuid(),
          regionId: region.id,
          name: st.name,
          competitionType: "state_cup",
          division: st.tier,
          tier: st.tier,
          clubCount: validMembers.length,
          promotedCount: st.tier > 1 ? Math.max(2, stateDefs[st.tier - 2]?.relegatedCount ?? 2) : 0,
          relegatedCount: officialRelegatedCount,
          doubleRoundRobin: reg2026
            ? reg2026.firstPhase.kind === "single_table_rr" && reg2026.firstPhase.turns === 2
            : st.turns === 2,
          stateCode: st.stateCode,
          seasonStartMonth: 1,
          seasonEndMonth: 4,
          groupCount:
            reg2026?.firstPhase.kind === "groups_cross_play" ||
            reg2026?.firstPhase.kind === "groups_intra_play" ||
            reg2026?.firstPhase.kind === "two_turns_with_groups"
              ? reg2026.firstPhase.groupCount
              : reg2026?.firstPhase.kind === "pots_swiss_single_table"
                ? reg2026.firstPhase.potCount
                : st.groups,
          qualifyCount: reg2026 ? getOfficialStateQualifyCount(reg2026) : st.qualifyCount,
          ruleLabel: reg2026?.summaryLabel ?? st.label,
        };
        leagues.push(stateLeague);

        const stateMemberIds: string[] = [];
        for (const rc of validMembers) {
          stateMemberIds.push(rc.id);
          const existing = clubMap.get(rc.id);
          if (existing) {
            clubMap.set(rc.id, { ...existing, stateLeagueId: stateLeague.id, stateCode: st.stateCode });
          } else {
            // Club WITHOUT national division (e.g. Juventus-SP in Paulistão A1/A2!)
            const built = buildClubAndPlayers(rc, region, null, stateLeague.id, null, st.tier, baseYear, `${baseYear}-01-14`, rng);
            clubMap.set(rc.id, built.club);
            players.push(...built.clubPlayers);
            regionClubIds.push(rc.id);
          }
        }

        const stateRange = getCompetitionDateRange({
          countryCode: region.countryCode,
          competitionType: "state_cup",
          division: st.tier,
          calendarType: "annual",
          baseYear,
        });

        const stSeasonId = rng.uuid();
        const baseStateSeason: Season = {
          id: stSeasonId,
          leagueId: stateLeague.id,
          seasonNumber: 1,
          label: stateRange.label,
          startDate: stateRange.startDate,
          endDate: stateRange.endDate,
          status: "active",
          championClubId: null,
          standings: createInitialStandings(stateMemberIds),
        };

        if (reg2026 && stateMemberIds.length === reg2026.clubCount) {
          const repMap = new Map<string, number>();
          for (const id of stateMemberIds) {
            repMap.set(id, clubMap.get(id)?.reputation ?? 50);
          }
          const initRes = initializeStateChampionshipSeason(
            stateLeague,
            baseStateSeason,
            stateMemberIds,
            repMap,
            rng,
          );
          seasons.push(initRes.season);
          fixtures.push(...initRes.fixtures);
        } else {
          seasons.push(baseStateSeason);
          const stFixtures =
            st.groups > 1 && validMembers.length / st.groups >= 4
              ? generateGroupedRoundRobinFixtures(
                  stateLeague,
                  stSeasonId,
                  stateMemberIds,
                  st.groups,
                  stateRange.startDate,
                  stateRange.endDate,
                  rng,
                  stateRange.blockedRanges,
                )
              : generateRoundRobinFixtures(
                  stateLeague,
                  stSeasonId,
                  stateMemberIds,
                  stateRange.startDate,
                  stateRange.endDate,
                  rng,
                  stateRange.blockedRanges,
                );
          fixtures.push(...stFixtures);
        }
      }
    }

    // Fail explicitly rather than inserting an orphan club with no league or state division
    if (isUserCountry && !clubMap.has(userCatalogClub.id)) {
      throw new Error(
        `Clube "${userCatalogClub.name}" não pôde ser alocado em uma divisão válida.`,
      );
    }

    // National Cup
    const cupPool = evenSlice(regionClubIds, 32);
    if (cupPool.length >= 4) {
      const cupLeague: League = {
        id: rng.uuid(),
        regionId: region.id,
        name: `Copa ${region.name}`,
        competitionType: "national_cup",
        division: 1,
        clubCount: cupPool.length,
        promotedCount: 0,
        relegatedCount: 0,
        doubleRoundRobin: false,
        stateCode: null,
        seasonStartMonth: region.calendarType === "annual" ? 2 : 9,
        seasonEndMonth: region.calendarType === "annual" ? 11 : 5,
      };
      const cupRange = getCompetitionDateRange({
        countryCode: region.countryCode,
        competitionType: "national_cup",
        division: 1,
        calendarType: region.calendarType,
        baseYear,
      });
      const cupSeasonId = rng.uuid();
      leagues.push(cupLeague);
      seasons.push({
        id: cupSeasonId,
        leagueId: cupLeague.id,
        seasonNumber: 1,
        label: cupRange.label,
        startDate: cupRange.startDate,
        endDate: cupRange.endDate,
        status: "active",
        championClubId: null,
        standings: createInitialStandings(cupPool),
      });
      fixtures.push(...generateKnockoutOpeningFixtures(cupLeague, cupSeasonId, cupPool, cupRange.startDate, rng));
    }
  }

  // Continental Cups
  const addContinental = (name: string, pool: readonly string[], anchorRegion: Region | undefined): void => {
    const participants = evenSlice(pool, 16);
    if (participants.length < 4 || !anchorRegion) return;
    const contRange = getCompetitionDateRange({
      countryCode: anchorRegion.countryCode,
      competitionType: "continental_cup",
      division: 1,
      calendarType: anchorRegion.calendarType,
      baseYear,
      competitionName: name,
    });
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
      seasonStartMonth: anchorRegion.calendarType === "annual" ? 4 : 9,
      seasonEndMonth: anchorRegion.calendarType === "annual" ? 11 : 5,
    };
    const seasonId = rng.uuid();
    leagues.push(league);
    seasons.push({
      id: seasonId,
      leagueId: league.id,
      seasonNumber: 1,
      label: contRange.label,
      startDate: contRange.startDate,
      endDate: contRange.endDate,
      status: "active",
      championClubId: null,
      standings: createInitialStandings(participants),
    });
    fixtures.push(...generateKnockoutOpeningFixtures(league, seasonId, participants, contRange.startDate, rng));
  };

  const conmebolAnchor = regionByCode.get("BRA") ?? regions.find((r) => r.confederation === "CONMEBOL");
  const uefaAnchor = regionByCode.get("ING") ?? regions.find((r) => r.confederation === "UEFA");
  addContinental("Copa Libertadores", conmebolPool, conmebolAnchor);
  addContinental(
    "Copa Sul-Americana",
    conmebolSudaPool.filter((id) => !conmebolPool.slice(0, 16).includes(id)),
    conmebolAnchor,
  );
  addContinental("UEFA Champions League", uefaPool, uefaAnchor);
  addContinental(
    "UEFA Europa League",
    uefaEuropaPool.filter((id) => !uefaPool.slice(0, 16).includes(id)),
    uefaAnchor,
  );

  // Apply user's manager name directly to the coached club
  const existingUserClub = clubMap.get(userCatalogClub.id);
  if (existingUserClub) {
    clubMap.set(userCatalogClub.id, { ...existingUserClub, coachName: cleanManagerName });
  }

  const clubs = [...clubMap.values()];
  const validClubIds = new Set(clubs.map((c) => c.id));
  const safeOverrides = overrides.filter((o) => o.toClubId === null || validClubIds.has(o.toClubId));
  const patchedPlayers = applyTransferOverrides(players, safeOverrides);
  const internationalTournaments = createInitialInternationalTournaments(
    regions,
    patchedPlayers,
    baseYear,
    rng,
  );

  // Guarantee ZERO same-day or back-to-back clashes across estadual / national / cups!
  const leagueById = new Map(leagues.map((l) => [l.id, l]));
  const deconflictedFixtures = resolveFixtureDateConflicts(fixtures, leagueById);

  const userClubFinal = clubMap.get(userCatalogClub.id);
  const userRegion = regionByCode.get(userCatalogClub.countryCode);
  const startDate = userRegion?.calendarType === "european" ? `${baseYear}-08-01` : `${baseYear}-01-01`;

  // Seed 6 initial youth academy prospects (3 Sub-17 + 3 Sub-20) for the user's club only
  const initialYouthPlayers = userClubFinal
    ? seedInitialYouthSquad(userClubFinal, userRegion?.countryCode ?? "BRA", baseYear, rng)
    : [];
  const allPlayers = [...patchedPlayers, ...initialYouthPlayers];

  const userStateName = userClubFinal?.stateLeagueId
    ? leagues.find((l) => l.id === userClubFinal.stateLeagueId)?.name
    : undefined;
  const userNatName = userClubFinal?.leagueId
    ? leagues.find((l) => l.id === userClubFinal.leagueId)?.name
    : undefined;

  const world: SaveWorldState = {
    regions,
    leagues,
    seasons,
    clubs,
    players: allPlayers,
    playerHistory: [],
    contracts: [],
    sponsorships: [],
    loans: [],
    stadiumEvents: [],
    fixtures: deconflictedFixtures,
    matchLogs: [],
    awards: [],
    news: [
      {
        id: rng.uuid(),
        publishedDate: startDate,
        category: "season_transition",
        title: `${cleanManagerName} assume o comando do ${userCatalogClub.name}!`,
        body: userNatName
          ? `Disputando ${userNatName}${userStateName ? ` e ${userStateName}` : ""} na temporada ${baseYear}.`
          : `Disputando ${userStateName ?? "competição estadual"} (Sem Divisão Nacional — chegue às eliminatórias estaduais para garantir vaga na Série D!).`,
        relatedClubId: userCatalogClub.id,
      },
    ],
    scoutMissions: [],
    scoutedPlayerIds: [],
    internationalTournaments,
  };

  for (const region of regions) {
    const check = runSeasonSanityCheck(world, region.id);
    if (!check.ok) {
      throw new Error(`Sanity check falhou em ${region.name}: ${check.errors.join("; ")}`);
    }
  }

  const initialSave: GameSave = {
    id: rng.uuid(),
    name: input.name.trim() || `Carreira — ${userCatalogClub.name}`,
    managerName: cleanManagerName,
    gameMode: input.gameMode,
    currentDate: startDate,
    userClubId: userCatalogClub.id,
    boardConfidence: 72,
    fanConfidence: DEFAULT_FAN_CONFIDENCE,
    activeCountryCodes: regions.map((r) => r.countryCode),
    rngState: rng.state,
    snapshotVersion: 1,
    world,
  };

  const initialInterview = createInitialPresentationInterview(initialSave, rng);

  return {
    ...initialSave,
    rngState: rng.state,
    world: {
      ...initialSave.world,
      inbox: createInitialInboxEmails(initialSave),
      pressInterviews: initialInterview ? [initialInterview] : [],
    },
  };
}
