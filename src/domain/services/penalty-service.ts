import type { Player } from "@/domain/entities/player";
import { clamp, createSeededRng, type SeededRng } from "@/domain/services/seeded-rng";
import type {
  PenaltyMissVariant,
  PenaltySide,
  PenaltyTargetZone,
} from "@/domain/types/enums";

export type PenaltyKickOutcome = "goal" | "saved" | "missed";

export const PENALTY_TARGET_ZONES: readonly PenaltyTargetZone[] = [
  "top_left",
  "bottom_left",
  "center",
  "top_right",
  "bottom_right",
] as const;

export const PENALTY_ZONE_LABELS_PT: Record<PenaltyTargetZone, string> = {
  top_left: "Ângulo Esquerdo",
  bottom_left: "Canto Inferior Esquerdo",
  center: "Meio do Gol",
  top_right: "Ângulo Direito",
  bottom_right: "Canto Inferior Direito",
};

export interface PenaltyKickResult {
  readonly scored: boolean;
  readonly outcome: PenaltyKickOutcome;
  readonly kickerZone: PenaltyTargetZone;
  readonly keeperZone: PenaltyTargetZone;
  readonly missVariant: PenaltyMissVariant | null;
  readonly conversionChance: number;
  readonly description: string;
}

function getEffectiveStamina(player: Player, minute: number): number {
  const drain = Math.round((Math.max(0, Math.min(90, minute)) / 90) * 34);
  return Math.max(15, player.stamina - drain);
}

function getGoalkeeperAbility(goalkeeper: Player | null): number {
  if (!goalkeeper) return 68;
  return goalkeeper.attributes.kind === "goalkeeper"
    ? goalkeeper.attributes.reflexes * 0.6 + goalkeeper.overall * 0.4
    : goalkeeper.overall;
}

function getKickerShooting(kicker: Player): number {
  return kicker.attributes.kind === "outfield" ? kicker.attributes.shooting : 42;
}

function isSameSideDifferentHeight(a: PenaltyTargetZone, b: PenaltyTargetZone): boolean {
  return (
    (a === "top_left" && b === "bottom_left") ||
    (a === "bottom_left" && b === "top_left") ||
    (a === "top_right" && b === "bottom_right") ||
    (a === "bottom_right" && b === "top_right")
  );
}

function pickAiKickerZone(kicker: Player, rng: SeededRng): PenaltyTargetZone {
  // Independent of user's dive choice so the AI never cheats.
  const isLeftFooted = kicker.preferredFoot === "left";
  const r = rng.next();
  if (r < 0.12) return "center";
  if (isLeftFooted) {
    if (r < 0.36) return "top_right";
    if (r < 0.60) return "bottom_right";
    if (r < 0.80) return "top_left";
    return "bottom_left";
  }
  if (r < 0.36) return "top_left";
  if (r < 0.60) return "bottom_left";
  if (r < 0.80) return "top_right";
  return "bottom_right";
}

function pickAiKeeperZone(
  kickerZone: PenaltyTargetZone,
  kicker: Player,
  goalkeeper: Player | null,
  rng: SeededRng,
): PenaltyTargetZone {
  const gkAbility = getGoalkeeperAbility(goalkeeper);
  const kickerShoot = getKickerShooting(kicker);
  const saverBonus = goalkeeper?.playStyles.includes("penalty_saver") ? 0.07 : 0;
  const deadBallPenalty = kicker.playStyles.includes("dead_ball") ? 0.03 : 0;
  const readChance = clamp(
    0.21 + (gkAbility - 70) * 0.003 + saverBonus - (kickerShoot - 70) * 0.002 - deadBallPenalty,
    0.12,
    0.36,
  );
  if (rng.chance(readChance)) {
    return kickerZone;
  }
  const otherZones = PENALTY_TARGET_ZONES.filter((z) => z !== kickerZone);
  return rng.pick(otherZones);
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

  const effectiveStamina = getEffectiveStamina(kicker, minute);
  if (effectiveStamina < 50) chance -= 0.05;
  if (kicker.morale >= 80) chance += 0.02;

  if (goalkeeper) {
    const gkAbility = getGoalkeeperAbility(goalkeeper);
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
  readonly side?: PenaltySide;
  readonly chosenZone?: PenaltyTargetZone;
  readonly explicitKickerZone?: PenaltyTargetZone;
  readonly explicitKeeperZone?: PenaltyTargetZone;
}): PenaltyKickResult {
  const {
    kicker,
    goalkeeper,
    clubName,
    opponentName,
    minute,
    seed,
    side = "for",
    chosenZone,
    explicitKickerZone,
    explicitKeeperZone,
  } = params;
  const rng = createSeededRng(seed);
  const conversionChance = calculatePenaltyConversionChance(kicker, goalkeeper, minute);
  const keeperName = goalkeeper?.name ?? `o goleiro do ${opponentName}`;
  const isDirectional =
    Boolean(explicitKickerZone && explicitKeeperZone) || Boolean(chosenZone);

  if (!isDirectional) {
    const roll = rng.next();
    const kickerZone = pickAiKickerZone(kicker, rng);

    if (roll < conversionChance) {
      const otherZones = PENALTY_TARGET_ZONES.filter((z) => z !== kickerZone);
      const keeperZone = rng.pick(otherZones);
      return {
        scored: true,
        outcome: "goal",
        kickerZone,
        keeperZone,
        missVariant: null,
        conversionChance,
        description: `GOL DE PÊNALTI! ${kicker.name} desloca o goleiro e marca para o ${clubName} aos ${minute}'!`,
      };
    }

    const isSaved = rng.chance(0.72);
    if (isSaved) {
      return {
        scored: false,
        outcome: "saved",
        kickerZone,
        keeperZone: kickerZone,
        missVariant: null,
        conversionChance,
        description: `DEFENDEU! ${keeperName} voa no canto e pega o pênalti batido por ${kicker.name} (${clubName})!`,
      };
    }

    const otherZones = PENALTY_TARGET_ZONES.filter((z) => z !== kickerZone);
    const keeperZone = rng.pick(otherZones);
    const missVariant: PenaltyMissVariant =
      kickerZone === "center"
        ? "over_bar"
        : kickerZone.endsWith("left")
          ? "hit_post_left"
          : "hit_post_right";
    return {
      scored: false,
      outcome: "missed",
      kickerZone,
      keeperZone,
      missVariant,
      conversionChance,
      description: `PARA FORA! ${kicker.name} (${clubName}) desperdiça a cobrança de pênalti aos ${minute}'!`,
    };
  }

  let kickerZone: PenaltyTargetZone;
  let keeperZone: PenaltyTargetZone;

  if (explicitKickerZone && explicitKeeperZone) {
    kickerZone = explicitKickerZone;
    keeperZone = explicitKeeperZone;
  } else if (side === "against") {
    keeperZone = chosenZone!;
    kickerZone = pickAiKickerZone(kicker, rng);
  } else {
    kickerZone = chosenZone!;
    keeperZone = pickAiKeeperZone(kickerZone, kicker, goalkeeper, rng);
  }

  const zoneLabel = PENALTY_ZONE_LABELS_PT[kickerZone];

  // Core rule: matching corner ALWAYS results in a save.
  if (kickerZone === keeperZone) {
    return {
      scored: false,
      outcome: "saved",
      kickerZone,
      keeperZone,
      missVariant: null,
      conversionChance,
      description: `DEFENDEU! ${keeperName} adivinha o ${zoneLabel} e faz grande defesa na cobrança de ${kicker.name} (${clubName})!`,
    };
  }

  const kickerShoot = getKickerShooting(kicker);
  const gkAbility = getGoalkeeperAbility(goalkeeper);
  const effectiveStamina = getEffectiveStamina(kicker, minute);
  const hasPrecisionTrait =
    kicker.playStyles.includes("dead_ball") ||
    kicker.playStyles.includes("clinical_finisher");
  const isTopCorner = kickerZone === "top_left" || kickerZone === "top_right";

  const missChance = isTopCorner
    ? clamp(
      0.085 -
      (kickerShoot - 70) * 0.002 -
      (hasPrecisionTrait ? 0.025 : 0) +
      (effectiveStamina < 50 ? 0.03 : 0),
      0.025,
      0.22,
    )
    : clamp(
      0.032 - (kickerShoot - 70) * 0.001 + (effectiveStamina < 50 ? 0.02 : 0),
      0.012,
      0.1,
    );

  if (rng.chance(missChance)) {
    let missVariant: PenaltyMissVariant;
    if (kickerZone === "center") {
      missVariant = "over_bar";
    } else if (isTopCorner && rng.chance(0.5)) {
      missVariant = "over_bar";
    } else if (kickerZone.endsWith("left")) {
      missVariant = "hit_post_left";
    } else {
      missVariant = "hit_post_right";
    }
    const isPost = missVariant !== "over_bar";
    return {
      scored: false,
      outcome: "missed",
      kickerZone,
      keeperZone,
      missVariant,
      conversionChance,
      description: isPost
        ? `NA TRAVE! ${kicker.name} (${clubName}) carimba a trave no ${zoneLabel} aos ${minute}'!`
        : `PARA FORA! ${kicker.name} (${clubName}) isola a cobrança por cima do travessão aos ${minute}'!`,
    };
  }

  if (isSameSideDifferentHeight(kickerZone, keeperZone)) {
    const saverBonus = goalkeeper?.playStyles.includes("penalty_saver") ? 0.07 : 0;
    const fingertipChance = clamp(0.06 + (gkAbility - 70) * 0.003 + saverBonus, 0.03, 0.2);
    if (rng.chance(fingertipChance)) {
      return {
        scored: false,
        outcome: "saved",
        kickerZone,
        keeperZone,
        missVariant: null,
        conversionChance,
        description: `NA PONTA DOS DEDOS! ${keeperName} se estica todo e espalma a cobrança de ${kicker.name} (${clubName})!`,
      };
    }
  }

  return {
    scored: true,
    outcome: "goal",
    kickerZone,
    keeperZone,
    missVariant: null,
    conversionChance,
    description: `GOL DE PÊNALTI! ${kicker.name} bate no ${zoneLabel} e desloca ${keeperName} aos ${minute}' (${clubName})!`,
  };
}
