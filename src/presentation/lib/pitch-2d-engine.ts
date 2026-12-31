import type { Club } from "@/domain/entities/club";
import type { MatchEvent } from "@/domain/entities/fixture";
import type { Player } from "@/domain/entities/player";
import type { TacticalFormation } from "@/domain/types/enums";

export const PITCH_WIDTH = 760;
export const PITCH_HEIGHT = 380;
export const PITCH_PAD_X = 28;
export const PITCH_PAD_Y = 20;
export const GOAL_HALF_HEIGHT = 42;

export type PitchSide = "home" | "away";
export type PitchRole = "gk" | "def" | "mid" | "att";
export type PitchBallState =
  | "dribble"
  | "pass"
  | "shot"
  | "kickoff"
  | "penalty"
  | "var_pause";

export interface PitchPlayer {
  readonly id: string;
  readonly name: string;
  readonly shortName: string;
  readonly number: number;
  readonly team: PitchSide;
  readonly role: PitchRole;
  readonly baseX: number; // normalized 0..1 for home attacking right
  readonly baseY: number; // normalized 0..1
  x: number;
  y: number;
  vx: number;
  vy: number;
}

export interface PitchBall {
  x: number;
  y: number;
  z: number; // elevation for lobbed passes/shots (0..1)
  state: PitchBallState;
  ownerId: string | null;
  fromId: string | null;
  targetId: string | null;
  startX: number;
  startY: number;
  targetX: number;
  targetY: number;
  progress: number;
  durationSec: number;
  isGoalShot: boolean;
  goalScoredTeam: PitchSide | null;
}

export interface PitchBanner {
  readonly text: string;
  readonly tone: "goal" | "var" | "penalty" | "card" | "offside" | "info";
  ttlSec: number;
}

export interface PitchSimState {
  players: PitchPlayer[];
  ball: PitchBall;
  possessionTeam: PitchSide;
  lastMinute: number;
  handledEventKeys: Set<string>;
  buildupEventKeys: Set<string>;
  activeBanner: PitchBanner | null;
  netShakeSide: "left" | "right" | null;
  netShakeTtl: number;
  possessionTimer: number;
  kickoffResetTtl: number;
  varPauseTtl: number;
  penaltyLaunchTtl: number;
  rngSeed: number;
  homePossessionRatio: number;
  trail: Array<{ x: number; y: number }>;
}

interface CoordSpec {
  readonly x: number;
  readonly y: number;
  readonly role: PitchRole;
}

const FORMATION_COORDS: Readonly<Record<string, readonly CoordSpec[]>> = {
  "4-4-2": [
    { x: 0.05, y: 0.5, role: "gk" },
    { x: 0.19, y: 0.17, role: "def" },
    { x: 0.17, y: 0.39, role: "def" },
    { x: 0.17, y: 0.61, role: "def" },
    { x: 0.19, y: 0.83, role: "def" },
    { x: 0.38, y: 0.18, role: "mid" },
    { x: 0.35, y: 0.4, role: "mid" },
    { x: 0.35, y: 0.6, role: "mid" },
    { x: 0.38, y: 0.82, role: "mid" },
    { x: 0.56, y: 0.36, role: "att" },
    { x: 0.56, y: 0.64, role: "att" },
  ],
  "4-3-3": [
    { x: 0.05, y: 0.5, role: "gk" },
    { x: 0.19, y: 0.16, role: "def" },
    { x: 0.16, y: 0.39, role: "def" },
    { x: 0.16, y: 0.61, role: "def" },
    { x: 0.19, y: 0.84, role: "def" },
    { x: 0.36, y: 0.27, role: "mid" },
    { x: 0.33, y: 0.5, role: "mid" },
    { x: 0.36, y: 0.73, role: "mid" },
    { x: 0.56, y: 0.18, role: "att" },
    { x: 0.6, y: 0.5, role: "att" },
    { x: 0.56, y: 0.82, role: "att" },
  ],
  "3-5-2": [
    { x: 0.05, y: 0.5, role: "gk" },
    { x: 0.18, y: 0.28, role: "def" },
    { x: 0.16, y: 0.5, role: "def" },
    { x: 0.18, y: 0.72, role: "def" },
    { x: 0.36, y: 0.12, role: "mid" },
    { x: 0.33, y: 0.33, role: "mid" },
    { x: 0.31, y: 0.5, role: "mid" },
    { x: 0.33, y: 0.67, role: "mid" },
    { x: 0.36, y: 0.88, role: "mid" },
    { x: 0.56, y: 0.37, role: "att" },
    { x: 0.56, y: 0.63, role: "att" },
  ],
  "4-2-3-1": [
    { x: 0.05, y: 0.5, role: "gk" },
    { x: 0.19, y: 0.16, role: "def" },
    { x: 0.16, y: 0.39, role: "def" },
    { x: 0.16, y: 0.61, role: "def" },
    { x: 0.19, y: 0.84, role: "def" },
    { x: 0.31, y: 0.36, role: "mid" },
    { x: 0.31, y: 0.64, role: "mid" },
    { x: 0.45, y: 0.2, role: "mid" },
    { x: 0.46, y: 0.5, role: "mid" },
    { x: 0.45, y: 0.8, role: "mid" },
    { x: 0.6, y: 0.5, role: "att" },
  ],
  "5-3-2": [
    { x: 0.05, y: 0.5, role: "gk" },
    { x: 0.2, y: 0.14, role: "def" },
    { x: 0.16, y: 0.32, role: "def" },
    { x: 0.15, y: 0.5, role: "def" },
    { x: 0.16, y: 0.68, role: "def" },
    { x: 0.2, y: 0.86, role: "def" },
    { x: 0.37, y: 0.28, role: "mid" },
    { x: 0.35, y: 0.5, role: "mid" },
    { x: 0.37, y: 0.72, role: "mid" },
    { x: 0.57, y: 0.38, role: "att" },
    { x: 0.57, y: 0.62, role: "att" },
  ],
  "4-1-4-1": [
    { x: 0.05, y: 0.5, role: "gk" },
    { x: 0.19, y: 0.16, role: "def" },
    { x: 0.16, y: 0.39, role: "def" },
    { x: 0.16, y: 0.61, role: "def" },
    { x: 0.19, y: 0.84, role: "def" },
    { x: 0.29, y: 0.5, role: "mid" },
    { x: 0.43, y: 0.16, role: "mid" },
    { x: 0.41, y: 0.39, role: "mid" },
    { x: 0.41, y: 0.61, role: "mid" },
    { x: 0.43, y: 0.84, role: "mid" },
    { x: 0.6, y: 0.5, role: "att" },
  ],
};

function nextRand(state: PitchSimState): number {
  let x = state.rngSeed | 0;
  x ^= x << 13;
  x ^= x >>> 17;
  x ^= x << 5;
  state.rngSeed = x >>> 0;
  return state.rngSeed / 4294967296;
}

function clampVal(v: number, min: number, max: number): number {
  return Math.max(min, Math.min(max, v));
}

function toShortName(fullName: string): string {
  const parts = fullName.trim().split(/\s+/);
  if (parts.length === 1) return parts[0]!.slice(0, 11);
  return (parts[parts.length - 1] ?? parts[0]!).slice(0, 11);
}

function fieldX(normX: number): number {
  return PITCH_PAD_X + normX * (PITCH_WIDTH - PITCH_PAD_X * 2);
}

function fieldY(normY: number): number {
  return PITCH_PAD_Y + normY * (PITCH_HEIGHT - PITCH_PAD_Y * 2);
}

export function getFormationCoords(
  formation: TacticalFormation | string,
  side: PitchSide,
): readonly CoordSpec[] {
  const template = FORMATION_COORDS[formation] ?? FORMATION_COORDS["4-4-2"]!;
  if (side === "home") return template;
  return template.map((c) => ({ x: 1 - c.x, y: 1 - c.y, role: c.role }));
}

function buildTeamPlayers(
  club: Club,
  starters: readonly Player[],
  side: PitchSide,
): PitchPlayer[] {
  const coords = getFormationCoords(club.tactics.formation, side);
  const sorted = [...starters].sort((a, b) => {
    const rank = (pos: string): number => {
      if (pos === "GOL") return 0;
      if (pos === "ZAG" || pos === "LD" || pos === "LE" || pos === "ALA") return 1;
      if (pos === "VOL" || pos === "MC" || pos === "MEI" || pos === "MD" || pos === "ME") return 2;
      return 3;
    };
    return rank(a.primaryPosition) - rank(b.primaryPosition);
  });

  return coords.map((coord, idx) => {
    const p = sorted[idx];
    const name = p?.name ?? `${club.name.slice(0, 3).toUpperCase()} ${idx + 1}`;
    return {
      id: p?.id ?? `${side}-slot-${idx + 1}`,
      name,
      shortName: toShortName(name),
      number: idx + 1,
      team: side,
      role: coord.role,
      baseX: coord.x,
      baseY: coord.y,
      x: fieldX(coord.x),
      y: fieldY(coord.y),
      vx: 0,
      vy: 0,
    };
  });
}

function dist(ax: number, ay: number, bx: number, by: number): number {
  return Math.hypot(bx - ax, by - ay);
}

function getGoalCenter(side: PitchSide): { x: number; y: number } {
  return {
    x: side === "home" ? PITCH_WIDTH - PITCH_PAD_X : PITCH_PAD_X,
    y: PITCH_HEIGHT / 2,
  };
}

function findPlayer(state: PitchSimState, id: string | null): PitchPlayer | undefined {
  if (!id) return undefined;
  return state.players.find((p) => p.id === id);
}

function pickTeamPlayer(
  state: PitchSimState,
  team: PitchSide,
  preferredId?: string | null,
  preferredRole?: PitchRole,
): PitchPlayer {
  const byId = preferredId
    ? state.players.find((p) => p.team === team && p.id === preferredId)
    : undefined;
  if (byId) return byId;
  const outfield = state.players.filter((p) => p.team === team && p.role !== "gk");
  if (preferredRole) {
    const byRole = outfield.filter((p) => p.role === preferredRole);
    if (byRole.length > 0) {
      return byRole[Math.floor(nextRand(state) * byRole.length)]!;
    }
  }
  return outfield[Math.floor(nextRand(state) * outfield.length)] ?? state.players[0]!;
}

export function resetPlayersToKickoff(state: PitchSimState, team: PitchSide): void {
  for (const p of state.players) {
    const shiftedX =
      p.team === "home"
        ? Math.min(0.47, p.baseX * 0.85)
        : Math.max(0.53, 1 - (1 - p.baseX) * 0.85);
    p.x = fieldX(p.role === "gk" ? p.baseX : shiftedX);
    p.y = fieldY(p.baseY);
    p.vx = 0;
    p.vy = 0;
  }
  const striker = pickTeamPlayer(state, team, null, "att");
  striker.x = PITCH_WIDTH / 2 + (team === "home" ? -8 : 8);
  striker.y = PITCH_HEIGHT / 2;

  state.possessionTeam = team;
  state.ball = {
    x: PITCH_WIDTH / 2,
    y: PITCH_HEIGHT / 2,
    z: 0,
    state: "kickoff",
    ownerId: striker.id,
    fromId: null,
    targetId: null,
    startX: PITCH_WIDTH / 2,
    startY: PITCH_HEIGHT / 2,
    targetX: PITCH_WIDTH / 2,
    targetY: PITCH_HEIGHT / 2,
    progress: 0,
    durationSec: 0.45,
    isGoalShot: false,
    goalScoredTeam: null,
  };
  state.possessionTimer = 0.45;
  state.trail = [];
}

export function createPitchSimState(params: {
  readonly homeClub: Club;
  readonly awayClub: Club;
  readonly homeStarters: readonly Player[];
  readonly awayStarters: readonly Player[];
  readonly homePossession: number;
  readonly seed?: number;
}): PitchSimState {
  const players = [
    ...buildTeamPlayers(params.homeClub, params.homeStarters, "home"),
    ...buildTeamPlayers(params.awayClub, params.awayStarters, "away"),
  ];
  const state: PitchSimState = {
    players,
    ball: {
      x: PITCH_WIDTH / 2,
      y: PITCH_HEIGHT / 2,
      z: 0,
      state: "kickoff",
      ownerId: null,
      fromId: null,
      targetId: null,
      startX: PITCH_WIDTH / 2,
      startY: PITCH_HEIGHT / 2,
      targetX: PITCH_WIDTH / 2,
      targetY: PITCH_HEIGHT / 2,
      progress: 0,
      durationSec: 0.4,
      isGoalShot: false,
      goalScoredTeam: null,
    },
    possessionTeam: "home",
    lastMinute: 0,
    handledEventKeys: new Set(),
    buildupEventKeys: new Set(),
    activeBanner: null,
    netShakeSide: null,
    netShakeTtl: 0,
    possessionTimer: 0.4,
    kickoffResetTtl: 0,
    varPauseTtl: 0,
    penaltyLaunchTtl: 0,
    rngSeed: params.seed ?? 20261231,
    homePossessionRatio: clampVal(params.homePossession / 100, 0.3, 0.7),
    trail: [],
  };
  resetPlayersToKickoff(state, "home");
  return state;
}

function startPass(state: PitchSimState, from: PitchPlayer, to: PitchPlayer): void {
  const d = dist(from.x, from.y, to.x, to.y);
  const speedPxPerSec = 265;
  state.ball = {
    x: from.x,
    y: from.y,
    z: 0,
    state: "pass",
    ownerId: null,
    fromId: from.id,
    targetId: to.id,
    startX: from.x,
    startY: from.y,
    targetX: to.x,
    targetY: to.y,
    progress: 0,
    durationSec: clampVal(d / speedPxPerSec, 0.28, 0.9),
    isGoalShot: false,
    goalScoredTeam: null,
  };
  state.possessionTeam = from.team;
  state.possessionTimer = 0;
}

function startShot(
  state: PitchSimState,
  shooter: PitchPlayer,
  isGoalShot: boolean,
): void {
  const goal = getGoalCenter(shooter.team);
  const cornerOffset = (nextRand(state) > 0.5 ? 1 : -1) * (isGoalShot ? 24 : 14 + nextRand(state) * 20);
  const targetX = goal.x + (shooter.team === "home" ? 8 : -8);
  const targetY = goal.y + cornerOffset;
  const d = dist(shooter.x, shooter.y, targetX, targetY);

  state.ball = {
    x: shooter.x,
    y: shooter.y,
    z: 0.1,
    state: "shot",
    ownerId: null,
    fromId: shooter.id,
    targetId: null,
    startX: shooter.x,
    startY: shooter.y,
    targetX,
    targetY,
    progress: 0,
    durationSec: clampVal(d / 430, 0.32, 0.68),
    isGoalShot,
    goalScoredTeam: isGoalShot ? shooter.team : null,
  };
  state.possessionTeam = shooter.team;
  state.possessionTimer = 0;
}

function chooseNextPassTarget(state: PitchSimState, carrier: PitchPlayer): PitchPlayer {
  const mates = state.players.filter(
    (p) => p.team === carrier.team && p.id !== carrier.id,
  );
  const dir = carrier.team === "home" ? 1 : -1;

  let best = mates[0]!;
  let bestScore = -9999;

  for (const mate of mates) {
    if (mate.role === "gk" && nextRand(state) > 0.12) continue;
    const d = dist(carrier.x, carrier.y, mate.x, mate.y);
    if (d < 34 || d > 290) continue;

    // Reward open forward passing lanes
    const forwardGain = (mate.x - carrier.x) * dir * 0.48;
    let nearestOppDist = 999;
    for (const opp of state.players) {
      if (opp.team === carrier.team) continue;
      const od = dist(mate.x, mate.y, opp.x, opp.y);
      if (od < nearestOppDist) nearestOppDist = od;
    }
    const openness = Math.min(80, nearestOppDist) * 0.9;
    const distancePenalty = Math.abs(d - 125) * 0.35;
    const noise = nextRand(state) * 52;
    const score = forwardGain + openness - distancePenalty + noise;

    if (score > bestScore) {
      bestScore = score;
      best = mate;
    }
  }
  return best;
}

function handleMatchEvents(
  state: PitchSimState,
  minute: number,
  events: readonly MatchEvent[],
  homeClubId: string,
  awayClubId: string,
): void {
  // 1. Pre-goal buildup 1-2 minutes ahead so goals NEVER cut out of nowhere
  for (let i = 0; i < events.length; i++) {
    const ev = events[i]!;
    if (ev.type !== "goal") continue;
    const key = `buildup:${i}:${ev.minute}`;
    if (state.buildupEventKeys.has(key)) continue;
    if (ev.minute - minute >= 1 && ev.minute - minute <= 2) {
      state.buildupEventKeys.add(key);
      const side: PitchSide = ev.clubId === awayClubId ? "away" : "home";
      const scorer = pickTeamPlayer(state, side, ev.playerId, "att");
      const mid = pickTeamPlayer(state, side, ev.secondaryPlayerId, "mid");
      if (mid.id !== scorer.id) {
        // Bring midfield creator & scorer into attacking third smoothly
        state.possessionTeam = side;
        state.ball.state = "pass";
        startPass(state, mid, scorer);
      }
    }
  }

  // 2. Active events matching current minute
  for (let i = 0; i < events.length; i++) {
    const ev = events[i]!;
    if (ev.minute > minute) continue;
    const key = `${i}:${ev.minute}:${ev.type}`;
    if (state.handledEventKeys.has(key)) continue;
    state.handledEventKeys.add(key);

    // Avoid replaying stale historical events if user jumps with Fast Forward
    if (minute - ev.minute > 2) continue;

    const side: PitchSide =
      ev.clubId === awayClubId
        ? "away"
        : ev.clubId === homeClubId
          ? "home"
          : state.possessionTeam;

    if (ev.type === "goal") {
      const scorer = pickTeamPlayer(state, side, ev.playerId, "att");
      // Move shooter smoothly near the box only if very far away
      const targetBoxX = side === "home" ? fieldX(0.79) : fieldX(0.21);
      if ((side === "home" && scorer.x < fieldX(0.65)) || (side === "away" && scorer.x > fieldX(0.35))) {
        scorer.x = targetBoxX;
      }
      scorer.y = clampVal(scorer.y, fieldY(0.28), fieldY(0.72));
      startShot(state, scorer, true);
      state.activeBanner = {
        text: `GOL! ${scorer.shortName}`,
        tone: "goal",
        ttlSec: 2.2,
      };
      return;
    }

    if (ev.type === "var_review") {
      state.ball.state = "var_pause";
      state.varPauseTtl = 1.6;
      state.activeBanner = { text: "VAR em revisão...", tone: "var", ttlSec: 1.8 };
      return;
    }

    if (ev.type === "var_goal_disallowed") {
      state.ball.state = "var_pause";
      state.varPauseTtl = 1.5;
      state.activeBanner = { text: "VAR: Gol Anulado!", tone: "var", ttlSec: 2.0 };
      state.possessionTeam = side === "home" ? "away" : "home";
      return;
    }

    if (ev.type === "var_penalty_awarded" || ev.type === "penalty_shootout") {
      const taker = pickTeamPlayer(state, side, ev.playerId, "att");
      const spotX = side === "home" ? fieldX(0.865) : fieldX(0.135);
      const spotY = PITCH_HEIGHT / 2;
      taker.x = spotX + (side === "home" ? -18 : 18);
      taker.y = spotY;
      state.possessionTeam = side;
      state.ball = {
        x: spotX,
        y: spotY,
        z: 0,
        state: "penalty",
        ownerId: taker.id,
        fromId: taker.id,
        targetId: null,
        startX: spotX,
        startY: spotY,
        targetX: spotX,
        targetY: spotY,
        progress: 0,
        durationSec: 0.9,
        isGoalShot: false,
        goalScoredTeam: null,
      };
      state.penaltyLaunchTtl = 0.85;
      state.activeBanner = { text: "PÊNALTI!", tone: "penalty", ttlSec: 1.8 };
      return;
    }

    if (ev.type === "offside") {
      const defending: PitchSide = side === "home" ? "away" : "home";
      const defender = pickTeamPlayer(state, defending, null, "def");
      state.possessionTeam = defending;
      state.ball.state = "dribble";
      state.ball.ownerId = defender.id;
      state.ball.x = defender.x;
      state.ball.y = defender.y;
      state.activeBanner = { text: "Impedimento!", tone: "offside", ttlSec: 1.2 };
      return;
    }

    if (ev.type === "yellow_card" || ev.type === "red_card" || ev.type === "var_foul_card") {
      const defending: PitchSide = side === "home" ? "away" : "home";
      const taker = pickTeamPlayer(state, defending, null, "mid");
      state.possessionTeam = defending;
      state.ball.state = "dribble";
      state.ball.ownerId = taker.id;
      state.ball.x = taker.x;
      state.ball.y = taker.y;
      state.activeBanner = {
        text: ev.type === "red_card" ? "Cartão Vermelho!" : "Falta / Cartão",
        tone: "card",
        ttlSec: 1.3,
      };
      return;
    }
  }
}

export function stepPitchSim(
  state: PitchSimState,
  dtSec: number,
  minute: number,
  events: readonly MatchEvent[],
  homeClubId: string,
  awayClubId: string,
): void {
  const dt = clampVal(dtSec, 0.001, 0.06);
  state.lastMinute = minute;

  if (state.activeBanner) {
    state.activeBanner.ttlSec -= dt;
    if (state.activeBanner.ttlSec <= 0) state.activeBanner = null;
  }
  if (state.netShakeTtl > 0) {
    state.netShakeTtl -= dt;
    if (state.netShakeTtl <= 0) state.netShakeSide = null;
  }

  // Handle kickoff reset timer after a goal
  if (state.kickoffResetTtl > 0) {
    state.kickoffResetTtl -= dt;
    if (state.kickoffResetTtl <= 0) {
      const concededTeam: PitchSide =
        state.ball.goalScoredTeam === "home" ? "away" : "home";
      resetPlayersToKickoff(state, concededTeam);
    }
    return;
  }

  // Handle VAR freeze briefly
  if (state.varPauseTtl > 0) {
    state.varPauseTtl -= dt;
    if (state.varPauseTtl <= 0 && state.ball.state === "var_pause") {
      const restart = pickTeamPlayer(state, state.possessionTeam, null, "mid");
      state.ball.state = "dribble";
      state.ball.ownerId = restart.id;
    }
    return;
  }

  // Handle penalty run-up
  if (state.penaltyLaunchTtl > 0) {
    state.penaltyLaunchTtl -= dt;
    const taker = findPlayer(state, state.ball.ownerId);
    if (taker) {
      const dir = taker.team === "home" ? 1 : -1;
      taker.x += dir * 20 * dt;
    }
    if (state.penaltyLaunchTtl <= 0 && taker) {
      startShot(state, taker, true);
    }
    return;
  }

  handleMatchEvents(state, minute, events, homeClubId, awayClubId);

  // Advance ball physics
  if (state.ball.state === "kickoff") {
    state.possessionTimer -= dt;
    const owner = findPlayer(state, state.ball.ownerId);
    if (owner) {
      state.ball.x = owner.x;
      state.ball.y = owner.y;
      if (state.possessionTimer <= 0) {
        const target = pickTeamPlayer(state, owner.team, null, "mid");
        startPass(state, owner, target);
      }
    }
  } else if (state.ball.state === "pass") {
    state.ball.progress = Math.min(1, state.ball.progress + dt / state.ball.durationSec);
    const t = state.ball.progress;
    const target = findPlayer(state, state.ball.targetId);
    const destX = target ? target.x : state.ball.targetX;
    const destY = target ? target.y : state.ball.targetY;
    state.ball.x = state.ball.startX + (destX - state.ball.startX) * t;
    state.ball.y = state.ball.startY + (destY - state.ball.startY) * t;
    state.ball.z = Math.sin(t * Math.PI) * 0.35;

    if (t >= 1) {
      state.ball.z = 0;
      const receiver = target ?? pickTeamPlayer(state, state.possessionTeam, null, "mid");
      state.ball.state = "dribble";
      state.ball.ownerId = receiver.id;
      state.ball.targetId = null;
      state.possessionTeam = receiver.team;
      state.possessionTimer = 0.85 + nextRand(state) * 0.85;
    }
  } else if (state.ball.state === "shot") {
    state.ball.progress = Math.min(1, state.ball.progress + dt / state.ball.durationSec);
    const t = state.ball.progress;
    state.ball.x = state.ball.startX + (state.ball.targetX - state.ball.startX) * t;
    state.ball.y = state.ball.startY + (state.ball.targetY - state.ball.startY) * t;
    state.ball.z = Math.sin(t * Math.PI) * 0.65;

    if (t >= 1) {
      state.ball.z = 0;
      if (state.ball.isGoalShot) {
        state.netShakeSide = state.ball.goalScoredTeam === "home" ? "right" : "left";
        state.netShakeTtl = 1.4;
        state.kickoffResetTtl = 1.5;
      } else {
        // Saved by goalkeeper -> distribute back to defender
        const defSide: PitchSide = state.possessionTeam === "home" ? "away" : "home";
        const gk = state.players.find((p) => p.team === defSide && p.role === "gk")!;
        state.possessionTeam = defSide;
        state.ball.state = "dribble";
        state.ball.ownerId = gk.id;
        state.ball.x = gk.x;
        state.ball.y = gk.y;
        state.possessionTimer = 0.6;
      }
    }
  } else if (state.ball.state === "dribble") {
    const carrier = findPlayer(state, state.ball.ownerId) ?? pickTeamPlayer(state, state.possessionTeam, null, "mid");
    const dir = carrier.team === "home" ? 1 : -1;
    // Physically keep the ball pinned in front of the carrier's feet
    state.ball.x = clampVal(carrier.x + dir * 9, PITCH_PAD_X + 6, PITCH_WIDTH - PITCH_PAD_X - 6);
    state.ball.y = clampVal(carrier.y + carrier.vy * 0.04, PITCH_PAD_Y + 6, PITCH_HEIGHT - PITCH_PAD_Y - 6);
    state.ball.z = 0;
    state.possessionTimer -= dt;

    // Nearest pressing opponent can trigger pass or occasional clean turnover
    let nearestOppDist = 999;
    let nearestOpp: PitchPlayer | null = null;
    for (const opp of state.players) {
      if (opp.team === carrier.team || opp.role === "gk") continue;
      const d = dist(carrier.x, carrier.y, opp.x, opp.y);
      if (d < nearestOppDist) {
        nearestOppDist = d;
        nearestOpp = opp;
      }
    }

    const inShootZone =
      (carrier.team === "home" && carrier.x > fieldX(0.76)) ||
      (carrier.team === "away" && carrier.x < fieldX(0.24));

    if (nearestOpp && nearestOppDist < 17 && carrier.role !== "gk" && nextRand(state) < 0.04) {
      // Clean tackle / possession turnover
      const oppDir = nearestOpp.team === "home" ? 1 : -1;
      state.possessionTeam = nearestOpp.team;
      state.ball.ownerId = nearestOpp.id;
      state.ball.x = clampVal(nearestOpp.x + oppDir * 9, PITCH_PAD_X + 6, PITCH_WIDTH - PITCH_PAD_X - 6);
      state.ball.y = clampVal(nearestOpp.y, PITCH_PAD_Y + 6, PITCH_HEIGHT - PITCH_PAD_Y - 6);
      state.possessionTimer = 0.75 + nextRand(state) * 0.6;
    } else if (state.possessionTimer <= 0 || (nearestOppDist < 28 && state.possessionTimer < 0.5)) {
      if (inShootZone && nextRand(state) < 0.34) {
        startShot(state, carrier, false);
      } else {
        const target = chooseNextPassTarget(state, carrier);
        startPass(state, carrier, target);
      }
    }
  }

  // Record short ball trail
  state.trail.push({ x: state.ball.x, y: state.ball.y });
  if (state.trail.length > 10) state.trail.shift();

  // Move all 22 players smoothly toward tactical positions / pressing / runs
  const ballNormX = (state.ball.x - PITCH_PAD_X) / (PITCH_WIDTH - PITCH_PAD_X * 2);
  const ballNormY = (state.ball.y - PITCH_PAD_Y) / (PITCH_HEIGHT - PITCH_PAD_Y * 2);
  const defendingTeam: PitchSide = state.possessionTeam === "home" ? "away" : "home";

  // Find closest defending outfielder to press ball
  let presserId: string | null = null;
  let minPressDist = 9999;
  for (const p of state.players) {
    if (p.team !== defendingTeam || p.role === "gk") continue;
    const d = dist(p.x, p.y, state.ball.x, state.ball.y);
    if (d < minPressDist) {
      minPressDist = d;
      presserId = p.id;
    }
  }

  for (const p of state.players) {
    let targetX = p.x;
    let targetY = p.y;
    let maxSpeed = 92;

    if (p.role === "gk") {
      targetX = fieldX(p.baseX);
      const diveBoost = state.ball.state === "shot" ? (state.ball.targetY - PITCH_HEIGHT / 2) * 0.55 : 0;
      targetY = clampVal(
        PITCH_HEIGHT / 2 + (state.ball.y - PITCH_HEIGHT / 2) * 0.42 + diveBoost,
        PITCH_HEIGHT / 2 - GOAL_HALF_HEIGHT + 8,
        PITCH_HEIGHT / 2 + GOAL_HALF_HEIGHT - 8,
      );
      maxSpeed = state.ball.state === "shot" ? 135 : 85;
    } else if (state.ball.state === "dribble" && state.ball.ownerId === p.id) {
      // Ball carrier drives into space toward opponent goal
      const dir = p.team === "home" ? 1 : -1;
      targetX = clampVal(p.x + dir * 70, PITCH_PAD_X + 35, PITCH_WIDTH - PITCH_PAD_X - 35);
      targetY = clampVal(
        PITCH_HEIGHT / 2 + (p.baseY - 0.5) * 140,
        PITCH_PAD_Y + 24,
        PITCH_HEIGHT - PITCH_PAD_Y - 24,
      );
      maxSpeed = 76;
    } else if (state.ball.state === "pass" && state.ball.targetId === p.id) {
      targetX = state.ball.targetX;
      targetY = state.ball.targetY;
      maxSpeed = 108;
    } else if (p.id === presserId) {
      // Active pressing defender closes down the ball
      targetX = state.ball.x;
      targetY = state.ball.y;
      maxSpeed = 102;
    } else {
      // Dynamic tactical line shifting based on ball location
      const shiftX = (ballNormX - 0.5) * (p.team === state.possessionTeam ? 0.48 : 0.42);
      const shiftY = (ballNormY - 0.5) * 0.24;
      const rolePush = p.team === state.possessionTeam && p.role === "att"
        ? (p.team === "home" ? 0.14 : -0.14)
        : 0;
      targetX = fieldX(clampVal(p.baseX + shiftX + rolePush, 0.08, 0.92));
      targetY = fieldY(clampVal(p.baseY + shiftY, 0.08, 0.92));
      maxSpeed = 88;
    }

    const dx = targetX - p.x;
    const dy = targetY - p.y;
    const d = Math.hypot(dx, dy);
    if (d > 2) {
      const spd = Math.min(maxSpeed, d * 3.1);
      p.vx = (dx / d) * spd;
      p.vy = (dy / d) * spd;
      p.x = clampVal(p.x + p.vx * dt, PITCH_PAD_X + 10, PITCH_WIDTH - PITCH_PAD_X - 10);
      p.y = clampVal(p.y + p.vy * dt, PITCH_PAD_Y + 10, PITCH_HEIGHT - PITCH_PAD_Y - 10);
    } else {
      p.vx *= 0.6;
      p.vy *= 0.6;
    }
  }
}

/**
 * Updates a team's formation coordinates and/or substituted player identities
 * in-place so players visibly run into the new tactical shape without resetting the ball.
 */
export function syncPitchLineupAndFormation(
  state: PitchSimState,
  team: PitchSide,
  formation: TacticalFormation | string,
  starters: readonly Player[],
): void {
  const coords = getFormationCoords(formation, team);
  const teamSlots = state.players.filter((p) => p.team === team);
  const sorted = [...starters].sort((a, b) => {
    const rank = (pos: string): number => {
      if (pos === "GOL") return 0;
      if (pos === "ZAG" || pos === "LD" || pos === "LE" || pos === "ALA") return 1;
      if (pos === "VOL" || pos === "MC" || pos === "MEI" || pos === "MD" || pos === "ME") return 2;
      return 3;
    };
    return rank(a.primaryPosition) - rank(b.primaryPosition);
  });

  teamSlots.forEach((slot, idx) => {
    const coord = coords[idx];
    if (coord) {
      const updated = slot as { baseX: number; baseY: number; role: PitchRole };
      updated.baseX = coord.x;
      updated.baseY = coord.y;
      updated.role = coord.role;
    }
    const incoming = sorted[idx];
    if (incoming && incoming.id !== slot.id) {
      const oldId = slot.id;
      const mutable = slot as { id: string; name: string; shortName: string };
      mutable.id = incoming.id;
      mutable.name = incoming.name;
      mutable.shortName = toShortName(incoming.name);
      if (state.ball.ownerId === oldId) state.ball.ownerId = incoming.id;
      if (state.ball.targetId === oldId) state.ball.targetId = incoming.id;
      if (state.ball.fromId === oldId) state.ball.fromId = incoming.id;
    }
  });
}
