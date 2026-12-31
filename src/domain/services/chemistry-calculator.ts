import type { Club } from "@/domain/entities/club";
import type { Player } from "@/domain/entities/player";
import { clamp } from "@/domain/services/seeded-rng";
import type { Position, TacticalFormation } from "@/domain/types/enums";

export const FORMATION_SLOTS: Record<TacticalFormation, readonly Position[]> = {
  "5-4-1": ["GOL", "ALA", "ZAG", "ZAG", "ZAG", "ALA", "MD", "MC", "MC", "ME", "ATA"],
  "5-3-2": ["GOL", "ALA", "ZAG", "ZAG", "ZAG", "ALA", "VOL", "MC", "MC", "SA", "ATA"],
  "4-5-1": ["GOL", "LD", "ZAG", "ZAG", "LE", "MD", "VOL", "MC", "MEI", "ME", "ATA"],
  "4-4-2": ["GOL", "LD", "ZAG", "ZAG", "LE", "MD", "MC", "MC", "ME", "SA", "ATA"],
  "4-3-3": ["GOL", "LD", "ZAG", "ZAG", "LE", "VOL", "MC", "MEI", "PD", "ATA", "PE"],
  "3-5-2": ["GOL", "ZAG", "ZAG", "ZAG", "ALA", "VOL", "MC", "MEI", "ALA", "SA", "ATA"],
  "3-4-3": ["GOL", "ZAG", "ZAG", "ZAG", "MD", "VOL", "MC", "ME", "PD", "ATA", "PE"],
  "4-2-3-1": ["GOL", "LD", "ZAG", "ZAG", "LE", "VOL", "VOL", "MD", "MEI", "ME", "ATA"],
  "4-1-4-1": ["GOL", "LD", "ZAG", "ZAG", "LE", "VOL", "MD", "MC", "MC", "ME", "ATA"],
};

const COMPATIBLE_POSITIONS: Readonly<Partial<Record<Position, readonly Position[]>>> = {
  LD: ["ALA", "MD"],
  LE: ["ALA", "ME"],
  ALA: ["LD", "LE", "MD", "ME"],
  ZAG: ["VOL", "LD", "LE"],
  VOL: ["MC", "ZAG"],
  MC: ["VOL", "MEI", "MD", "ME"],
  MEI: ["MC", "SA", "PD", "PE"],
  MD: ["PD", "ALA", "MC"],
  ME: ["PE", "ALA", "MC"],
  PD: ["MD", "PE", "SA", "ATA"],
  PE: ["ME", "PD", "SA", "ATA"],
  SA: ["ATA", "MEI", "PD", "PE"],
  ATA: ["SA", "PD", "PE"],
};

export interface RoleFitResult {
  readonly fitModifier: number; // e.g. +3 ideal synergy, 0 natural, -4 compatible, -10 improvised
  readonly status: "ideal" | "natural" | "compatible" | "improvised";
}

export function evaluatePositionFit(
  player: Player,
  slotPosition: Position,
  formation: TacticalFormation,
): RoleFitResult {
  if (player.primaryPosition === slotPosition) {
    // Tactical role bonuses for specialized formations
    if (
      (slotPosition === "ALA" && (formation === "3-5-2" || formation === "5-3-2")) ||
      (slotPosition === "SA" && (formation === "3-5-2" || formation === "4-4-2" || formation === "5-3-2")) ||
      (slotPosition === "VOL" && formation === "4-1-4-1")
    ) {
      return { fitModifier: 3, status: "ideal" };
    }
    return { fitModifier: 1, status: "natural" };
  }

  if (player.secondaryPositions.includes(slotPosition)) {
    return { fitModifier: 0, status: "natural" };
  }

  const compatible = COMPATIBLE_POSITIONS[player.primaryPosition] ?? [];
  if (compatible.includes(slotPosition)) {
    return { fitModifier: -4, status: "compatible" };
  }

  if (player.primaryPosition === "GOL" || slotPosition === "GOL") {
    return { fitModifier: -22, status: "improvised" };
  }

  return { fitModifier: -10, status: "improvised" };
}

export function calculateTeamChemistry(
  club: Club,
  starters: readonly Player[],
): number {
  if (starters.length === 0) return 40;

  const slots = FORMATION_SLOTS[club.tactics.formation];
  let fitScore = 0;
  let totalTenure = 0;
  let hasLeader = false;
  const nationalityCounts = new Map<string, number>();

  for (let i = 0; i < starters.length; i++) {
    const player = starters[i];
    if (!player) continue;
    const slot = slots[i] ?? player.primaryPosition;
    const fit = evaluatePositionFit(player, slot, club.tactics.formation);
    fitScore += fit.fitModifier;
    totalTenure += Math.min(player.seasonsAtClub, 5);
    if (player.playStyles.includes("leader")) hasLeader = true;
    nationalityCounts.set(
      player.nationalityCode,
      (nationalityCounts.get(player.nationalityCode) ?? 0) + 1,
    );
  }

  const avgFitBonus = (fitScore / starters.length) * 2.5;
  const tenureBonus = (totalTenure / starters.length) * 4.2;
  const maxNatCount = Math.max(0, ...nationalityCounts.values());
  const nationalityBonus = (maxNatCount / starters.length) * 18;
  const leaderBonus = hasLeader ? 6 : 0;

  let captainBonus = 0;
  if (club.tactics.captainId) {
    const captain = starters.find((p) => p.id === club.tactics.captainId);
    if (captain) {
      if (
        captain.playStyles.includes("leader") ||
        captain.age >= 27 ||
        captain.seasonsAtClub >= 2
      ) {
        captainBonus = 3;
      } else {
        captainBonus = 1;
      }
    }
  }

  return clamp(
    Math.round(48 + avgFitBonus + tenureBonus + nationalityBonus + leaderBonus + captainBonus),
    0,
    100,
  );
}

export function selectBestStarters(
  players: readonly Player[],
  formation: TacticalFormation,
  currentDate: string,
): Player[] {
  const available = players.filter(
    (p) => !p.isYouth && p.suspendedMatches === 0 && (!p.injuredUntil || p.injuredUntil <= currentDate),
  );
  const pool = available.length >= 11 ? available : players;
  const slots = FORMATION_SLOTS[formation];
  const used = new Set<string>();
  const picked: Player[] = [];

  for (const slot of slots) {
    let best: Player | null = null;
    let bestScore = -Infinity;

    for (const candidate of pool) {
      if (used.has(candidate.id)) continue;
      const fit = evaluatePositionFit(candidate, slot, formation);
      const score = candidate.overall + fit.fitModifier + candidate.stamina * 0.05;
      if (score > bestScore) {
        bestScore = score;
        best = candidate;
      }
    }

    if (best) {
      used.add(best.id);
      picked.push(best);
    }
  }

  return picked;
}

