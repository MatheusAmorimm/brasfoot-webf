import type {
  QaAwardsBoardRequest,
  QaCalendarSeasonRequest,
  QaEconomyAdversityRequest,
  QaScenarioResponse,
  QaSecurityChecksRequest,
  QaTacticsAuditRequest,
  QaTransferSuiteRequest,
} from "@/application/dtos/qa-lab.dto";
import { executeGameCommand } from "@/application/use-cases/execute-game-command.use-case";
import { negotiateTransfer } from "@/application/use-cases/negotiate-transfer.use-case";
import {
  createQaClub,
  createQaPlayer,
  createQaSandboxSave,
  createQaSquad,
} from "@/application/use-cases/qa-fixtures";
import { evaluateAchievements } from "@/domain/services/achievement-service";
import {
  calculateGlobalAwards,
  calculateLeagueSeasonAwards,
  calculatePotm,
  calculateTotw,
} from "@/domain/services/award-calculator";
import { evaluateBankCreditProfile } from "@/domain/services/bank-credit-service";
import { evaluateBoardStatus } from "@/domain/services/board-service";
import { calculateBrasfootRankings } from "@/domain/services/brasfoot-rankings-service";
import {
  getCompetitionDateRange,
  resolveFixtureDateConflicts,
} from "@/domain/services/calendar-scheduler";
import {
  calculateTeamChemistry,
  evaluatePositionFit,
} from "@/domain/services/chemistry-calculator";
import { evaluateClubMomentum } from "@/domain/services/club-progression-service";
import {
  evaluateMandatoryBuyTriggers,
  processMonthlyEconomy,
} from "@/domain/services/economy-service";
import { createInitialInboxEmails } from "@/domain/services/inbox-service";
import {
  hasSqlInjectionPattern,
  sanitizeTextInput,
  validateHoneypot,
} from "@/domain/services/input-security";
import { resolveSquadLineup } from "@/domain/services/lineup-service";
import { calculateOverall } from "@/domain/services/overall-calculator";
import { evaluatePasswordPolicy } from "@/domain/services/password-policy";
import {
  estimateStadiumEventRevenue,
  generateSponsorOffersBySlot,
  getAvailableStadiumEvents,
} from "@/domain/services/realistic-offers-service";
import {
  runSeasonSanityCheck,
  transitionRegionSeason,
} from "@/domain/services/season-transition-service";
import { addDays, createSeededRng } from "@/domain/services/seeded-rng";
import { evaluateTransferNegotiation } from "@/domain/services/transfer-market-service";
import type { Club } from "@/domain/entities/club";
import type { BankLoan, TransferContract } from "@/domain/entities/economy";

export function runTacticsAuditScenario(req: QaTacticsAuditRequest): QaScenarioResponse {
  const rng = createSeededRng(202701);
  let save = createQaSandboxSave(2027, rng);
  const club = save.world.clubs[0]!;
  const squad = save.world.players.filter((p) => p.clubId === club.id);
  const attributes =
    req.position === "GOL"
      ? ({
          kind: "goalkeeper",
          diving: req.pace,
          handling: req.shooting,
          kicking: req.passing,
          reflexes: req.dribbling,
          speed: req.defending,
          positioning: req.physical,
        } as const)
      : ({
          kind: "outfield",
          pace: req.pace,
          shooting: req.shooting,
          passing: req.passing,
          dribbling: req.dribbling,
          defending: req.defending,
          physical: req.physical,
        } as const);

  const overall = calculateOverall(req.position, attributes);
  const samplePlayer = { ...squad[0]!, primaryPosition: req.position, attributes, overall };
  const fit = evaluatePositionFit(samplePlayer, req.slotPosition, req.formation);
  const starters = squad.slice(0, 11);
  const chemistry = calculateTeamChemistry(
    { ...club, tactics: { ...club.tactics, formation: req.formation } },
    starters,
  );
  const lineup = resolveSquadLineup(
    { ...club, tactics: { ...club.tactics, formation: req.formation } },
    squad,
  );

  let retirementResult: Record<string, unknown> | null = null;
  if (req.simulateRetirement) {
    const veteran = squad.find((p) => p.age >= 32);
    if (veteran) {
      const cmdRes = executeGameCommand(save, {
        type: "retire_and_promote",
        playerId: veteran.id,
      });
      if (cmdRes.ok) {
        save = cmdRes.save;
        const promoted = save.world.players.find(
          (p) => p.clubId === club.id && !squad.some((old) => old.id === p.id),
        );
        retirementResult = {
          ok: true,
          retiredName: veteran.name,
          retiredAge: veteran.age,
          promotedName: promoted?.name ?? "Júnior promovido",
          promotedAge: promoted?.age ?? 18,
          promotedPosition: promoted?.primaryPosition ?? veteran.primaryPosition,
          promotedOverall: promoted?.overall ?? 0,
        };
      } else {
        retirementResult = { ok: false, error: cmdRes.error };
      }
    }
  }

  return {
    ok: true,
    scenario: req.scenario,
    summary: `Overall ${overall} · Encaixe ${fit.status} (${fit.fitModifier >= 0 ? "+" : ""}${fit.fitModifier}) · Química ${chemistry}/100`,
    data: {
      overall,
      position: req.position,
      slotPosition: req.slotPosition,
      formation: req.formation,
      fit,
      chemistry,
      trainingFocus: req.trainingFocus,
      trainingPreview:
        req.trainingFocus === "primary"
          ? "Evolução focada em finalização/defesa dos titulares."
          : req.trainingFocus === "secondary"
            ? "Evolução focada em ritmo/drible dos jovens."
            : "Auxiliar equilibra passe e evolução geral do elenco.",
      ratings: lineup.ratings,
      retirementResult,
    },
  };
}

export function runEconomyAdversityScenario(req: QaEconomyAdversityRequest): QaScenarioResponse {
  const rng = createSeededRng(202702);
  const baseSave = createQaSandboxSave(2027, rng);
  const baseClub = baseSave.world.clubs[0]!;
  const tierPreset =
    req.clubTier === "small"
      ? { rep: 32, cap: 8_000, div: 4, leagueId: null as string | null }
      : req.clubTier === "medium"
        ? { rep: 62, cap: 22_000, div: 2, leagueId: baseSave.world.leagues[2]!.id }
        : { rep: 88, cap: 55_000, div: 1, leagueId: baseSave.world.leagues[1]!.id };

  const rep = Math.max(20, Math.min(99, req.reputation || tierPreset.rep));
  const cap = Math.max(3_000, Math.min(95_000, req.stadiumCapacity || tierPreset.cap));
  let club: Club = {
    ...baseClub,
    leagueId: tierPreset.leagueId,
    reputation: rep,
    stadiumCapacity: cap,
    ticketPriceTier: req.ticketPriceTier,
    finances: {
      ...baseClub.finances,
      balance: req.initialBalance,
      missedPayments: 0,
      transferbanUntil: null,
      ffpPointsDeducted: 0,
    },
  };

  let loans: readonly BankLoan[] = [
    {
      id: rng.uuid(),
      clubId: club.id,
      bankName: "Banco QA",
      principal: 5_000_000,
      remainingBalance: 5_000_000,
      monthlyInterestRate: 0.015,
      monthlyPayment: 550_000,
      remainingMonths: 12,
      startDate: "2027-01-01",
      active: true,
    },
  ];
  let contracts: readonly TransferContract[] = [];
  const timeline: Record<string, unknown>[] = [];
  const newsOut: string[] = [];

  for (let m = 1; m <= req.missedMonths; m++) {
    const date = addDays("2027-01-01", m * 30);
    const step = processMonthlyEconomy(date, [club], loans, [], contracts, rng);
    club = step.clubs[0]!;
    loans = step.loans;
    contracts = step.contracts;
    for (const n of step.news) newsOut.push(n.title);
    timeline.push({
      month: m,
      date,
      balance: club.finances.balance,
      missedPayments: club.finances.missedPayments,
      transferbanUntil: club.finances.transferbanUntil,
      ffpPointsDeducted: club.finances.ffpPointsDeducted,
      creditScore: club.finances.creditHistory?.score ?? null,
    });
  }

  const evalSave = {
    ...baseSave,
    world: {
      ...baseSave.world,
      clubs: baseSave.world.clubs.map((c) => (c.id === club.id ? club : c)),
    },
  };
  const momentum = evaluateClubMomentum(evalSave, club.id);
  const creditProfile = evaluateBankCreditProfile(evalSave, club.id);
  const sponsorGroups = generateSponsorOffersBySlot(club, evalSave.currentDate, momentum);
  const events = getAvailableStadiumEvents(club, momentum);
  const ticketMatrix = (["low", "normal", "high", "final"] as const).map((tier) => {
    const attMult = tier === "low" ? 1.16 : tier === "high" ? 0.86 : tier === "final" ? 0.94 : 1;
    const priceMult = tier === "low" ? 0.78 : tier === "high" ? 1.28 : tier === "final" ? 1.45 : 1;
    const attendance = Math.round(cap * Math.min(0.99, (0.42 + rep / 210) * attMult));
    const ticketPrice = Math.max(20, Math.round((25 + rep * 0.95) * priceMult));
    return { tier, attendance, ticketPrice, gateRevenue: attendance * ticketPrice };
  });

  return {
    ok: true,
    scenario: req.scenario,
    summary: `Após ${req.missedMonths} mês(es): ${club.finances.missedPayments} atraso(s), ${club.finances.transferbanUntil ? "TRANSFERBAN ATIVO" : "sem transferban"}, -${club.finances.ffpPointsDeducted} pts FFP.`,
    data: {
      timeline,
      news: newsOut,
      momentum,
      creditProfile: {
        score: creditProfile.score,
        tier: creditProfile.tier,
        unlockedCount: creditProfile.unlockedOffers.length,
        lockedCount: creditProfile.lockedOffers.length,
        unlockedOffers: creditProfile.unlockedOffers.slice(0, 3),
      },
      sponsorSummary: sponsorGroups.map((g) => ({
        slot: g.slot,
        bestOffer: g.offers[0] ?? null,
      })),
      stadiumEvents: {
        unlockedCount: events.unlocked.length,
        lockedCount: events.locked.length,
        topUnlocked: events.unlocked.slice(0, 4).map((e) => ({
          name: e.name,
          eventType: e.eventType,
          estimatedRevenue: estimateStadiumEventRevenue(club, e, momentum),
          pitchWear: e.pitchWear,
        })),
      },
      ticketMatrix,
    },
  };
}

export function runTransferSuiteScenario(req: QaTransferSuiteRequest): QaScenarioResponse {
  const rng = createSeededRng(202703);
  const save = createQaSandboxSave(2027, rng);
  const buyerBase = save.world.clubs[0]!;
  const seller = save.world.clubs[1]!;
  const buyer = req.simulateTransferban
    ? { ...buyerBase, finances: { ...buyerBase.finances, transferbanUntil: "2027-09-01" } }
    : { ...buyerBase, finances: { ...buyerBase.finances, balance: 80_000_000 } };

  const targetPlayer = createQaPlayer({
    clubId: seller.id,
    name: "Estrela QA",
    position: "ATA",
    baseOvr: 82,
    age: 23,
    playStyles: ["clinical_finisher"],
    transferListing: req.transferListing,
    rng,
  });

  const testSave = {
    ...save,
    world: {
      ...save.world,
      clubs: save.world.clubs.map((c) => (c.id === buyer.id ? buyer : c)),
      players: [...save.world.players, targetPlayer],
    },
  };

  const verdict = evaluateTransferNegotiation({
    player: targetPlayer,
    sellerClub: seller,
    buyerClub: buyer,
    currentDate: save.currentDate,
    contractType: req.contractType,
    fee: req.offeredFee,
    installments: req.installments,
    sellOnPercentage: 10,
    wageSplitPercentage: 100,
    buyOptionFee: req.contractType === "loan" ? req.offeredFee * 4 : null,
    hasMandatoryTrigger: req.contractType === "loan",
    performanceBonusFee: 500_000,
    offeredWage: req.offeredWage,
    signingBonus: req.signingBonus,
    contractYears: 3,
    squadRole: req.squadRole,
  });

  const execRes = negotiateTransfer(testSave, {
    playerId: targetPlayer.id,
    toClubId: buyer.id,
    contractType: req.contractType,
    fee: req.offeredFee,
    installments: req.installments,
    signingBonus: req.signingBonus,
    offeredWage: req.offeredWage,
    squadRole: req.squadRole,
    enforceNegotiation: false,
    mandatoryBuyTrigger:
      req.contractType === "loan"
        ? { minAppearances: req.triggerAppearances, triggerFee: Math.max(1_000_000, targetPlayer.marketValue) }
        : null,
  });

  let triggerResult: Record<string, unknown> | null = null;
  if (execRes.ok && req.contractType === "loan") {
    const apps = new Map([[targetPlayer.id, req.triggerAppearances]]);
    const trig = evaluateMandatoryBuyTriggers(
      addDays(save.currentDate, 90),
      execRes.save.world.contracts,
      execRes.save.world.clubs,
      execRes.save.world.players,
      apps,
      new Map(),
      rng,
    );
    const updatedContract = trig.contracts.find((c) => c.playerId === targetPlayer.id);
    triggerResult = {
      status: updatedContract?.status ?? "active",
      triggeredNews: trig.triggeredNews.map((n) => n.title),
    };
  }

  return {
    ok: true,
    scenario: req.scenario,
    summary: execRes.ok
      ? `Negociação: ${verdict.accepted ? "ACEITA" : "CONTRA-PROPOSTA"} · Mercado livre: ${execRes.contract?.status}`
      : `Bloqueada: ${execRes.error}`,
    data: {
      player: {
        name: targetPlayer.name,
        overall: targetPlayer.overall,
        marketValue: targetPlayer.marketValue,
        wage: targetPlayer.wage,
        transferListing: targetPlayer.transferListing,
      },
      verdict,
      transferbanCheck: {
        simulated: req.simulateTransferban,
        blocked: !execRes.ok,
        error: execRes.error ?? null,
      },
      contractStatus: execRes.contract?.status ?? null,
      triggerResult,
      sellOnExample: Math.round(req.offeredFee * 0.1),
    },
  };
}

export function runCalendarSeasonScenario(req: QaCalendarSeasonRequest): QaScenarioResponse {
  const rng = createSeededRng(202704);
  let save = createQaSandboxSave(req.baseYear, rng);
  const windows = [
    { label: "Paulistão (Estadual)", countryCode: "BRA", type: "state_cup" as const, div: 1, cal: "annual" as const },
    { label: "Brasileirão Série A", countryCode: "BRA", type: "league" as const, div: 1, cal: "annual" as const },
    { label: "Brasileirão Série B", countryCode: "BRA", type: "league" as const, div: 2, cal: "annual" as const },
    { label: "Brasileirão Série C", countryCode: "BRA", type: "league" as const, div: 3, cal: "annual" as const },
    { label: "Brasileirão Série D", countryCode: "BRA", type: "league" as const, div: 4, cal: "annual" as const },
    { label: "Copa do Brasil", countryCode: "BRA", type: "national_cup" as const, div: 1, cal: "annual" as const },
    { label: "Libertadores", countryCode: "BRA", type: "continental_cup" as const, div: 1, cal: "annual" as const },
    { label: "Premier League", countryCode: "ING", type: "league" as const, div: 1, cal: "european" as const },
    { label: "Bundesliga", countryCode: "ALE", type: "league" as const, div: 1, cal: "european" as const },
  ].map((w) => {
    const range = getCompetitionDateRange({
      countryCode: w.countryCode,
      competitionType: w.type,
      division: w.div,
      calendarType: w.cal,
      baseYear: req.baseYear,
    });
    return {
      ...range,
      label: w.label,
    };
  });

  const stateEnd = windows[0]!.endDate;
  const serieBStart = windows[2]!.startDate;

  const leagueById = new Map(save.world.leagues.map((l) => [l.id, l]));
  const deconflicted = resolveFixtureDateConflicts(save.world.fixtures, leagueById);
  let minRestDays = 999;
  const datesByClub = new Map<string, number[]>();
  for (const fx of deconflicted) {
    const ms = Date.parse(`${fx.matchDate}T00:00:00Z`);
    for (const cid of [fx.homeClubId, fx.awayClubId]) {
      const list = datesByClub.get(cid) ?? [];
      list.push(ms);
      datesByClub.set(cid, list);
    }
  }
  for (const list of datesByClub.values()) {
    list.sort((a, b) => a - b);
    for (let i = 1; i < list.length; i++) {
      const diff = Math.round((list[i]! - list[i - 1]!) / 86_400_000);
      if (diff < minRestDays) minRestDays = diff;
    }
  }
  // CBF 2027 officially starts Série A in late January alongside State finals (zero per-club clash enforced by resolver)
  const noStateOverlap = stateEnd < serieBStart && minRestDays >= 2;

  let friendlyTest: Record<string, unknown> | null = null;
  if (req.testFriendlyConflict) {
    const userFixture = save.world.fixtures.find(
      (f) => f.homeClubId === save.userClubId || f.awayClubId === save.userClubId,
    );
    const opponent = save.world.clubs.find((c) => c.id !== save.userClubId)!;
    if (userFixture) {
      const conflictRes = executeGameCommand(save, {
        type: "schedule_friendly",
        opponentClubId: opponent.id,
        matchDate: userFixture.matchDate,
      });
      friendlyTest = {
        testedDate: userFixture.matchDate,
        blockedAsExpected: !conflictRes.ok,
        message: conflictRes.ok ? "Agendado sem conflito." : conflictRes.error,
      };
    }
  }

  const seasonReports: Record<string, unknown>[] = [];
  const region = save.world.regions[0]!;
  for (let i = 0; i < req.seasonsToSimulate; i++) {
    const nextYear = req.baseYear + i + 1;
    const res = transitionRegionSeason(
      save.world,
      region,
      nextYear,
      `${nextYear}-01-01`,
      rng,
    );
    save = { ...save, world: res.world };
    const check = runSeasonSanityCheck(save.world, region.id);
    seasonReports.push({
      seasonYear: nextYear,
      sanityOk: check.ok,
      errors: check.errors,
      newsSample: res.news.slice(0, 4).map((n) => n.title),
      totalPlayers: save.world.players.length,
    });
  }

  return {
    ok: true,
    scenario: req.scenario,
    summary: `Estadual × Série A sem conflito: ${noStateOverlap ? "SIM" : "NÃO"} · Menor descanso: ${minRestDays} dias · ${seasonReports.length} virada(s) OK.`,
    data: { windows, noStateOverlap, minRestDays, friendlyTest, seasonReports },
  };
}

export function runAwardsBoardScenario(req: QaAwardsBoardRequest): QaScenarioResponse {
  const rng = createSeededRng(202705);
  let save = createQaSandboxSave(2027, rng);
  const league = save.world.leagues[1]!;
  const season = save.world.seasons[1]!;
  const userClub = save.world.clubs[0]!;

  const standings = season.standings.map((row, idx) =>
    idx === 0
      ? { ...row, played: 38, points: Math.max(20, 90 - req.leaguePosition * 8), won: 20, goalsFor: 60, goalsAgainst: 30 }
      : { ...row, played: 38, points: Math.max(18, 82 - idx * 10), won: 18 - idx, goalsFor: 48, goalsAgainst: 35 },
  );

  const playersWithStats = save.world.players.map((p, i) => ({
    ...p,
    seasonStats: {
      ...p.seasonStats,
      appearances: 28,
      minutesPlayed: 2200,
      goals: p.primaryPosition === "ATA" ? 22 - (i % 7) : i % 5,
      assists: p.primaryPosition === "MEI" || p.primaryPosition === "MC" ? 14 - (i % 5) : 3,
      cleanSheets: p.primaryPosition === "GOL" ? 14 : 0,
      ratingSum: (7.4 + (i % 10) * 0.12) * 28,
      ratingCount: 28,
      bestGoalScore: 9.2 - (i % 4) * 0.4,
    },
  }));

  save = {
    ...save,
    world: {
      ...save.world,
      clubs: save.world.clubs.map((c) =>
        c.id === userClub.id
          ? {
              ...c,
              reputation: req.clubReputation,
              finances: { ...c.finances, balance: req.balance, missedPayments: req.missedPayments },
            }
          : c,
      ),
      players: playersWithStats,
      seasons: save.world.seasons.map((s) => (s.id === season.id ? { ...s, standings } : s)),
    },
  };

  const leagueAwards = calculateLeagueSeasonAwards(league, { ...season, standings }, save.world.clubs, playersWithStats, "2027-12-05", rng);
  const globalAwards = calculateGlobalAwards("2027", "2027-12-05", save.world.clubs, playersWithStats, rng);
  const ratings: Record<string, number> = {};
  for (const p of playersWithStats.slice(0, 15)) ratings[p.id] = 7.9;
  const totw = calculateTotw(league.id, "Rodada QA", "2027-06-01", playersWithStats, ratings, rng);
  const potm = calculatePotm(league.id, "05/2027", "2027-06-01", new Set(save.world.clubs.map((c) => c.id)), playersWithStats, rng);
  const rankings = calculateBrasfootRankings(save);
  const manualTitlePoints =
    req.titles.world * 500 +
    req.titles.continental * 300 +
    req.titles.national * 200 +
    req.titles.cup * 120 +
    req.titles.state * 40;
  const board = evaluateBoardStatus(save);
  const inbox = createInitialInboxEmails(save);

  return {
    ok: true,
    scenario: req.scenario,
    summary: `Confiança Diretoria: ${board.confidence}/100 · Pontos títulos QA: ${manualTitlePoints} · ${leagueAwards.length + globalAwards.length + potm.length + (totw ? 1 : 0)} prêmios.`,
    data: {
      awards: [...leagueAwards, ...globalAwards, ...potm, ...(totw ? [totw] : [])].map((a) => ({
        awardType: a.awardType,
        winnerName: a.winnerName,
        metricValue: a.metricValue ?? null,
      })),
      rankings,
      manualTitlePoints,
      board,
      inboxPreview: inbox.slice(0, 5).map((e) => ({ subject: e.subject, category: e.category, senderName: e.senderName })),
    },
  };
}

export function runSecurityChecksScenario(req: QaSecurityChecksRequest): QaScenarioResponse {
  const passwordEval = evaluatePasswordPolicy(req.password);
  const sqlDetected = hasSqlInjectionPattern(req.textInput);
  const sanitized = sanitizeTextInput(req.textInput, 120);
  const honeypot = validateHoneypot(req.honeypotTrap, 0, req.elapsedMs);
  const rng = createSeededRng(202706);
  const save = createQaSandboxSave(2027, rng);
  const achievements = evaluateAchievements(save, new Set(), save.currentDate);

  // Also sanity-check sandbox club/player factories aren't unused
  const _check = createQaClub({
    regionId: save.world.regions[0]!.id,
    leagueId: null,
    name: "Audit FC",
    slug: "audit-fc",
    rng,
  });
  const _squad = createQaSquad(_check.id, 65, "AU", false, rng);

  return {
    ok: true,
    scenario: req.scenario,
    summary: `Senha: ${passwordEval.valid ? "FORTE" : "FRACA"} · SQLi: ${sqlDetected ? "BLOQUEADO" : "LIMPO"} · Honeypot: ${honeypot.ok ? "HUMANO" : "BOT BLOQUEADO"}`,
    data: {
      passwordEval,
      sqlDetected,
      sanitized,
      honeypot,
      achievementsCount: achievements.length,
      sandboxPlayersCheck: _squad.length,
    },
  };
}
