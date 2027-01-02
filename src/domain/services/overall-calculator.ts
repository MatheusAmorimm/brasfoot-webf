import type {
  GoalkeeperAttributes,
  OutfieldAttributes,
  PlayerAttributes,
} from "@/domain/entities/player";
import { clamp } from "@/domain/services/seeded-rng";
import type { Position } from "@/domain/types/enums";

type OutfieldWeights = Readonly<Record<Exclude<keyof OutfieldAttributes, "kind">, number>>;
type GkWeights = Readonly<Record<Exclude<keyof GoalkeeperAttributes, "kind">, number>>;

const OUTFIELD_WEIGHTS: Record<Exclude<Position, "GOL">, OutfieldWeights> = {
  ZAG: { pace: 0.08, shooting: 0.02, passing: 0.1, dribbling: 0.06, defending: 0.44, physical: 0.3 },
  LD: { pace: 0.24, shooting: 0.03, passing: 0.16, dribbling: 0.12, defending: 0.27, physical: 0.18 },
  LE: { pace: 0.24, shooting: 0.03, passing: 0.16, dribbling: 0.12, defending: 0.27, physical: 0.18 },
  ALA: { pace: 0.25, shooting: 0.06, passing: 0.18, dribbling: 0.16, defending: 0.2, physical: 0.15 },
  VOL: { pace: 0.09, shooting: 0.05, passing: 0.22, dribbling: 0.12, defending: 0.28, physical: 0.24 },
  MC: { pace: 0.1, shooting: 0.1, passing: 0.28, dribbling: 0.2, defending: 0.16, physical: 0.16 },
  MEI: { pace: 0.14, shooting: 0.18, passing: 0.28, dribbling: 0.26, defending: 0.04, physical: 0.1 },
  MD: { pace: 0.24, shooting: 0.12, passing: 0.22, dribbling: 0.24, defending: 0.08, physical: 0.1 },
  ME: { pace: 0.24, shooting: 0.12, passing: 0.22, dribbling: 0.24, defending: 0.08, physical: 0.1 },
  PD: { pace: 0.26, shooting: 0.2, passing: 0.16, dribbling: 0.27, defending: 0.03, physical: 0.08 },
  PE: { pace: 0.26, shooting: 0.2, passing: 0.16, dribbling: 0.27, defending: 0.03, physical: 0.08 },
  SA: { pace: 0.18, shooting: 0.28, passing: 0.18, dribbling: 0.24, defending: 0.02, physical: 0.1 },
  ATA: { pace: 0.16, shooting: 0.36, passing: 0.1, dribbling: 0.16, defending: 0.02, physical: 0.2 },
};

const GK_WEIGHTS: GkWeights = {
  diving: 0.22,
  handling: 0.21,
  kicking: 0.08,
  reflexes: 0.24,
  speed: 0.05,
  positioning: 0.2,
};

export function calculateOverall(position: Position, attributes: PlayerAttributes): number {
  if (attributes.kind === "goalkeeper") {
    const score =
      attributes.diving * GK_WEIGHTS.diving +
      attributes.handling * GK_WEIGHTS.handling +
      attributes.kicking * GK_WEIGHTS.kicking +
      attributes.reflexes * GK_WEIGHTS.reflexes +
      attributes.speed * GK_WEIGHTS.speed +
      attributes.positioning * GK_WEIGHTS.positioning;
    return clamp(Math.round(score), 1, 99);
  }

  const w = position === "GOL" ? OUTFIELD_WEIGHTS.ZAG : OUTFIELD_WEIGHTS[position];
  const score =
    attributes.pace * w.pace +
    attributes.shooting * w.shooting +
    attributes.passing * w.passing +
    attributes.dribbling * w.dribbling +
    attributes.defending * w.defending +
    attributes.physical * w.physical;

  // Players placed far out of position (outfield in goal) suffer heavy rating penalty
  const penalty = position === "GOL" ? -28 : 0;
  return clamp(Math.round(score + penalty), 1, 99);
}

export function calculateMarketValue(
  overall: number,
  age: number,
  potential: number,
  clubReputation: number,
): number {
  const baseFromOvr = Math.pow(Math.max(overall - 35, 1) / 10, 3.35) * 45_000;
  const ageFactor =
    age <= 21
      ? 1.35
      : age <= 25
        ? 1.2
        : age <= 28
          ? 1.0
          : age <= 31
            ? 0.72
            : age <= 34
              ? 0.42
              : 0.2;
  const potentialBonus = Math.max(0, potential - overall) * 0.025;
  const repFactor = 0.75 + clubReputation / 200;
  const value = baseFromOvr * (ageFactor + potentialBonus) * repFactor;
  return Math.max(50_000, Math.round(value / 10_000) * 10_000);
}

export function calculateMonthlyWage(overall: number, clubReputation: number): number {
  const base = Math.pow(Math.max(overall - 40, 1) / 8, 2.75) * 1_600;
  // Smooth scale from 0.30 (small state/lower-tier clubs) to 1.55 (global elites)
  const repNormalized = clamp((clubReputation - 15) / 83, 0, 1);
  const repFactor = 0.3 + repNormalized * 1.25;
  return Math.max(2_000, Math.round((base * repFactor) / 500) * 500);
}

