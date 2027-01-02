import type { Club } from "@/domain/entities/club";
import type {
  Fixture,
  MatchEvent,
  MatchLog,
  MatchWeatherSnapshot,
} from "@/domain/entities/fixture";
import type { Player } from "@/domain/entities/player";
import {
  calculateTeamChemistry,
  selectBestStarters,
} from "@/domain/services/chemistry-calculator";
import { resolveEffectiveRoles } from "@/domain/services/lineup-service";
import { calculateHomeMatchStadiumFinances } from "@/domain/services/stadium-renovation-service";
import { generateMatchWeather } from "@/domain/services/climate-engine";
import { isKnockoutStage, resolvePenaltyShootout } from "@/domain/services/knockout-engine";
import { addDays, clamp, createSeededRng, parseIsoDate, type SeededRng } from "@/domain/services/seeded-rng";
import { WEATHER_LABELS_PT, type ClimateZone, type Hemisphere } from "@/domain/types/enums";

export interface MatchSimulationInput {
  readonly fixture: Fixture;
  readonly homeClub: Club;
  readonly awayClub: Club;
  readonly homeSquad: readonly Player[];
  readonly awaySquad: readonly Player[];
  readonly climateZone: ClimateZone;
  readonly hemisphere: Hemisphere;
  readonly rng: SeededRng;
  readonly firstLegFixture?: Fixture;
}

export interface PlayerMatchDelta {
  readonly playerId: string;
  readonly minutesPlayed: number;
  readonly goals: number;
  readonly assists: number;
  readonly yellowCards: number;
  readonly redCards: number;
  readonly cleanSheet: boolean;
  readonly goalsConceded: number;
  readonly rating: number;
  readonly staminaLoss: number;
  readonly injuryUntil: string | null;
  readonly bestGoalScore: number;
}

export interface MatchSimulationOutput {
  readonly updatedFixture: Fixture;
  readonly matchLog: MatchLog;
  readonly weather: MatchWeatherSnapshot;
  readonly playerDeltas: readonly PlayerMatchDelta[];
  readonly homePitchWear: number;
}

function samplePoisson(lambda: number, rng: SeededRng): number {
  const L = Math.exp(-Math.max(0.1, lambda));
  let k = 0;
  let p = 1;
  do {
    k += 1;
    p *= rng.next();
  } while (p > L && k < 10);
  return k - 1;
}

function computeAttackRating(starters: readonly Player[], chemistry: number, pitchCondition: number): number {
  if (starters.length === 0) return 55;
  let ovrSum = 0;
  let physicalBonus = 0;
  let styleBonus = 0;
  let leaderBonus = 0;
  for (const p of starters) {
    ovrSum += p.overall;
    if (p.attributes.kind === "outfield") physicalBonus += p.attributes.physical * 0.02;
    if (p.playStyles.includes("clinical_finisher")) styleBonus += 0.65;
    if (p.playStyles.includes("finesse_shot")) styleBonus += 0.45;
    if (p.playStyles.includes("playmaker")) styleBonus += 0.55;
    if (p.playStyles.includes("dribbler")) styleBonus += 0.4;
    if (p.playStyles.includes("aerial_threat")) styleBonus += 0.35;
    if (p.playStyles.includes("dead_ball")) styleBonus += 0.35;
    if (p.playStyles.includes("speedster")) styleBonus += 0.4;
    if (p.playStyles.includes("leader")) leaderBonus += 0.35;
  }
  const avg = ovrSum / starters.length;
  const chemBonus = (chemistry - 50) * 0.08;
  const pitchPenalty = pitchCondition < 60 ? (60 - pitchCondition) * 0.05 : 0;
  return avg + chemBonus + physicalBonus * 0.08 + styleBonus + Math.min(1.05, leaderBonus) - pitchPenalty;
}

function computeDefenseBonus(starters: readonly Player[]): number {
  let bonus = 0;
  for (const p of starters) {
    if (p.playStyles.includes("ball_winner")) bonus += 0.07;
    if (p.playStyles.includes("sweeper_keeper") && p.primaryPosition === "GOL") bonus += 0.1;
    if (p.playStyles.includes("penalty_saver") && p.primaryPosition === "GOL") bonus += 0.05;
    if (p.playStyles.includes("leader")) bonus += 0.04;
  }
  return Math.min(0.32, bonus);
}

function pickScorer(starters: readonly Player[], rng: SeededRng): Player | null {
  const outfield = starters.filter((p) => p.primaryPosition !== "GOL");
  if (outfield.length === 0) return starters[0] ?? null;
  const weighted: Player[] = [];
  for (const p of outfield) {
    let weight =
      p.primaryPosition === "ATA" || p.primaryPosition === "SA"
        ? 5
        : p.primaryPosition === "PD" || p.primaryPosition === "PE" || p.primaryPosition === "MEI"
          ? 3
          : p.primaryPosition === "MC" || p.primaryPosition === "MD" || p.primaryPosition === "ME"
            ? 2
            : 1;
    if (p.playStyles.includes("clinical_finisher")) weight += 2;
    if (p.playStyles.includes("finesse_shot")) weight += 1;
    if (p.playStyles.includes("aerial_threat")) weight += 1;
    if (p.playStyles.includes("dead_ball")) weight += 1;
    if (p.playStyles.includes("speedster")) weight += 1;
    for (let i = 0; i < weight; i++) weighted.push(p);
  }
  return rng.pick(weighted);
}

function pickAssister(starters: readonly Player[], scorerId: string | null, rng: SeededRng): Player | null {
  const candidates = starters.filter((p) => p.id !== scorerId && p.primaryPosition !== "GOL");
  if (candidates.length === 0) return null;
  if (!rng.chance(0.72)) return null;
  const weighted: Player[] = [];
  for (const p of candidates) {
    let weight = p.primaryPosition === "MEI" || p.primaryPosition === "PD" || p.primaryPosition === "PE" ? 3 : 1;
    if (p.playStyles.includes("playmaker")) weight += 3;
    if (p.playStyles.includes("dribbler")) weight += 2;
    if (p.playStyles.includes("dead_ball")) weight += 2;
    if (p.playStyles.includes("speedster")) weight += 1;
    for (let i = 0; i < weight; i++) weighted.push(p);
  }
  return rng.pick(weighted);
}

function computeSetPieceBonus(club: Club, starters: readonly Player[]): number {
  const roles = resolveEffectiveRoles(club, starters);
  let bonus = 0;
  const fk = starters.find((p) => p.id === roles.freeKickTakerId);
  if (fk && fk.attributes.kind === "outfield") {
    if (fk.playStyles.includes("dead_ball")) bonus += 0.25;
    else if (fk.attributes.shooting >= 76 || fk.attributes.passing >= 76) bonus += 0.1;
  }
  const ck = starters.find((p) => p.id === roles.cornerTakerId);
  if (ck && ck.attributes.kind === "outfield") {
    if (ck.playStyles.includes("dead_ball") || ck.playStyles.includes("playmaker")) bonus += 0.2;
    else if (ck.attributes.passing >= 76) bonus += 0.08;
  }
  return bonus;
}

function resolveMatchStarters(
  club: Club,
  squad: readonly Player[],
  matchDate: string,
): Player[] {
  const nonYouth = squad.filter((p) => !p.isYouth);
  const available = nonYouth.filter(
    (p) => p.suspendedMatches <= 0 && (!p.injuredUntil || p.injuredUntil <= matchDate),
  );
  const availableById = new Map(available.map((p) => [p.id, p]));
  const chosen: Player[] = [];
  const chosenIds = new Set<string>();

  for (const id of club.tactics.starterIds) {
    if (chosen.length >= 11 || chosenIds.has(id)) continue;
    const player = availableById.get(id);
    if (!player) continue;
    chosen.push(player);
    chosenIds.add(player.id);
  }

  if (chosen.length < 11) {
    const remainingAvailable = available.filter((p) => !chosenIds.has(p.id));
    const fillers = selectBestStarters(remainingAvailable, club.tactics.formation, matchDate);
    for (const p of fillers) {
      if (chosen.length >= 11) break;
      if (chosenIds.has(p.id)) continue;
      chosen.push(p);
      chosenIds.add(p.id);
    }
  }

  if (chosen.length < 11) {
    for (const p of nonYouth) {
      if (chosen.length >= 11) break;
      if (chosenIds.has(p.id)) continue;
      chosen.push(p);
      chosenIds.add(p.id);
    }
  }

  return chosen;
}

export function simulateMatch(input: MatchSimulationInput): MatchSimulationOutput {
  const { fixture, homeClub, awayClub, homeSquad, awaySquad, climateZone, hemisphere, rng } = input;
  const { month } = parseIsoDate(fixture.matchDate);
  const weather = generateMatchWeather(climateZone, hemisphere, month, rng);

  const homeStarters = resolveMatchStarters(homeClub, homeSquad, fixture.matchDate);
  const awayStarters = resolveMatchStarters(awayClub, awaySquad, fixture.matchDate);
  const homeChem = calculateTeamChemistry(homeClub, homeStarters);
  const awayChem = calculateTeamChemistry(awayClub, awayStarters);

  const homePower =
    computeAttackRating(homeStarters, homeChem, homeClub.pitchCondition) +
    computeSetPieceBonus(homeClub, homeStarters);
  const awayPower =
    computeAttackRating(awayStarters, awayChem, homeClub.pitchCondition) +
    computeSetPieceBonus(awayClub, awayStarters);
  const homeDefBonus = computeDefenseBonus(homeStarters);
  const awayDefBonus = computeDefenseBonus(awayStarters);

  const mentalityShift = (m: Club["tactics"]["mentality"]): number =>
    m === "attacking" ? 0.14 : m === "defensive" ? -0.14 : 0;

  const markingDefShift = (mk: Club["tactics"]["markingStyle"]): number =>
    mk === "very_heavy" ? 0.14 : mk === "heavy" ? 0.06 : -0.05;

  const focusAttackBonus = (club: Club, starters: readonly Player[]): number => {
    const focus = club.tactics.attackFocus;
    if (!focus) return 0;
    const pool =
      focus === "wings"
        ? starters.filter((p) =>
            p.primaryPosition === "LD" ||
            p.primaryPosition === "LE" ||
            p.primaryPosition === "ALA" ||
            p.primaryPosition === "MD" ||
            p.primaryPosition === "ME" ||
            p.primaryPosition === "PD" ||
            p.primaryPosition === "PE",
          )
        : starters.filter((p) =>
            p.primaryPosition === "VOL" ||
            p.primaryPosition === "MC" ||
            p.primaryPosition === "MEI" ||
            p.primaryPosition === "SA" ||
            p.primaryPosition === "ATA",
          );
    if (pool.length === 0) return 0;
    const avg = pool.reduce((s, p) => s + p.overall, 0) / pool.length;
    return clamp((avg - 65) * 0.006, -0.05, 0.12);
  };

  const homeDiff = (homePower - awayPower) / 14;
  const weatherNoise =
    weather.modifiers.longShotBonus * 0.45 +
    weather.modifiers.gkErrorDelta * 0.5 +
    weather.modifiers.passAccuracyDelta * 0.3;

  const homeXg = clamp(
    1.38 +
      homeDiff +
      0.24 +
      mentalityShift(homeClub.tactics.mentality) +
      focusAttackBonus(homeClub, homeStarters) +
      weatherNoise -
      (awayDefBonus + markingDefShift(awayClub.tactics.markingStyle)),
    0.25,
    4.2,
  );
  const awayXg = clamp(
    1.08 -
      homeDiff +
      mentalityShift(awayClub.tactics.mentality) +
      focusAttackBonus(awayClub, awayStarters) +
      weatherNoise -
      (homeDefBonus + markingDefShift(homeClub.tactics.markingStyle)),
    0.2,
    3.8,
  );

  const homeGoals = samplePoisson(homeXg, rng);
  const awayGoals = samplePoisson(awayXg, rng);

  const events: MatchEvent[] = [];
  if (weather.type !== "clear" && weather.type !== "cloudy") {
    events.push({
      minute: 1,
      type: "weather_note",
      clubId: null,
      playerId: null,
      secondaryPlayerId: null,
      description: `Condição climática: ${WEATHER_LABELS_PT[weather.type]} (${weather.temperatureC}°C, vento ${weather.windKmh} km/h).`,
    });
  }

  const goalsByPlayer = new Map<string, number>();
  const assistsByPlayer = new Map<string, number>();
  const yellowsByPlayer = new Map<string, number>();
  const redsByPlayer = new Map<string, number>();
  const bestGoalByPlayer = new Map<string, number>();

  const setPieceRng = createSeededRng((rng.state ^ 0x27d4eb2d) >>> 0);

  const pickAerialTarget = (starters: readonly Player[], excludeId: string | null): Player | null => {
    const candidates = starters.filter((p) => p.id !== excludeId && p.primaryPosition !== "GOL");
    if (candidates.length === 0) return pickScorer(starters, setPieceRng);
    const weighted: Player[] = [];
    for (const p of candidates) {
      let weight = p.primaryPosition === "ATA" || p.primaryPosition === "ZAG" ? 4 : p.primaryPosition === "SA" ? 3 : 1;
      if (p.playStyles.includes("aerial_threat")) weight += 4;
      for (let i = 0; i < weight; i++) weighted.push(p);
    }
    return setPieceRng.pick(weighted);
  };

  const registerGoals = (count: number, club: Club, starters: readonly Player[]): void => {
    const roles = resolveEffectiveRoles(club, starters);
    const fkTaker = starters.find((p) => p.id === roles.freeKickTakerId) ?? null;
    const ckTaker = starters.find((p) => p.id === roles.cornerTakerId) ?? null;

    for (let i = 0; i < count; i++) {
      const minute = rng.int(1, 90);
      let scorer = pickScorer(starters, rng);
      let assister = pickAssister(starters, scorer?.id ?? null, rng);
      const setPieceRoll = setPieceRng.next();
      const isFreeKickGoal = Boolean(fkTaker && setPieceRoll < 0.15);
      const isCornerGoal = Boolean(ckTaker && !isFreeKickGoal && setPieceRoll < 0.29);

      if (isFreeKickGoal && fkTaker) {
        scorer = fkTaker;
        assister = null;
      } else if (isCornerGoal && ckTaker) {
        scorer = pickAerialTarget(starters, ckTaker.id) ?? scorer;
        assister = scorer && scorer.id !== ckTaker.id ? ckTaker : null;
      }

      const stylePuskasBonus =
        scorer && (scorer.playStyles.includes("finesse_shot") || scorer.playStyles.includes("dead_ball"))
          ? 0.9
          : 0;
      const freeKickBonus = isFreeKickGoal ? 1.1 : 0;
      const puskasScore = clamp(
        Number(
          (
            4 +
            rng.next() * 5.2 +
            weather.modifiers.longShotBonus * 4 +
            stylePuskasBonus +
            freeKickBonus
          ).toFixed(2),
        ),
        1,
        10,
      );
      if (scorer) {
        goalsByPlayer.set(scorer.id, (goalsByPlayer.get(scorer.id) ?? 0) + 1);
        const prev = bestGoalByPlayer.get(scorer.id) ?? 0;
        if (puskasScore > prev) bestGoalByPlayer.set(scorer.id, puskasScore);
      }
      if (assister) {
        assistsByPlayer.set(assister.id, (assistsByPlayer.get(assister.id) ?? 0) + 1);
      }

      const description = isFreeKickGoal
        ? `GOLAÇO DE FALTA do ${club.name}! ${scorer?.name ?? "Batedor"} acerta uma linda cobrança!`
        : isCornerGoal && assister
          ? `GOL DE ESCANTEIO do ${club.name}! ${assister.name} cobra na área e ${scorer?.name ?? "Atacante"} testa para o fundo da rede!`
          : assister
            ? `GOL do ${club.name}! ${scorer?.name ?? "Atacante"} marca com assistência de ${assister.name}.`
            : `GOL do ${club.name}! ${scorer?.name ?? "Atacante"} balança as redes!`;

      events.push({
        minute,
        type: "goal",
        clubId: club.id,
        playerId: scorer?.id ?? null,
        secondaryPlayerId: assister?.id ?? null,
        description,
        puskasScore,
      });
    }
  };

  registerGoals(homeGoals, homeClub, homeStarters);
  registerGoals(awayGoals, awayClub, awayStarters);

  const registerCards = (club: Club, starters: readonly Player[]): void => {
    const mk = club.tactics.markingStyle;
    const maxYellows = mk === "very_heavy" ? 4 : mk === "light" ? 2 : 3;
    const numYellows = rng.int(0, maxYellows);
    for (let i = 0; i < numYellows; i++) {
      const p = starters.length > 0 ? rng.pick(starters) : null;
      if (!p) continue;
      yellowsByPlayer.set(p.id, (yellowsByPlayer.get(p.id) ?? 0) + 1);
      events.push({
        minute: rng.int(8, 89),
        type: "yellow_card",
        clubId: club.id,
        playerId: p.id,
        secondaryPlayerId: null,
        description: `Cartão amarelo para ${p.name} (${club.name}).`,
      });
    }
    const redChance = mk === "very_heavy" ? 0.11 : mk === "light" ? 0.03 : 0.06;
    if (rng.chance(redChance) && starters.length > 0) {
      const p = rng.pick(starters);
      redsByPlayer.set(p.id, 1);
      events.push({
        minute: rng.int(25, 88),
        type: "red_card",
        clubId: club.id,
        playerId: p.id,
        secondaryPlayerId: null,
        description: `Cartão vermelho! ${p.name} (${club.name}) é expulso!`,
      });
    }
  };

  registerCards(homeClub, homeStarters);
  registerCards(awayClub, awayStarters);

  // Use a derived PRNG for flavor offside events so core match/season RNG stays stable.
  const offsideRng = createSeededRng((rng.state ^ 0x9e3779b9) >>> 0);
  const registerOffsides = (club: Club, starters: readonly Player[]): void => {
    const attackers = starters.filter(
      (p) =>
        p.primaryPosition === "ATA" ||
        p.primaryPosition === "SA" ||
        p.primaryPosition === "PD" ||
        p.primaryPosition === "PE",
    );
    const pool = attackers.length > 0 ? attackers : starters;
    const count = offsideRng.int(0, 2);
    for (let i = 0; i < count; i++) {
      const p = pool.length > 0 ? offsideRng.pick(pool) : null;
      if (!p) continue;
      events.push({
        minute: offsideRng.int(6, 88),
        type: "offside",
        clubId: club.id,
        playerId: p.id,
        secondaryPlayerId: null,
        description: `Impedimento marcado contra ${p.name} (${club.name}).`,
      });
    }
  };

  registerOffsides(homeClub, homeStarters);
  registerOffsides(awayClub, awayStarters);

  // Derived PRNG for official VAR interventions so core match/season RNG stays deterministic.
  const varRng = createSeededRng((rng.state ^ 0x517cc1b7) >>> 0);
  const pickTeamAndStarters = (): { club: Club; starters: readonly Player[] } =>
    varRng.chance(0.5)
      ? { club: homeClub, starters: homeStarters }
      : { club: awayClub, starters: awayStarters };

  // 1. Disallowed goal by VAR (~24% of matches) — does not alter final score or stats
  if (varRng.chance(0.24)) {
    const { club, starters } = pickTeamAndStarters();
    const candidate = pickScorer(starters, varRng);
    const reviewMin = varRng.int(10, 84);
    const reason = varRng.pick(["impedimento milimétrico", "falta no início da jogada", "toque de mão"]);
    events.push({
      minute: reviewMin,
      type: "var_review",
      clubId: club.id,
      playerId: candidate?.id ?? null,
      secondaryPlayerId: null,
      varDecision: "goal_disallowed",
      description: `CHAMANDO O VAR! Árbitro paralisa o jogo para revisar gol de ${candidate?.name ?? "atacante"} (${club.name}) por possível ${reason}!`,
    });
    events.push({
      minute: Math.min(89, reviewMin + 1),
      type: "var_goal_disallowed",
      clubId: club.id,
      playerId: candidate?.id ?? null,
      secondaryPlayerId: null,
      varDecision: "goal_disallowed",
      description: `DECISÃO DO VAR: GOL ANULADO! Após revisão no monitor, o gol de ${candidate?.name ?? "atacante"} (${club.name}) foi invalidado (${reason}).`,
    });
  }

  // 2. VAR penalty awarded (convert 1 real goal into VAR penalty or award a saved penalty)
  const goalEventIdx = events.findIndex((e) => e.type === "goal" && e.minute >= 5);
  if (goalEventIdx !== -1 && varRng.chance(0.22)) {
    const goalEv = events[goalEventIdx]!;
    const club = goalEv.clubId === homeClub.id ? homeClub : awayClub;
    const reviewMin = Math.max(2, goalEv.minute - 2);
    const awardMin = Math.max(3, goalEv.minute - 1);
    events[goalEventIdx] = {
      ...goalEv,
      description: `GOL DE PÊNALTI (VAR)! ${club.name} converte após marcação revisada no monitor!`,
      varDecision: "penalty_awarded",
    };
    events.push({
      minute: reviewMin,
      type: "var_review",
      clubId: club.id,
      playerId: goalEv.playerId,
      secondaryPlayerId: null,
      varDecision: "penalty_awarded",
      description: `CHAMANDO O VAR! Possível pênalti para o ${club.name} sendo revisado na cabine!`,
    });
    events.push({
      minute: awardMin,
      type: "var_penalty_awarded",
      clubId: club.id,
      playerId: goalEv.playerId,
      secondaryPlayerId: null,
      varDecision: "penalty_awarded",
      description: `DECISÃO DO VAR: PÊNALTI MARCADO para o ${club.name}!`,
    });
  } else if (varRng.chance(0.12)) {
    const { club, starters } = pickTeamAndStarters();
    const opp = club.id === homeClub.id ? awayClub : homeClub;
    const shooter = pickScorer(starters, varRng);
    const reviewMin = varRng.int(12, 82);
    events.push({
      minute: reviewMin,
      type: "var_review",
      clubId: club.id,
      playerId: shooter?.id ?? null,
      secondaryPlayerId: null,
      varDecision: "penalty_awarded",
      description: `CHAMANDO O VAR! Lance dentro da área do ${opp.name} sob revisão de vídeo!`,
    });
    events.push({
      minute: Math.min(88, reviewMin + 1),
      type: "var_penalty_awarded",
      clubId: club.id,
      playerId: shooter?.id ?? null,
      secondaryPlayerId: null,
      varDecision: "penalty_awarded",
      description: `DECISÃO DO VAR: PÊNALTI MARCADO a favor do ${club.name}!`,
    });
    events.push({
      minute: Math.min(89, reviewMin + 2),
      type: "penalty_saved",
      clubId: opp.id,
      playerId: shooter?.id ?? null,
      secondaryPlayerId: null,
      description: `DEFENDEU! Goleiro do ${opp.name} pega o pênalti marcado pelo VAR!`,
    });
  }

  // 3. VAR confirmation suspense on a real goal (~14% when there is a goal)
  const confirmGoal = events.find(
    (e) => e.type === "goal" && !e.varDecision && e.minute >= 4,
  );
  if (confirmGoal && varRng.chance(0.14)) {
    const club = confirmGoal.clubId === homeClub.id ? homeClub : awayClub;
    events.push({
      minute: confirmGoal.minute - 1,
      type: "var_review",
      clubId: club.id,
      playerId: confirmGoal.playerId,
      secondaryPlayerId: null,
      varDecision: "goal_confirmed",
      description: `VAR CHECANDO... Lance do gol do ${club.name} sendo analisado pelo árbitro de vídeo!`,
    });
  }

  // 4. VAR foul / card review (precede red cards or add a dangerous foul review)
  const redEv = events.find((e) => e.type === "red_card" && e.minute >= 3);
  if (redEv) {
    const club = redEv.clubId === homeClub.id ? homeClub : awayClub;
    events.push({
      minute: redEv.minute - 1,
      type: "var_review",
      clubId: club.id,
      playerId: redEv.playerId,
      secondaryPlayerId: null,
      varDecision: "foul_card",
      description: `CHAMANDO O VAR! Árbitro vai ao monitor revisar entrada violenta de jogador do ${club.name}!`,
    });
  } else if (varRng.chance(0.16)) {
    const { club, starters } = pickTeamAndStarters();
    const offender = starters.length > 0 ? varRng.pick(starters) : null;
    const reviewMin = varRng.int(14, 84);
    events.push({
      minute: reviewMin,
      type: "var_review",
      clubId: club.id,
      playerId: offender?.id ?? null,
      secondaryPlayerId: null,
      varDecision: "foul_card",
      description: `CHAMANDO O VAR! Possível falta grave cometida por ${offender?.name ?? "jogador"} (${club.name})!`,
    });
    events.push({
      minute: Math.min(89, reviewMin + 1),
      type: "var_foul_card",
      clubId: club.id,
      playerId: offender?.id ?? null,
      secondaryPlayerId: null,
      varDecision: "foul_card",
      description: `DECISÃO DO VAR: Falta perigosa confirmada e advertência para ${offender?.name ?? "jogador"} (${club.name})!`,
    });
  }

  // 5. Normal referee penalties (via derived PRNG) for teams without a VAR penalty
  const penRng = createSeededRng((rng.state ^ 0x85ebca6b) >>> 0);
  const registerStandardPenalties = (
    club: Club,
    opp: Club,
    starters: readonly Player[],
  ): void => {
    const alreadyHasVarPenalty = events.some(
      (e) => e.type === "var_penalty_awarded" && e.clubId === club.id,
    );
    if (alreadyHasVarPenalty) return;

    const candidateGoalIdx = events.findIndex(
      (e) =>
        e.type === "goal" &&
        e.clubId === club.id &&
        !e.varDecision &&
        e.minute >= 5,
    );
    if (candidateGoalIdx !== -1 && penRng.chance(0.22)) {
      const g = events[candidateGoalIdx]!;
      const awardMin = Math.max(2, g.minute - 1);
      events[candidateGoalIdx] = {
        ...g,
        secondaryPlayerId: null,
        description: `GOL DE PÊNALTI! Cobrança convertida para o ${club.name}!`,
      };
      events.push({
        minute: awardMin,
        type: "penalty_awarded",
        clubId: club.id,
        playerId: g.playerId,
        secondaryPlayerId: null,
        description: `PÊNALTI MARCADO para o ${club.name}! Falta dentro da área do ${opp.name}!`,
      });
    } else if (penRng.chance(0.1)) {
      const shooter = pickScorer(starters, penRng);
      const awardMin = penRng.int(12, 82);
      events.push({
        minute: awardMin,
        type: "penalty_awarded",
        clubId: club.id,
        playerId: shooter?.id ?? null,
        secondaryPlayerId: null,
        description: `PÊNALTI MARCADO para o ${club.name}! O árbitro aponta a marca da cal!`,
      });
      events.push({
        minute: Math.min(89, awardMin + 1),
        type: "penalty_saved",
        clubId: opp.id,
        playerId: shooter?.id ?? null,
        secondaryPlayerId: null,
        description: `DEFENDEU! Goleiro do ${opp.name} pega a cobrança de pênalti!`,
      });
    }
  };

  registerStandardPenalties(homeClub, awayClub, homeStarters);
  registerStandardPenalties(awayClub, homeClub, awayStarters);

  // Derived PRNG for rich Brasfoot-style play-by-play chances without changing scores or core RNG
  const chanceRng = createSeededRng((rng.state ^ 0xc2b2ae35) >>> 0);
  const usedMinutes = new Set(events.map((e) => e.minute));
  const homeRoles = resolveEffectiveRoles(homeClub, homeStarters);
  const awayRoles = resolveEffectiveRoles(awayClub, awayStarters);
  const pickDefender = (starters: readonly Player[]): Player | null => {
    const defs = starters.filter(
      (p) =>
        p.primaryPosition === "ZAG" ||
        p.primaryPosition === "LD" ||
        p.primaryPosition === "LE" ||
        p.primaryPosition === "ALA" ||
        p.primaryPosition === "VOL",
    );
    const pool = defs.length > 0 ? defs : starters.filter((p) => p.primaryPosition !== "GOL");
    return pool.length > 0 ? chanceRng.pick(pool) : (starters[0] ?? null);
  };
  const chanceCount = chanceRng.int(13, 19);
  for (let i = 0; i < chanceCount; i++) {
    let min = chanceRng.int(3, 89);
    for (let tries = 0; tries < 8 && usedMinutes.has(min); tries++) {
      min = chanceRng.int(3, 89);
    }
    usedMinutes.add(min);
    const isHomeAttack = chanceRng.chance(clamp(homePower / Math.max(1, homePower + awayPower), 0.35, 0.65));
    const attClub = isHomeAttack ? homeClub : awayClub;
    const defClub = isHomeAttack ? awayClub : homeClub;
    const attStarters = isHomeAttack ? homeStarters : awayStarters;
    const defStarters = isHomeAttack ? awayStarters : homeStarters;
    const attRoles = isHomeAttack ? homeRoles : awayRoles;
    const shooter = pickScorer(attStarters, chanceRng) ?? attStarters[0];
    const oppGk = defStarters.find((p) => p.primaryPosition === "GOL") ?? defStarters[0];
    const defender = pickDefender(defStarters);
    if (!shooter) continue;

    const fkTaker = attStarters.find((p) => p.id === attRoles.freeKickTakerId) ?? shooter;
    const cornerTaker = attStarters.find((p) => p.id === attRoles.cornerTakerId) ?? shooter;
    const kind = chanceRng.int(0, 13);
    let description: string;
    if (kind === 0) {
      description = `Defesaça de ${oppGk?.name ?? "goleiro"}! ${shooter.name} (${attClub.name}) finalizou cara a cara, mas o goleiro salvou!`;
    } else if (kind === 1) {
      description = `NA TRAVE! ${shooter.name} (${attClub.name}) solta uma bomba de fora da área e carimba o travessão!`;
    } else if (kind === 2) {
      description = `${shooter.name} (${attClub.name}) chutou pra fora (raspou a trave)! Quase sai o gol!`;
    } else if (kind === 3) {
      description = `${shooter.name} (${attClub.name}) pegou mal na bola e isolou por cima do gol!`;
    } else if (kind === 4) {
      description = `O ${attClub.name} perdeu a bola no meio-campo após pressão do ${defClub.name}!`;
    } else if (kind === 5) {
      description = `Desarme limpo! ${defender?.name ?? "Zagueiro"} (${defClub.name}) desarma ${shooter.name} na entrada da área.`;
    } else if (kind === 6) {
      description = `Passe errado! O ${attClub.name} erra na saída de bola e entrega a posse para o ${defClub.name}.`;
    } else if (kind === 7) {
      description = `Chute travado! ${shooter.name} (${attClub.name}) bate firme, mas a zaga do ${defClub.name} bloqueia!`;
    } else if (kind === 8) {
      description = `Falta perigosa! ${fkTaker.name} (${attClub.name}) cobra com efeito e a bola passa raspando a trave.`;
    } else if (kind === 9) {
      description = `Escanteio cobrado por ${cornerTaker.name}: ${shooter.name} (${attClub.name}) sobe no segundo andar e testa com perigo!`;
    } else if (kind === 10) {
      description = `Contra-ataque veloz do ${attClub.name}! ${shooter.name} invade a área, mas a zaga do ${defClub.name} trava na hora H.`;
    } else if (kind === 11) {
      description = `Cruzamento na área! ${shooter.name} (${attClub.name}) cabeceia livre, mas manda pra fora.`;
    } else if (kind === 12) {
      description = `${shooter.name} (${attClub.name}) arrisca de longe, mas ${oppGk?.name ?? "o goleiro"} encaixa com tranquilidade.`;
    } else {
      description = `O ${defClub.name} rouba a bola no campo defensivo e sai em velocidade pela lateral.`;
    }
    events.push({
      minute: min,
      type: "big_chance",
      clubId: attClub.id,
      playerId: shooter.id,
      secondaryPlayerId: oppGk?.id ?? null,
      description,
    });
  }

  const eventOrder = (type: MatchEvent["type"]): number => {
    if (type === "weather_note") return 0;
    if (type === "var_review") return 1;
    if (
      type === "var_goal_disallowed" ||
      type === "var_penalty_awarded" ||
      type === "var_foul_card" ||
      type === "penalty_awarded"
    ) {
      return 2;
    }
    return 3;
  };
  events.sort((a, b) => a.minute - b.minute || eventOrder(a.type) - eventOrder(b.type));

  const homePossession = clamp(Math.round(50 + (homePower - awayPower) * 1.4 + rng.int(-5, 5)), 30, 70);
  const homeShots = Math.max(homeGoals + 2, Math.round(homeXg * 6 + rng.int(1, 5)));
  const awayShots = Math.max(awayGoals + 2, Math.round(awayXg * 6 + rng.int(1, 5)));

  const tier = homeClub.ticketPriceTier ?? "normal";
  const attMult = tier === "low" ? 1.16 : tier === "high" ? 0.86 : tier === "final" ? 0.94 : 1;
  const priceMult = tier === "low" ? 0.78 : tier === "high" ? 1.28 : tier === "final" ? 1.45 : 1;
  const baseFinances = calculateHomeMatchStadiumFinances(homeClub, 0, 0, 0);
  const occupancy = clamp(
    (0.42 + homeClub.reputation / 210 + (weather.type === "heavy_rain" ? -0.14 : 0)) *
      attMult *
      baseFinances.occupancyMultiplier,
    0.16,
    0.99,
  );
  const attendance = Math.round(baseFinances.effectiveCapacity * occupancy);
  const ticketPrice = Math.max(
    20,
    Math.round((25 + homeClub.reputation * 0.95) * priceMult * baseFinances.ticketMultiplier),
  );
  const baseGateRevenue = attendance * ticketPrice;
  const stadiumFinances = calculateHomeMatchStadiumFinances(
    homeClub,
    attendance,
    baseGateRevenue,
    ticketPrice,
  );
  const gateRevenue = stadiumFinances.netMatchRevenue;

  const ratings: Record<string, number> = {};
  const playerDeltas: PlayerMatchDelta[] = [];

  const recordTeamDeltas = (
    club: Club,
    starters: readonly Player[],
    goalsFor: number,
    goalsAgainst: number,
  ): void => {
    const won = goalsFor > goalsAgainst;
    const drew = goalsFor === goalsAgainst;
    const resultDelta = won ? 0.5 : drew ? 0 : -0.4;
    const injuryRisk = homeClub.pitchCondition < 55 ? 0.032 : 0.012;
    const markingDrainMult =
      club.tactics.markingStyle === "very_heavy"
        ? 1.15
        : club.tactics.markingStyle === "light"
          ? 0.92
          : 1;

    for (const p of starters) {
      const goals = goalsByPlayer.get(p.id) ?? 0;
      const assists = assistsByPlayer.get(p.id) ?? 0;
      const yellowCards = yellowsByPlayer.get(p.id) ?? 0;
      const redCards = redsByPlayer.get(p.id) ?? 0;
      const cleanSheet = p.primaryPosition === "GOL" && goalsAgainst === 0;
      const rating = clamp(
        Number(
          (
            6.3 +
            resultDelta +
            goals * 1.15 +
            assists * 0.7 +
            (cleanSheet ? 0.9 : 0) -
            yellowCards * 0.25 -
            redCards * 1.4 +
            (rng.next() - 0.5) * 0.8
          ).toFixed(2),
        ),
        3.5,
        10,
      );
      ratings[p.id] = rating;
      const engineFactor = p.playStyles.includes("engine") ? 0.75 : 1;
      const staminaLoss = Math.round(
        rng.int(8, 16) *
          weather.modifiers.staminaDrainMultiplier *
          engineFactor *
          markingDrainMult,
      );
      const injured = rng.chance(injuryRisk);
      const injuryUntil = injured ? addDays(fixture.matchDate, rng.int(7, 35)) : null;

      if (injured) {
        events.push({
          minute: rng.int(15, 85),
          type: "injury",
          clubId: p.clubId,
          playerId: p.id,
          secondaryPlayerId: null,
          description: `${p.name} sentiu lesão e precisou deixar o gramado.`,
        });
      }

      playerDeltas.push({
        playerId: p.id,
        minutesPlayed: redCards > 0 ? rng.int(35, 78) : 90,
        goals,
        assists,
        yellowCards,
        redCards,
        cleanSheet,
        goalsConceded: p.primaryPosition === "GOL" ? goalsAgainst : 0,
        rating,
        staminaLoss,
        injuryUntil,
        bestGoalScore: bestGoalByPlayer.get(p.id) ?? 0,
      });
    }
  };

  recordTeamDeltas(homeClub, homeStarters, homeGoals, awayGoals);
  recordTeamDeltas(awayClub, awayStarters, awayGoals, homeGoals);

  const rawHomePitchWear =
    weather.type === "heavy_rain" ? 7 : weather.type === "snow" ? 6 : weather.type === "rain" ? 4 : 2;
  const homePitchWear = Math.max(
    0,
    Math.round(rawHomePitchWear * stadiumFinances.pitchWearMultiplier),
  );

  let penaltyHomeGoals: number | null = null;
  let penaltyAwayGoals: number | null = null;
  let extraTimeHomeGoals: number | null = null;
  let extraTimeAwayGoals: number | null = null;

  if (isKnockoutStage(fixture.stage)) {
    const koRule = fixture.knockoutRule;
    const isFirstLegOfTwo = koRule?.legs === 2 && fixture.leg === 1;
    const isSecondLegOfTwo = koRule?.legs === 2 && fixture.leg === 2 && input.firstLegFixture !== undefined;

    if (!isFirstLegOfTwo) {
      let aggHome = homeGoals;
      let aggAway = awayGoals;
      if (isSecondLegOfTwo && input.firstLegFixture) {
        aggHome += input.firstLegFixture.awayGoals ?? 0;
        aggAway += input.firstLegFixture.homeGoals ?? 0;
      }

      if (aggHome === aggAway) {
        const tieBreaker = koRule?.tieBreaker ?? "penalties";
        if (tieBreaker === "campaign_advantage" && koRule?.advantagedClubId) {
          const advClub = koRule.advantagedClubId === homeClub.id ? homeClub : awayClub;
          events.push({
            minute: 90,
            type: "big_chance",
            clubId: advClub.id,
            playerId: null,
            secondaryPlayerId: null,
            description: `Fim de jogo! Empate no placar (${aggHome} x ${aggAway}). ${advClub.name} avança pela vantagem de melhor campanha!`,
          });
        } else {
          if (koRule?.extraTime || tieBreaker === "extra_time_then_penalties") {
            const etH = samplePoisson(homeXg * 0.33, rng);
            const etA = samplePoisson(awayXg * 0.33, rng);
            extraTimeHomeGoals = etH;
            extraTimeAwayGoals = etA;
            aggHome += etH;
            aggAway += etA;
            events.push({
              minute: 120,
              type: "big_chance",
              clubId: null,
              playerId: null,
              secondaryPlayerId: null,
              description: `Prorrogação encerrada: ${homeClub.name} ${etH} x ${etA} ${awayClub.name} (agregado ${aggHome} x ${aggAway}).`,
            });
          }

          if (aggHome === aggAway) {
            const shootout = resolvePenaltyShootout(homeClub, awayClub, homeStarters, awayStarters, rng);
            penaltyHomeGoals = shootout.homePenalties;
            penaltyAwayGoals = shootout.awayPenalties;
            events.push(shootout.event);
          }
        }
      }
    }
  }

  return {
    updatedFixture: {
      ...fixture,
      homeGoals,
      awayGoals,
      penaltyHomeGoals,
      penaltyAwayGoals,
      extraTimeHomeGoals,
      extraTimeAwayGoals,
      weather,
      status: "played",
    },
    matchLog: {
      id: rng.uuid(),
      fixtureId: fixture.id,
      homeXg: Number(homeXg.toFixed(2)),
      awayXg: Number(awayXg.toFixed(2)),
      homePossession,
      homeShots,
      awayShots,
      events,
      playerRatings: ratings,
      attendance,
      gateRevenue,
    },
    weather,
    playerDeltas,
    homePitchWear,
  };
}

