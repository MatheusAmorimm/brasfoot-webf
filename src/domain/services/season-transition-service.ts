import type { NewsHeadline } from "@/domain/entities/award";
import type { Club } from "@/domain/entities/club";
import type { Region, Season } from "@/domain/entities/competition";
import type { Fixture } from "@/domain/entities/fixture";
import {
  createEmptySeasonStats,
  type Player,
  type PlayerHistorySnapshot,
} from "@/domain/entities/player";
import type { SaveWorldState } from "@/domain/entities/save";
import {
  createInitialStandings,
  generateGroupedRoundRobinFixtures,
  generateKnockoutOpeningFixtures,
  generateRoundRobinFixtures,
  getCompetitionDateRange,
  getSeasonDateRange,
  resolveFixtureDateConflicts,
  sortStandings,
} from "@/domain/services/calendar-scheduler";
import {
  calculateMarketValue,
  calculateMonthlyWage,
  calculateOverall,
} from "@/domain/services/overall-calculator";
import { paySponsorshipPerformanceBonuses } from "@/domain/services/economy-service";
import { clamp, isValidUuid, type SeededRng } from "@/domain/services/seeded-rng";
import { initializeStateChampionshipSeason } from "@/domain/services/state-championship-engine";
import { getStateChampionshipRegulation } from "@/domain/services/state-championship-regulations";
import { evolveYouthSquadSeasonEnd } from "@/domain/services/youth-academy-service";
import type { Position } from "@/domain/types/enums";

export interface SanityCheckResult {
  readonly ok: boolean;
  readonly errors: readonly string[];
}

export function runSeasonSanityCheck(
  world: SaveWorldState,
  regionId: string,
): SanityCheckResult {
  const errors: string[] = [];
  const regionLeagues = world.leagues.filter(
    (l) => l.regionId === regionId && l.competitionType === "league",
  );
  const seenClubsInRegion = new Set<string>();

  for (const league of regionLeagues) {
    const clubsInLeague = world.clubs.filter((c) => c.leagueId === league.id);
    if (clubsInLeague.length !== league.clubCount) {
      errors.push(
        `Liga "${league.name}" deveria ter ${league.clubCount} clubes, mas possui ${clubsInLeague.length}.`,
      );
    }
    if (clubsInLeague.length % 2 !== 0) {
      errors.push(`Liga "${league.name}" possui número ímpar de clubes (${clubsInLeague.length}).`);
    }
    for (const club of clubsInLeague) {
      if (!isValidUuid(club.id)) {
        errors.push(`Clube "${club.name}" possui ID inválido: ${club.id}.`);
      }
      if (seenClubsInRegion.has(club.id)) {
        errors.push(`Clube duplicado em duas divisões nacionais: "${club.name}" (${club.id}).`);
      }
      seenClubsInRegion.add(club.id);
    }
  }

  // Validate state league tiers (exact even count, no duplicate club across tiers of the same state)
  const stateLeagues = world.leagues.filter(
    (l) => l.regionId === regionId && l.competitionType === "state_cup" && l.tier !== undefined,
  );
  const seenByState = new Map<string, Set<string>>();
  for (const st of stateLeagues) {
    const clubsInStateTier = world.clubs.filter((c) => c.stateLeagueId === st.id);
    if (clubsInStateTier.length === 0) continue;
    if (clubsInStateTier.length !== st.clubCount) {
      errors.push(
        `Estadual "${st.name}" deveria ter ${st.clubCount} clubes, mas possui ${clubsInStateTier.length}.`,
      );
    }
    const reg2026 = (st.tier ?? 1) === 1 ? getStateChampionshipRegulation(st.stateCode) : null;
    const allowsOdd = reg2026 !== null && reg2026.clubCount === st.clubCount;
    if (clubsInStateTier.length % 2 !== 0 && !allowsOdd) {
      errors.push(`Estadual "${st.name}" possui número ímpar de clubes (${clubsInStateTier.length}).`);
    }
    const key = st.stateCode ?? st.id;
    const seen = seenByState.get(key) ?? new Set<string>();
    for (const club of clubsInStateTier) {
      if (seen.has(club.id)) {
        errors.push(`Clube duplicado em duas divisões do estadual ${key}: "${club.name}".`);
      }
      seen.add(club.id);
    }
    seenByState.set(key, seen);
  }

  const validClubIds = new Set(world.clubs.map((c) => c.id));
  const validLeagueIds = new Set(world.leagues.map((l) => l.id));
  for (const club of world.clubs) {
    if (club.regionId !== regionId) continue;
    if (club.leagueId === null && !club.stateLeagueId) {
      errors.push(`Clube "${club.name}" está sem divisão nacional e sem divisão estadual.`);
    }
    if (club.leagueId !== null && !validLeagueIds.has(club.leagueId)) {
      errors.push(`Clube "${club.name}" referencia leagueId inexistente ${club.leagueId}.`);
    }
  }
  for (const player of world.players) {
    if (!isValidUuid(player.id)) {
      errors.push(`Jogador "${player.name}" possui UUID inválido: ${player.id}.`);
    }
    if (player.clubId !== null && !validClubIds.has(player.clubId)) {
      errors.push(`Jogador órfão "${player.name}" referencia clubId inexistente ${player.clubId}.`);
    }
  }

  for (const fixture of world.fixtures) {
    if (!validClubIds.has(fixture.homeClubId) || !validClubIds.has(fixture.awayClubId)) {
      errors.push(`Partida órfã ${fixture.id} referencia clube inexistente.`);
    }
  }

  return { ok: errors.length === 0, errors };
}

function generateRegen(
  club: Club,
  nationalityCode: string,
  position: Position,
  currentYear: number,
  rng: SeededRng,
): Player {
  const base = clamp(Math.round(48 + club.youthLevel * 0.22 + rng.int(-5, 6)), 42, 74);
  const potential = clamp(base + rng.int(10, 26), base + 4, 95);
  const attrs =
    position === "GOL"
      ? ({
          kind: "goalkeeper",
          diving: clamp(base + rng.int(-3, 4), 35, 90),
          handling: clamp(base + rng.int(-3, 4), 35, 90),
          kicking: clamp(base + rng.int(-5, 4), 35, 90),
          reflexes: clamp(base + rng.int(-2, 5), 35, 90),
          speed: clamp(base + rng.int(-8, 3), 30, 85),
          positioning: clamp(base + rng.int(-4, 4), 35, 90),
        } as const)
      : ({
          kind: "outfield",
          pace: clamp(base + rng.int(-4, 8), 35, 92),
          shooting: clamp(base + rng.int(-8, 6), 30, 90),
          passing: clamp(base + rng.int(-6, 6), 30, 90),
          dribbling: clamp(base + rng.int(-6, 7), 30, 90),
          defending: clamp(base + rng.int(-8, 6), 30, 90),
          physical: clamp(base + rng.int(-6, 5), 30, 90),
        } as const);

  const overall = calculateOverall(position, attrs);
  const age = rng.int(17, 19);
  const firstNames = ["Lucas", "Mateus", "Gabriel", "Rafael", "Pedro", "Enzo", "Arthur", "Thiago", "Bruno", "Caio"];
  const lastNames = ["Silva", "Santos", "Oliveira", "Costa", "Pereira", "Almeida", "Gomes", "Ribeiro", "Mendes", "Souza"];

  return {
    id: rng.uuid(),
    clubId: club.id,
    name: `${rng.pick(firstNames)} ${rng.pick(lastNames)}`,
    age,
    nationalityCode,
    primaryPosition: position,
    secondaryPositions: [],
    preferredFoot: rng.chance(0.25) ? "left" : "right",
    attributes: attrs,
    overall,
    potential,
    playStyles: [],
    marketValue: calculateMarketValue(overall, age, potential, club.reputation),
    wage: calculateMonthlyWage(overall, club.reputation),
    contractEndDate: `${currentYear + 4}-12-31`,
    releaseClauseDomestic: null,
    releaseClauseInternational: null,
    morale: 78,
    stamina: 100,
    injuredUntil: null,
    suspendedMatches: 0,
    isYouth: false,
    isStarter: false,
    seasonsAtClub: 0,
    seasonStats: createEmptySeasonStats(),
    loanFromClubId: null,
  };
}

export interface RegionalTransitionResult {
  readonly world: SaveWorldState;
  readonly sanity: SanityCheckResult;
  readonly news: readonly NewsHeadline[];
}

export function transitionRegionSeason(
  world: SaveWorldState,
  region: Region,
  nextYear: number,
  currentDate: string,
  rng: SeededRng,
): RegionalTransitionResult {
  const snapshot = world;
  const nationalLeagues = world.leagues
    .filter((l) => l.regionId === region.id && l.competitionType === "league")
    .sort((a, b) => a.division - b.division);

  const clubMap = new Map(world.clubs.map((c) => [c.id, c]));
  const updatedSeasons: Season[] = [];
  const nextFixtures: Fixture[] = [...world.fixtures];
  const news: NewsHeadline[] = [];
  const clubLeagueChanges = new Map<string, string>();
  const regionClubIds = new Set(world.clubs.filter((c) => c.regionId === region.id).map((c) => c.id));

  // Map active seasons for quick lookup
  const activeSeasonByLeague = new Map<string, Season>();
  for (const s of world.seasons) {
    if (s.status === "active") activeSeasonByLeague.set(s.leagueId, s);
  }

  // Promote and relegate between consecutive divisions
  for (let i = 0; i < nationalLeagues.length - 1; i++) {
    const upper = nationalLeagues[i];
    const lower = nationalLeagues[i + 1];
    if (!upper || !lower) continue;
    const upperSeason = activeSeasonByLeague.get(upper.id);
    const lowerSeason = activeSeasonByLeague.get(lower.id);
    if (!upperSeason || !lowerSeason) continue;

    const swapCount = Math.min(upper.relegatedCount, lower.promotedCount);
    if (swapCount <= 0) continue;

    const upperSorted = sortStandings(upperSeason.standings);
    const lowerSorted = sortStandings(lowerSeason.standings);
    const relegated = upperSorted.slice(-swapCount);
    const promoted = lowerSorted.slice(0, swapCount);

    for (const row of relegated) clubLeagueChanges.set(row.clubId, lower.id);
    for (const row of promoted) clubLeagueChanges.set(row.clubId, upper.id);
  }

  // Promote and relegate between consecutive state championship tiers (e.g. Paulistão A1 <-> A2 <-> A3 <-> A4)
  const stateCodes = new Set(
    world.leagues
      .filter((l) => l.regionId === region.id && l.competitionType === "state_cup" && l.tier !== undefined && l.stateCode)
      .map((l) => l.stateCode as string),
  );
  const stateLeagueChanges = new Map<string, string>();
  for (const sc of stateCodes) {
    const tiers = world.leagues
      .filter((l) => l.regionId === region.id && l.competitionType === "state_cup" && l.stateCode === sc && l.tier !== undefined)
      .sort((a, b) => (a.tier ?? 1) - (b.tier ?? 1));
    for (let i = 0; i < tiers.length - 1; i++) {
      const upper = tiers[i];
      const lower = tiers[i + 1];
      if (!upper || !lower) continue;
      const upperSeason = activeSeasonByLeague.get(upper.id);
      const lowerSeason = activeSeasonByLeague.get(lower.id);
      if (!upperSeason || !lowerSeason) continue;
      const swapCount = Math.min(upper.relegatedCount, lower.promotedCount || upper.relegatedCount);
      if (swapCount <= 0) continue;
      const upperSorted = sortStandings(upperSeason.standings);
      const lowerSorted = sortStandings(lowerSeason.standings);
      const regRelegated = upperSeason.stateTournament?.relegatedClubIds ?? [];
      const relegatedSlice =
        regRelegated.length >= swapCount
          ? regRelegated.slice(0, swapCount)
          : upperSorted.slice(-swapCount).map((r) => r.clubId);
      for (const clubId of relegatedSlice) stateLeagueChanges.set(clubId, lower.id);
      for (const row of lowerSorted.slice(0, swapCount)) stateLeagueChanges.set(row.clubId, upper.id);
    }
  }
  for (const [clubId, newStateLeagueId] of stateLeagueChanges.entries()) {
    const club = clubMap.get(clubId);
    if (club) clubMap.set(clubId, { ...club, stateLeagueId: newStateLeagueId });
  }

  // Promote & relegate bottom of lowest national division <-> best Sem Divisão clubs playing State leagues!
  // Priority: Sem Divisão clubs that reached Tier-1 State Championship eliminatórias (quarter/semi/final or top qualifyCount)
  const lowestDiv = nationalLeagues[nationalLeagues.length - 1];
  if (lowestDiv) {
    const lowestSeason = activeSeasonByLeague.get(lowestDiv.id);
    if (lowestSeason) {
      const lowestSorted = sortStandings(lowestSeason.standings);

      const stageDepth = (stage: string): number =>
        stage === "final" ? 3 : stage === "semi" ? 2 : stage === "quarter" ? 1 : 0;

      const statePointsByClub = new Map<string, number>();
      const playoffDepthByClub = new Map<string, number>();
      const qualifiedByState = new Map<string, Set<string>>();

      for (const s of world.seasons) {
        const lg = world.leagues.find((l) => l.id === s.leagueId);
        if (lg?.regionId !== region.id || lg.competitionType !== "state_cup" || s.status !== "active") continue;
        for (const r of s.standings) {
          statePointsByClub.set(r.clubId, Math.max(statePointsByClub.get(r.clubId) ?? 0, r.points));
        }
        if ((lg.tier ?? 1) === 1) {
          const stateKey = lg.stateCode ?? lg.id;
          const set = qualifiedByState.get(stateKey) ?? new Set<string>();
          const sFixtures = world.fixtures.filter((f) => f.seasonId === s.id);
          for (const fx of sFixtures) {
            const depth = stageDepth(fx.stage);
            if (depth > 0) {
              set.add(fx.homeClubId);
              set.add(fx.awayClubId);
              playoffDepthByClub.set(
                fx.homeClubId,
                Math.max(playoffDepthByClub.get(fx.homeClubId) ?? 0, depth),
              );
              playoffDepthByClub.set(
                fx.awayClubId,
                Math.max(playoffDepthByClub.get(fx.awayClubId) ?? 0, depth),
              );
            }
          }
          const topN = Math.max(4, lg.qualifyCount ?? 8);
          for (const row of sortStandings(s.standings).slice(0, topN)) {
            set.add(row.clubId);
          }
          for (const berthClubId of s.stateTournament?.berths?.serieD ?? []) {
            set.add(berthClubId);
          }
          qualifiedByState.set(stateKey, set);
        }
      }

      const playoffQualifiedUp: Club[] = [];
      for (const [, qualSet] of qualifiedByState.entries()) {
        const stateCandidates = [...qualSet]
          .map((id) => clubMap.get(id))
          .filter(
            (c): c is Club =>
              Boolean(c) &&
              c!.regionId === region.id &&
              c!.leagueId === null &&
              Boolean(c!.stateLeagueId),
          )
          .sort(
            (a, b) =>
              (playoffDepthByClub.get(b.id) ?? 0) - (playoffDepthByClub.get(a.id) ?? 0) ||
              (statePointsByClub.get(b.id) ?? 0) - (statePointsByClub.get(a.id) ?? 0) ||
              b.reputation - a.reputation,
          )
          .slice(0, 3);
        playoffQualifiedUp.push(...stateCandidates);
      }

      const reversedLowest = [...lowestSorted].reverse();
      const nonPlayoffDown = reversedLowest.filter((row) => {
        const c = clubMap.get(row.clubId);
        return (
          Boolean(c?.stateLeagueId) &&
          !clubLeagueChanges.has(row.clubId) &&
          !playoffDepthByClub.has(row.clubId)
        );
      });
      const fallbackDown = reversedLowest.filter((row) => {
        const c = clubMap.get(row.clubId);
        return (
          Boolean(c?.stateLeagueId) &&
          !clubLeagueChanges.has(row.clubId) &&
          playoffDepthByClub.has(row.clubId)
        );
      });
      const candidatesDownPool = [...nonPlayoffDown, ...fallbackDown];

      const swapClubPair = (downClubId: string, upClub: Club, titleText: string, bodyText: string): void => {
        const downClub = clubMap.get(downClubId);
        if (downClub) {
          clubMap.set(downClub.id, {
            ...downClub,
            leagueId: null,
            reputation: clamp(downClub.reputation - 2, 15, 99),
          });
        }
        clubMap.set(upClub.id, {
          ...upClub,
          leagueId: lowestDiv.id,
          reputation: clamp(upClub.reputation + 4, 15, 99),
        });
        news.push({
          id: rng.uuid(),
          publishedDate: currentDate,
          category: "season_transition",
          title: titleText,
          body: bodyText,
          relatedClubId: upClub.id,
        });
      };

      const usedDown = new Set<string>();
      const usedUp = new Set<string>();
      const playoffSwapCount = Math.min(playoffQualifiedUp.length, candidatesDownPool.length);
      for (let i = 0; i < playoffSwapCount; i++) {
        const downRow = candidatesDownPool[i];
        const upClub = playoffQualifiedUp[i];
        if (!downRow || !upClub) continue;
        usedDown.add(downRow.clubId);
        usedUp.add(upClub.id);
        swapClubPair(
          downRow.clubId,
          upClub,
          `Classificação para a Série D! ${upClub.name} garante vaga na ${lowestDiv.name} após chegar às eliminatórias estaduais!`,
          `Com excelente campanha no estadual da elite, o ${upClub.name} garantiu vaga nacional na ${lowestDiv.name}.`,
        );
      }

      if (lowestDiv.relegatedCount > usedDown.size) {
        const remainingDown = candidatesDownPool
          .filter((r) => !usedDown.has(r.clubId))
          .slice(0, lowestDiv.relegatedCount - usedDown.size);
        const eligibleUp = [...clubMap.values()]
          .filter(
            (c) =>
              c.regionId === region.id &&
              c.leagueId === null &&
              Boolean(c.stateLeagueId) &&
              !usedUp.has(c.id),
          )
          .sort(
            (a, b) =>
              (statePointsByClub.get(b.id) ?? 0) - (statePointsByClub.get(a.id) ?? 0) ||
              b.reputation - a.reputation,
          );
        const extraSwapCount = Math.min(remainingDown.length, eligibleUp.length);
        for (let i = 0; i < extraSwapCount; i++) {
          const downRow = remainingDown[i];
          const upClub = eligibleUp[i];
          if (!downRow || !upClub) continue;
          swapClubPair(
            downRow.clubId,
            upClub,
            `Acesso histórico: ${upClub.name} sobe para a ${lowestDiv.name}!`,
            `Após grande campanha estadual, o ${upClub.name} garantiu vaga nacional para a próxima temporada.`,
          );
        }
      }
    }
  }

  for (const [clubId, newLeagueId] of clubLeagueChanges.entries()) {
    const club = clubMap.get(clubId);
    if (!club) continue;
    const oldLeague = world.leagues.find((l) => l.id === club.leagueId);
    const newLeague = world.leagues.find((l) => l.id === newLeagueId);
    const promoted = oldLeague && newLeague && newLeague.division < oldLeague.division;
    const repDelta = promoted ? 3 : -2;
    clubMap.set(clubId, {
      ...club,
      leagueId: newLeagueId,
      reputation: clamp(club.reputation + repDelta, 15, 99),
    });
  }

  // Close old seasons & spawn next season for all competitions in this region
  const regionLeaguesAll = world.leagues.filter((l) => l.regionId === region.id);
  const regionLeagueIds = new Set(regionLeaguesAll.map((l) => l.id));

  for (const season of world.seasons) {
    if (!regionLeagueIds.has(season.leagueId)) {
      updatedSeasons.push(season);
      continue;
    }
    if (season.status === "active") {
      const sorted = sortStandings(season.standings);
      const champId = sorted[0]?.clubId ?? season.championClubId;
      const league = regionLeaguesAll.find((l) => l.id === season.leagueId);
      if (champId && league?.competitionType === "league") {
        const champ = clubMap.get(champId);
        if (champ) {
          const prize = league.division === 1 ? 15_000_000 : league.division === 2 ? 6_000_000 : 2_500_000;
          clubMap.set(champ.id, {
            ...champ,
            reputation: clamp(champ.reputation + 3, 15, 99),
            finances: { ...champ.finances, balance: champ.finances.balance + prize },
          });
        }
        // Pay sponsorship performance bonuses: 100% to champion, 50% to top-4 in division 1
        if (world.sponsorships.length > 0) {
          const champBonus = paySponsorshipPerformanceBonuses(
            currentDate,
            world.sponsorships,
            [...clubMap.values()],
            champId,
            `título da ${league.name}`,
            1,
            rng,
          );
          for (const c of champBonus.clubs) clubMap.set(c.id, c);
          news.push(...champBonus.news);

          if (league.division === 1) {
            for (const row of sorted.slice(1, 4)) {
              const g4Bonus = paySponsorshipPerformanceBonuses(
                currentDate,
                world.sponsorships,
                [...clubMap.values()],
                row.clubId,
                `classificação no G4 da ${league.name}`,
                0.5,
                rng,
              );
              for (const c of g4Bonus.clubs) clubMap.set(c.id, c);
              news.push(...g4Bonus.news);
            }
          }
        }
      }
      updatedSeasons.push({
        ...season,
        status: "completed",
        championClubId: champId,
      });
    } else {
      updatedSeasons.push(season);
    }
  }

  const range = getSeasonDateRange(region.calendarType, nextYear);
  for (const league of regionLeaguesAll) {
    const prev = activeSeasonByLeague.get(league.id);
    const nextNumber = (prev?.seasonNumber ?? 0) + 1;
    const seasonId = rng.uuid();
    const clubsInLeague = [...clubMap.values()].filter((c) => c.leagueId === league.id);
    const clubsInStateTier = [...clubMap.values()].filter((c) => c.stateLeagueId === league.id);
    const isStructuredState = league.competitionType === "state_cup" && league.tier !== undefined;
    const participantIds =
      league.competitionType === "league"
        ? clubsInLeague.map((c) => c.id)
        : isStructuredState
          ? clubsInStateTier.map((c) => c.id)
          : [...clubMap.values()].filter((c) => c.regionId === region.id).slice(0, 32).map((c) => c.id);

    const compRange = getCompetitionDateRange({
      countryCode: region.countryCode,
      competitionType: league.competitionType,
      division: league.division,
      calendarType: region.calendarType,
      baseYear: nextYear,
    });

    const reg2026 =
      isStructuredState && league.tier === 1
        ? getStateChampionshipRegulation(league.stateCode)
        : null;
    const baseNextSeason: Season = {
      id: seasonId,
      leagueId: league.id,
      seasonNumber: nextNumber,
      label: compRange.label,
      startDate: compRange.startDate,
      endDate: compRange.endDate,
      status: "active",
      championClubId: null,
      standings: createInitialStandings(participantIds),
    };

    if (reg2026 && participantIds.length === reg2026.clubCount) {
      const repMap = new Map<string, number>();
      for (const id of participantIds) {
        repMap.set(id, clubMap.get(id)?.reputation ?? 50);
      }
      const initState = initializeStateChampionshipSeason(
        league,
        baseNextSeason,
        participantIds,
        repMap,
        rng,
      );
      updatedSeasons.push(initState.season);
      nextFixtures.push(...initState.fixtures);
      continue;
    }

    updatedSeasons.push(baseNextSeason);

    const newFixtures =
      league.competitionType === "league" || isStructuredState
        ? (league.groupCount ?? 0) > 1
          ? generateGroupedRoundRobinFixtures(
              league,
              seasonId,
              participantIds,
              league.groupCount ?? 1,
              compRange.startDate,
              compRange.endDate,
              rng,
              compRange.blockedRanges,
            )
          : generateRoundRobinFixtures(
              league,
              seasonId,
              participantIds,
              compRange.startDate,
              compRange.endDate,
              rng,
              compRange.blockedRanges,
            )
        : generateKnockoutOpeningFixtures(league, seasonId, participantIds, compRange.startDate, rng);
    nextFixtures.push(...newFixtures);
  }

  // Return unbought loaned players in this region back to their parent clubs
  const returnedPlayerIds = new Set<string>();
  const validClubIdsForReturn = new Set(clubMap.keys());
  const nextContracts = world.contracts.map((c) => ({ ...c }));
  const preTransitionPlayers = world.players.map((p) => {
    if (!p.clubId || !regionClubIds.has(p.clubId) || !p.loanFromClubId) return p;
    if (!validClubIdsForReturn.has(p.loanFromClubId)) {
      return { ...p, loanFromClubId: null };
    }
    const parentClub = clubMap.get(p.loanFromClubId);
    const loanClub = clubMap.get(p.clubId);
    returnedPlayerIds.add(p.id);
    news.push({
      id: rng.uuid(),
      publishedDate: currentDate,
      category: "transfer",
      title: `Fim de empréstimo: ${p.name} retorna ao ${parentClub?.name ?? "clube de origem"}`,
      body: `Após passagem por ${loanClub?.name ?? "clube"}, o empréstimo encerrou sem compra definitiva.`,
      relatedClubId: p.loanFromClubId,
    });
    return {
      ...p,
      clubId: p.loanFromClubId,
      loanFromClubId: null,
    };
  });
  const finalizedContracts = nextContracts.map((c) =>
    c.contractType === "loan" && c.status === "active" && returnedPlayerIds.has(c.playerId)
      ? { ...c, status: "completed" as const }
      : c,
  );

  // Age players, evolve stats, retire veterans, add regens, record history snapshots
  const nextPlayers: Player[] = [];
  const nextHistory: PlayerHistorySnapshot[] = [...world.playerHistory];
  const squadCounts = new Map<string, number>();
  const youthByClub = new Map<string, Player[]>();

  for (const player of preTransitionPlayers) {
    if (!player.clubId || !regionClubIds.has(player.clubId)) {
      nextPlayers.push(player);
      continue;
    }

    // Handle youth players separately so they never retire young and evolve dynamically
    if (player.isYouth) {
      const list = youthByClub.get(player.clubId) ?? [];
      list.push(player);
      youthByClub.set(player.clubId, list);
      continue;
    }

    const age = player.age + 1;
    const retireChance = age >= 38 ? 0.85 : age >= 35 ? 0.35 : age >= 33 ? 0.1 : 0;
    if (rng.chance(retireChance)) continue;

    const playedRatio = clamp(player.seasonStats.minutesPlayed / 1800, 0, 1);
    const growth =
      age <= 22
        ? Math.round((player.potential > player.overall ? 1 : 0) + playedRatio * 2.2)
        : age <= 26
          ? Math.round(playedRatio * 0.8)
          : age >= 31
            ? -rng.int(1, 2)
            : 0;

    const bump = (v: number): number => clamp(v + growth, 30, 99);
    const nextAttrs =
      player.attributes.kind === "goalkeeper"
        ? {
            ...player.attributes,
            diving: bump(player.attributes.diving),
            handling: bump(player.attributes.handling),
            kicking: bump(player.attributes.kicking),
            reflexes: bump(player.attributes.reflexes),
            speed: bump(player.attributes.speed),
            positioning: bump(player.attributes.positioning),
          }
        : {
            ...player.attributes,
            pace: bump(player.attributes.pace),
            shooting: bump(player.attributes.shooting),
            passing: bump(player.attributes.passing),
            dribbling: bump(player.attributes.dribbling),
            defending: bump(player.attributes.defending),
            physical: bump(player.attributes.physical),
          };

    const nextOverall = calculateOverall(player.primaryPosition, nextAttrs);
    const club = clubMap.get(player.clubId);
    const marketValue = calculateMarketValue(nextOverall, age, player.potential, club?.reputation ?? 50);

    nextHistory.push({
      id: rng.uuid(),
      playerId: player.id,
      recordedDate: currentDate,
      overall: nextOverall,
      marketValue,
    });

    nextPlayers.push({
      ...player,
      age,
      attributes: nextAttrs,
      overall: nextOverall,
      marketValue,
      wage: calculateMonthlyWage(nextOverall, club?.reputation ?? 50),
      stamina: 100,
      injuredUntil: null,
      suspendedMatches: 0,
      seasonsAtClub: player.seasonsAtClub + 1,
      seasonStats: createEmptySeasonStats(),
    });
    squadCounts.set(player.clubId, (squadCounts.get(player.clubId) ?? 0) + 1);
  }

  // Evolve youth academy squads dynamically and intake fresh Sub-17 talents for active academies
  for (const [clubId, youthList] of youthByClub.entries()) {
    const club = clubMap.get(clubId);
    if (!club) continue;
    const yRes = evolveYouthSquadSeasonEnd(
      youthList,
      club,
      region.countryCode,
      nextYear,
      currentDate,
      rng,
    );
    nextPlayers.push(...yRes.updatedYouth, ...yRes.newIntake);
    nextHistory.push(...yRes.historySnapshots);
    news.push(...yRes.news);
  }

  // Ensure every club in this region maintains at least 16 players via youth academy regens
  for (const club of clubMap.values()) {
    if (club.regionId !== region.id) continue;
    const count = squadCounts.get(club.id) ?? 0;
    const needed = Math.max(0, 16 - count);
    const positions: readonly Position[] = ["GOL", "ZAG", "LD", "LE", "VOL", "MC", "MEI", "PD", "PE", "ATA"];
    for (let i = 0; i < needed; i++) {
      const pos = i === 0 && count < 2 ? "GOL" : rng.pick(positions);
      nextPlayers.push(generateRegen(club, region.countryCode, pos, nextYear, rng));
    }
    // Recover pitch slightly during off-season
    clubMap.set(club.id, { ...club, pitchCondition: clamp(club.pitchCondition + 35, 0, 100) });
  }

  const leagueById = new Map(world.leagues.map((l) => [l.id, l]));
  const deconflictedFixtures = resolveFixtureDateConflicts(nextFixtures, leagueById);

  const nextWorld: SaveWorldState = {
    ...world,
    seasons: updatedSeasons,
    clubs: [...clubMap.values()],
    players: nextPlayers,
    playerHistory: nextHistory,
    contracts: finalizedContracts,
    fixtures: deconflictedFixtures,
  };

  const sanity = runSeasonSanityCheck(nextWorld, region.id);
  if (!sanity.ok) {
    return { world: snapshot, sanity, news };
  }

  news.push({
    id: rng.uuid(),
    publishedDate: currentDate,
    category: "season_transition",
    title: `Nova temporada iniciada: ${region.name} (${range.label})`,
    body: `Promoções, rebaixamentos e renovação de elencos concluídos com verificação de integridade aprovada.`,
    relatedClubId: null,
  });

  return { world: nextWorld, sanity, news };
}

