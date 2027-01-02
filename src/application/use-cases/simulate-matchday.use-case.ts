import type { NewsHeadline } from "@/domain/entities/award";
import type { Club } from "@/domain/entities/club";
import type { MatchLog } from "@/domain/entities/fixture";
import type { Player, PlayerHistorySnapshot } from "@/domain/entities/player";
import type { GameSave } from "@/domain/entities/save";
import { calculatePotm, calculateTotw } from "@/domain/services/award-calculator";
import { evaluateBoardStatus } from "@/domain/services/board-service";
import { getBankCreditTier } from "@/domain/services/bank-credit-service";
import { evaluateClubMomentum } from "@/domain/services/club-progression-service";
import {
  createBankCreditEmail,
  generatePeriodicInboxOffers,
} from "@/domain/services/inbox-service";
import { recordStateMatchResult } from "@/domain/services/state-championship-engine";
import { applyMatchToStandingsWithCards } from "@/domain/services/state-standings-sorter";
import {
  evaluateMandatoryBuyTriggers,
  evaluateTransferPerformanceBonuses,
  paySponsorshipPerformanceBonuses,
  processDueStadiumEvents,
  processMatchContractClauses,
  processMonthlyEconomy,
} from "@/domain/services/economy-service";
import { advanceCupBrackets, isKnockoutStage } from "@/domain/services/knockout-engine";
import { simulateDueInternationalFixtures } from "@/domain/services/national-team-service";
import {
  MAX_INTERVIEW_HISTORY,
  computeMatchFanConfidenceDelta,
  generatePostMatchPressInterview,
  getFanConfidence,
} from "@/domain/services/press-interview-service";
import { processDueScoutMissions } from "@/domain/services/scouting-service";
import { processStadiumConstructionProgress } from "@/domain/services/stadium-renovation-service";
import { simulateMatch } from "@/domain/services/match-simulator";
import {
  evolveYouthSquadMonthly,
  getYouthMonthlyUpkeepCost,
} from "@/domain/services/youth-academy-service";
import {
  clamp,
  createSeededRng,
  parseIsoDate,
} from "@/domain/services/seeded-rng";

export interface SimulateMatchdayResult {
  readonly save: GameSave;
  readonly simulatedMatches: number;
  readonly matchLogs: readonly MatchLog[];
}

export function simulateMatchday(
  gameSave: GameSave,
  upToDate: string,
  runtimeSeed?: number,
): SimulateMatchdayResult {
  const initialSeed =
    runtimeSeed !== undefined
      ? ((gameSave.rngState ^ (runtimeSeed >>> 0)) >>> 0) || 1
      : gameSave.rngState;
  const rng = createSeededRng(initialSeed);
  const { world } = gameSave;
  const prevMonth = parseIsoDate(gameSave.currentDate).month;
  const nextMonth = parseIsoDate(upToDate).month;

  const regionById = new Map(world.regions.map((r) => [r.id, r]));
  const leagueById = new Map(world.leagues.map((l) => [l.id, l]));
  const clubMap = new Map(world.clubs.map((c) => [c.id, c]));
  const seasonMap = new Map(world.seasons.map((s) => [s.id, s]));
  const playerMap = new Map(world.players.map((p) => [p.id, p]));

  const dueFixtures = world.fixtures.filter(
    (f) => f.status === "scheduled" && f.matchDate <= upToDate,
  );
  const dueFixtureIds = new Set(dueFixtures.map((f) => f.id));

  const newLogs: MatchLog[] = [];
  const news: NewsHeadline[] = [...world.news];
  const appearanceDeltas = new Map<string, number>();
  const goalDeltas = new Map<string, number>();
  const assistDeltas = new Map<string, number>();
  const ratingsByLeague = new Map<string, Record<string, number>>();
  const updatedFixturesById = new Map<string, (typeof world.fixtures)[number]>();

  // Group players by clubId for fast lookup
  const playersByClub = new Map<string, Player[]>();
  const rebuildPlayersByClub = (): void => {
    playersByClub.clear();
    for (const p of playerMap.values()) {
      if (!p.clubId) continue;
      const list = playersByClub.get(p.clubId) ?? [];
      list.push(p);
      playersByClub.set(p.clubId, list);
    }
  };
  rebuildPlayersByClub();

  for (const fixture of dueFixtures) {
    const homeClub = clubMap.get(fixture.homeClubId);
    const awayClub = clubMap.get(fixture.awayClubId);
    const league = leagueById.get(fixture.leagueId);
    const region = league ? regionById.get(league.regionId) : undefined;
    if (!homeClub || !awayClub || !league || !region) continue;

    const firstLegFixture =
      fixture.leg === 2 && fixture.tieId
        ? world.fixtures.find(
            (f) => f.tieId === fixture.tieId && f.leg === 1 && f.status === "played",
          ) ?? updatedFixturesById.get(
            world.fixtures.find((f) => f.tieId === fixture.tieId && f.leg === 1)?.id ?? "",
          )
        : undefined;

    const output = simulateMatch({
      fixture,
      homeClub,
      awayClub,
      homeSquad: playersByClub.get(homeClub.id) ?? [],
      awaySquad: playersByClub.get(awayClub.id) ?? [],
      climateZone: region.climateZone,
      hemisphere: region.hemisphere,
      rng,
      firstLegFixture,
    });

    updatedFixturesById.set(fixture.id, output.updatedFixture);
    newLogs.push(output.matchLog);

    let homeYellows = 0;
    let homeReds = 0;
    let awayYellows = 0;
    let awayReds = 0;
    for (const ev of output.matchLog.events) {
      if (ev.type === "yellow_card") {
        if (ev.clubId === homeClub.id) homeYellows += 1;
        else if (ev.clubId === awayClub.id) awayYellows += 1;
      } else if (ev.type === "red_card") {
        if (ev.clubId === homeClub.id) homeReds += 1;
        else if (ev.clubId === awayClub.id) awayReds += 1;
      }
    }

    // Gate revenue & pitch wear
    clubMap.set(homeClub.id, {
      ...homeClub,
      pitchCondition: clamp(homeClub.pitchCondition - output.homePitchWear, 20, 100),
      finances: {
        ...homeClub.finances,
        balance: homeClub.finances.balance + output.matchLog.gateRevenue,
      },
    });

    // Standings update (national leagues AND individualized 2026 state championships)
    const season = seasonMap.get(fixture.seasonId);
    if (season) {
      if (season.stateTournament) {
        seasonMap.set(
          season.id,
          recordStateMatchResult(
            season,
            output.updatedFixture,
            homeYellows,
            homeReds,
            awayYellows,
            awayReds,
          ),
        );
      } else if (fixture.stage === "regular" || fixture.stage.startsWith("group_")) {
        seasonMap.set(season.id, {
          ...season,
          standings: applyMatchToStandingsWithCards(
            season.standings,
            fixture.homeClubId,
            fixture.awayClubId,
            output.updatedFixture.homeGoals ?? 0,
            output.updatedFixture.awayGoals ?? 0,
            homeYellows,
            homeReds,
            awayYellows,
            awayReds,
          ),
        });
      }
    }

    // Player stats & ratings
    const leagueRatings = ratingsByLeague.get(league.id) ?? {};
    for (const delta of output.playerDeltas) {
      const p = playerMap.get(delta.playerId);
      if (!p) continue;
      leagueRatings[p.id] = delta.rating;
      appearanceDeltas.set(p.id, (appearanceDeltas.get(p.id) ?? 0) + 1);
      if (delta.goals > 0) {
        goalDeltas.set(p.id, (goalDeltas.get(p.id) ?? 0) + delta.goals);
      }
      if (delta.assists > 0) {
        assistDeltas.set(p.id, (assistDeltas.get(p.id) ?? 0) + delta.assists);
      }
      playerMap.set(p.id, {
        ...p,
        stamina: clamp(p.stamina - delta.staminaLoss, 15, 100),
        injuredUntil: delta.injuryUntil ?? p.injuredUntil,
        seasonStats: {
          appearances: p.seasonStats.appearances + 1,
          minutesPlayed: p.seasonStats.minutesPlayed + delta.minutesPlayed,
          goals: p.seasonStats.goals + delta.goals,
          assists: p.seasonStats.assists + delta.assists,
          yellowCards: p.seasonStats.yellowCards + delta.yellowCards,
          redCards: p.seasonStats.redCards + delta.redCards,
          cleanSheets: p.seasonStats.cleanSheets + (delta.cleanSheet ? 1 : 0),
          goalsConceded: p.seasonStats.goalsConceded + delta.goalsConceded,
          ratingSum: p.seasonStats.ratingSum + delta.rating,
          ratingCount: p.seasonStats.ratingCount + 1,
          bestGoalScore: Math.max(p.seasonStats.bestGoalScore, delta.bestGoalScore),
        },
      });
    }
    ratingsByLeague.set(league.id, leagueRatings);

    if (output.weather.type === "snow" || output.weather.type === "heavy_rain") {
      news.push({
        id: rng.uuid(),
        publishedDate: fixture.matchDate,
        category: "extreme_weather",
        title: `Clima extremo marca ${homeClub.name} x ${awayClub.name}`,
        body: `Partida disputada sob ${output.weather.type === "snow" ? "neve intensa" : "chuva forte"} (${output.weather.temperatureC}°C).`,
        relatedClubId: homeClub.id,
      });
    }

    // Naming Rights big-match bonus in Realistic Mode (knockout or both clubs rep >= 75)
    if (
      gameSave.gameMode === "realistic" &&
      world.sponsorships.length > 0 &&
      (isKnockoutStage(fixture.stage) || (homeClub.reputation >= 75 && awayClub.reputation >= 75))
    ) {
      const nrBonus = paySponsorshipPerformanceBonuses(
        fixture.matchDate,
        world.sponsorships,
        [...clubMap.values()],
        homeClub.id,
        `jogo grande contra ${awayClub.name}`,
        0.15,
        rng,
        "naming_rights",
      );
      for (const c of nrBonus.clubs) clubMap.set(c.id, c);
      news.push(...nrBonus.news);
    }
  }

  // Slight stamina recovery between matchdays
  for (const [id, p] of playerMap.entries()) {
    if (!appearanceDeltas.has(id)) {
      playerMap.set(id, { ...p, stamina: clamp(p.stamina + 10, 0, 100) });
    }
  }

  let clubs: Club[] = [...clubMap.values()];
  let players: Player[] = [...playerMap.values()];
  let loans = [...world.loans];
  let contracts = [...world.contracts];
  let stadiumEvents = [...world.stadiumEvents];
  let scoutMissions = [...(world.scoutMissions ?? [])];
  let scoutedPlayerIds = [...(world.scoutedPlayerIds ?? [])];
  const awards = [...world.awards];
  const constructionEmails: typeof world.inbox extends readonly (infer T)[] | undefined ? T[] : never = [];

  // Process ongoing stadium renovations (completes works, applies upgrades, releases rented stadium)
  const constructionRes = processStadiumConstructionProgress(
    upToDate,
    clubs,
    gameSave.userClubId,
    rng,
  );
  clubs = constructionRes.clubs;
  news.push(...constructionRes.news);
  constructionEmails.push(...constructionRes.emails);

  // Realistic Mode: due stadium events, scout missions, mandatory-buy triggers & monthly finance tick
  if (gameSave.gameMode === "realistic") {
    const stadiumRes = processDueStadiumEvents(upToDate, clubs, stadiumEvents);
    clubs = stadiumRes.clubs;
    stadiumEvents = stadiumRes.events;

    const triggerRes = evaluateMandatoryBuyTriggers(
      upToDate,
      contracts,
      clubs,
      players,
      appearanceDeltas,
      goalDeltas,
      rng,
    );
    clubs = [...triggerRes.clubs];
    players = [...triggerRes.players];
    contracts = [...triggerRes.contracts];
    news.push(...triggerRes.triggeredNews);

    const clauseRes = processMatchContractClauses(
      upToDate,
      clubs,
      players,
      appearanceDeltas,
      goalDeltas,
      assistDeltas,
      rng,
    );
    clubs = [...clauseRes.clubs];
    players = [...clauseRes.players];
    news.push(...clauseRes.news);

    const bonusRes = evaluateTransferPerformanceBonuses(
      upToDate,
      contracts,
      clubs,
      players,
      rng,
    );
    clubs = [...bonusRes.clubs];
    contracts = [...bonusRes.contracts];
    news.push(...bonusRes.news);

    if (nextMonth !== prevMonth) {
      const econRes = processMonthlyEconomy(
        upToDate,
        clubs,
        loans,
        world.sponsorships,
        contracts,
        rng,
      );
      clubs = [...econRes.clubs];
      loans = [...econRes.loans];
      contracts = [...econRes.contracts];
      news.push(...econRes.news);
    }

    const scoutRes = processDueScoutMissions(
      upToDate,
      scoutMissions,
      scoutedPlayerIds,
      world.regions,
      clubs,
      players,
      rng,
    );
    scoutMissions = [...scoutRes.missions];
    scoutedPlayerIds = [...scoutRes.scoutedPlayerIds];
    news.push(...scoutRes.news);

    // Sync FFP point deductions onto active league standings
    const clubDeductions = new Map(clubs.map((c) => [c.id, c.finances.ffpPointsDeducted]));
    for (const [seasonId, season] of seasonMap.entries()) {
      if (season.status !== "active") continue;
      const updatedStandings = season.standings.map((row) => {
        const ded = clubDeductions.get(row.clubId) ?? row.pointDeduction;
        return ded === row.pointDeduction ? row : { ...row, pointDeduction: ded };
      });
      seasonMap.set(seasonId, { ...season, standings: updatedStandings });
    }
  }

  // Calculate TOTW for leagues with fixtures played and grant temporary morale boost (+6)
  const totwPlayerIds = new Set<string>();
  for (const [leagueId, ratings] of ratingsByLeague.entries()) {
    const totw = calculateTotw(leagueId, `Rodada até ${upToDate}`, upToDate, players, ratings, rng);
    if (totw) {
      awards.push(totw);
      for (const pid of totw.lineUpPlayerIds ?? []) totwPlayerIds.add(pid);
    }
  }
  if (totwPlayerIds.size > 0) {
    players = players.map((p) =>
      totwPlayerIds.has(p.id) ? { ...p, morale: clamp(p.morale + 6, 0, 100) } : p,
    );
  }

  // Advance National Team / International Tournaments
  const intlRes = simulateDueInternationalFixtures(
    world.internationalTournaments ?? [],
    players,
    upToDate,
    rng,
  );
  const internationalTournaments = intlRes.tournaments;
  news.push(...intlRes.news);

  // Monthly snapshots for Recharts evolution, POTM awards, and Board confidence update
  const playerHistory: PlayerHistorySnapshot[] = [...world.playerHistory];
  let boardConfidence = gameSave.boardConfidence;
  if (nextMonth !== prevMonth) {
    // Dynamic monthly youth academy evolution (growth, stagnation, potential shifts) in ALL modes
    const youthRes = evolveYouthSquadMonthly(players, clubs, upToDate, rng);
    players = youthRes.players;
    playerHistory.push(...youthRes.historySnapshots);
    news.push(...youthRes.news);

    // Realistic mode: deduct monthly youth academy upkeep for user club when active
    if (gameSave.gameMode === "realistic" && gameSave.userClubId) {
      const userClubForUpkeep = clubs.find((c) => c.id === gameSave.userClubId);
      const upkeep = userClubForUpkeep ? getYouthMonthlyUpkeepCost(userClubForUpkeep) : 0;
      if (upkeep > 0) {
        clubs = clubs.map((c) =>
          c.id === gameSave.userClubId
            ? { ...c, finances: { ...c.finances, balance: c.finances.balance - upkeep } }
            : c,
        );
      }
    }

    const monthLabel = `${String(prevMonth).padStart(2, "0")}/${parseIsoDate(gameSave.currentDate).year}`;
    for (const league of world.leagues) {
      if (league.competitionType !== "league") continue;
      const clubIds = new Set(clubs.filter((c) => c.leagueId === league.id).map((c) => c.id));
      awards.push(...calculatePotm(league.id, monthLabel, upToDate, clubIds, players, rng));
    }
    if (gameSave.userClubId) {
      const userClub = clubs.find((c) => c.id === gameSave.userClubId);
      const focus = userClub?.trainingFocus ?? "assistant";
      // Classic Brasfoot Training Focus monthly evolution bump
      if (userClub) {
        players = players.map((p) => {
          if (p.clubId !== userClub.id || p.isYouth || p.age > 29 || p.overall >= p.potential) {
            return p;
          }
          if (!rng.chance(p.age <= 22 ? 0.38 : 0.2)) return p;
          if (p.attributes.kind === "goalkeeper") {
            const nextAttrs = {
              ...p.attributes,
              reflexes: clamp(p.attributes.reflexes + 1, 30, 99),
              diving: clamp(p.attributes.diving + (focus === "primary" ? 1 : 0), 30, 99),
              speed: clamp(p.attributes.speed + (focus === "secondary" ? 1 : 0), 30, 99),
            };
            return { ...p, attributes: nextAttrs, overall: clamp(p.overall + (rng.chance(0.45) ? 1 : 0), 30, p.potential) };
          }
          const nextAttrs = {
            ...p.attributes,
            shooting: clamp(p.attributes.shooting + (focus === "primary" ? 1 : 0), 30, 99),
            defending: clamp(p.attributes.defending + (focus === "primary" ? 1 : 0), 30, 99),
            pace: clamp(p.attributes.pace + (focus === "secondary" ? 1 : 0), 30, 99),
            dribbling: clamp(p.attributes.dribbling + (focus === "secondary" ? 1 : 0), 30, 99),
            passing: clamp(p.attributes.passing + (focus === "assistant" ? 1 : 0), 30, 99),
          };
          return { ...p, attributes: nextAttrs, overall: clamp(p.overall + (rng.chance(0.4) ? 1 : 0), 30, p.potential) };
        });
      }
      for (const p of players) {
        if (p.clubId !== gameSave.userClubId) continue;
        playerHistory.push({
          id: rng.uuid(),
          playerId: p.id,
          recordedDate: upToDate,
          overall: p.overall,
          marketValue: p.marketValue,
        });
      }
    }
    boardConfidence = evaluateBoardStatus({
      ...gameSave,
      currentDate: upToDate,
      world: { ...world, clubs, players, seasons: [...seasonMap.values()] },
    }).confidence;

    // Organic reputation & commercial news shift based on club form
    if (gameSave.gameMode === "realistic" && gameSave.userClubId) {
      const momentum = evaluateClubMomentum(
        {
          ...gameSave,
          currentDate: upToDate,
          world: { ...world, clubs, players, seasons: [...seasonMap.values()], fixtures: world.fixtures.map((f) => dueFixtureIds.has(f.id) ? (updatedFixturesById.get(f.id) ?? f) : f) },
        },
        gameSave.userClubId,
      );
      if (momentum.status === "hot" || momentum.status === "cold") {
        const delta = momentum.status === "hot" ? 1 : -1;
        clubs = clubs.map((c) =>
          c.id === gameSave.userClubId
            ? { ...c, reputation: clamp(c.reputation + delta, 15, 99) }
            : c,
        );
        if (momentum.status === "hot") {
          const userClub = clubs.find((c) => c.id === gameSave.userClubId);
          news.push({
            id: rng.uuid(),
            publishedDate: upToDate,
            category: "transfer" as const,
            title: `Mercado aquecido para o ${userClub?.name ?? "clube"}!`,
            body: `Em alta na temporada, o clube atrai patrocinadores ${momentum.sponsorTier.label} e promotores de eventos maiores.`,
            relatedClubId: gameSave.userClubId,
          });
        }
      }
    }
  }

  const mergedFixtures = world.fixtures.map((f) =>
    dueFixtureIds.has(f.id) ? (updatedFixturesById.get(f.id) ?? f) : f,
  );

  // Advance knockout cup brackets & state playoffs automatically
  const bracketRes = advanceCupBrackets(
    world.leagues,
    [...seasonMap.values()],
    mergedFixtures,
    clubs,
    upToDate,
    rng,
  );
  clubs = [...bracketRes.clubs];
  news.push(...bracketRes.news);

  const userPlayedFixture = gameSave.userClubId
    ? ([...updatedFixturesById.values()]
        .filter(
          (f) =>
            f.status === "played" &&
            (f.homeClubId === gameSave.userClubId || f.awayClubId === gameSave.userClubId),
        )
        .sort((a, b) => b.matchDate.localeCompare(a.matchDate))[0] ?? null)
    : null;
  const fanConfidence =
    gameSave.userClubId && userPlayedFixture
      ? clamp(
          getFanConfidence(gameSave) +
            computeMatchFanConfidenceDelta(gameSave.userClubId, userPlayedFixture),
          0,
          100,
        )
      : getFanConfidence(gameSave);

  const nextSaveBase: GameSave = {
    ...gameSave,
    currentDate: upToDate,
    boardConfidence,
    fanConfidence,
    rngState: rng.state,
    world: {
      ...world,
      clubs,
      players,
      playerHistory,
      seasons: bracketRes.seasons,
      fixtures: bracketRes.fixtures,
      matchLogs: [...world.matchLogs, ...newLogs],
      loans,
      contracts,
      stadiumEvents,
      awards,
      news: news.slice(-150),
      scoutMissions,
      scoutedPlayerIds,
      internationalTournaments,
      inbox: world.inbox,
      pressInterviews: world.pressInterviews,
    },
  };

  let nextPressInterviews = [...(world.pressInterviews ?? [])];
  if (userPlayedFixture) {
    const pressRng = createSeededRng((rng.state ^ 0x2c1b3c6d) >>> 0);
    const interview = generatePostMatchPressInterview(nextSaveBase, userPlayedFixture, pressRng);
    if (interview) {
      nextPressInterviews = [...nextPressInterviews, interview].slice(-MAX_INTERVIEW_HISTORY);
    }
  }

  let nextInbox = [
    ...generatePeriodicInboxOffers(
      nextSaveBase,
      upToDate,
      nextMonth !== prevMonth,
    ),
    ...constructionEmails,
  ].slice(-80);

  // Notify user in inbox if their bank credit tier leveled up from on-time payments
  if (gameSave.gameMode === "realistic" && gameSave.userClubId) {
    const prevClub = world.clubs.find((c) => c.id === gameSave.userClubId);
    const nextClub = clubs.find((c) => c.id === gameSave.userClubId);
    const prevScore = prevClub?.finances.creditHistory?.score;
    const nextScore = nextClub?.finances.creditHistory?.score;
    if (prevScore !== undefined && nextScore !== undefined && nextScore > prevScore) {
      const prevTier = getBankCreditTier(prevScore);
      const nextTier = getBankCreditTier(nextScore);
      if (nextTier.level > prevTier.level) {
        const mailRng = createSeededRng((rng.state ^ 0x51e7a3b9) >>> 0);
        nextInbox = [
          ...nextInbox,
          createBankCreditEmail({
            id: mailRng.uuid(),
            date: upToDate,
            subject: `Crédito aprovado: agora você é ${nextTier.label}!`,
            body:
              `Com os pagamentos em dia, o score bancário do ${nextClub?.name ?? "clube"} subiu para ${nextScore}/1000. ` +
              `Novas linhas de crédito com taxas reduzidas e limite de até ${nextTier.maxActiveLoans} empréstimos ativos foram liberadas em Finanças.`,
          }),
        ].slice(-80);
      }
    }
  }

  return {
    save: {
      ...nextSaveBase,
      world: {
        ...nextSaveBase.world,
        inbox: nextInbox,
        pressInterviews: nextPressInterviews,
      },
    },
    simulatedMatches: dueFixtures.length,
    matchLogs: newLogs,
  };
}

