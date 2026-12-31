import type { Player } from "@/domain/entities/player";
import { clamp, createSeededRng } from "@/domain/services/seeded-rng";

export type PenaltyKickOutcome = "goal" | "saved" | "missed";

export interface PenaltyKickResult {
  readonly scored: boolean;
  readonly outcome: PenaltyKickOutcome;
  readonly conversionChance: number;
  readonly description: string;
}

export function calculatePenaltyConversionChance(
  kicker: Player,
  goalkeeper: Player | null,
  minute: number,
): number {
  let chance = 0.76;

  if (kicker.attributes.kind === "outfield") {
    chance += (kicker.attributes.shooting - 70) * 0.0045;
  } else {
    chance -= 0.22;
  }

  if (kicker.playStyles.includes("clinical_finisher")) chance += 0.06;
  if (kicker.playStyles.includes("dead_ball")) chance += 0.05;
  if (kicker.playStyles.includes("finesse_shot")) chance += 0.03;
  if (kicker.playStyles.includes("leader")) chance += 0.02;

  const drain = Math.round((Math.max(0, Math.min(90, minute)) / 90) * 34);
  const effectiveStamina = Math.max(15, kicker.stamina - drain);
  if (effectiveStamina < 50) chance -= 0.05;
  if (kicker.morale >= 80) chance += 0.02;

  if (goalkeeper) {
    const gkAbility =
      goalkeeper.attributes.kind === "goalkeeper"
        ? goalkeeper.attributes.reflexes * 0.6 + goalkeeper.overall * 0.4
        : goalkeeper.overall;
    chance -= (gkAbility - 70) * 0.0035;
    if (goalkeeper.playStyles.includes("penalty_saver")) chance -= 0.07;
  }

  return clamp(Number(chance.toFixed(3)), 0.42, 0.93);
}

export function resolvePenaltyKick(params: {
  readonly kicker: Player;
  readonly goalkeeper: Player | null;
  readonly clubName: string;
  readonly opponentName: string;
  readonly minute: number;
  readonly seed: number;
}): PenaltyKickResult {
  const { kicker, goalkeeper, clubName, opponentName, minute, seed } = params;
  const rng = createSeededRng(seed);
  const conversionChance = calculatePenaltyConversionChance(kicker, goalkeeper, minute);
  const roll = rng.next();

  if (roll < conversionChance) {
    return {
      scored: true,
      outcome: "goal",
      conversionChance,
      description: `GOL DE PÊNALTI! ${kicker.name} desloca o goleiro e marca para o ${clubName} aos ${minute}'!`,
    };
  }

  const keeperName = goalkeeper?.name ?? `o goleiro do ${opponentName}`;
  const isSaved = rng.chance(0.72);
  if (isSaved) {
    return {
      scored: false,
      outcome: "saved",
      conversionChance,
      description: `DEFENDEU! ${keeperName} voa no canto e pega o pênalti batido por ${kicker.name} (${clubName})!`,
    };
  }

  return {
    scored: false,
    outcome: "missed",
    conversionChance,
    description: `PARA FORA! ${kicker.name} (${clubName}) desperdiça a cobrança de pênalti aos ${minute}'!`,
  };
}

