import type { PlayStyle, Position, PreferredFoot } from "@/domain/types/enums";

export interface OutfieldAttributes {
  readonly kind: "outfield";
  readonly pace: number; // RIT
  readonly shooting: number; // FIN
  readonly passing: number; // PAS
  readonly dribbling: number; // DRI
  readonly defending: number; // DEF
  readonly physical: number; // FIS
}

export interface GoalkeeperAttributes {
  readonly kind: "goalkeeper";
  readonly diving: number; // Elasticidade
  readonly handling: number; // Manejo
  readonly kicking: number; // Chute
  readonly reflexes: number; // Reflexos
  readonly speed: number; // Velocidade
  readonly positioning: number; // Posicionamento
}

export type PlayerAttributes = OutfieldAttributes | GoalkeeperAttributes;

export interface PlayerSeasonStats {
  readonly appearances: number;
  readonly minutesPlayed: number;
  readonly goals: number;
  readonly assists: number;
  readonly yellowCards: number;
  readonly redCards: number;
  readonly cleanSheets: number;
  readonly goalsConceded: number;
  readonly ratingSum: number;
  readonly ratingCount: number;
  readonly bestGoalScore: number;
}

export interface PlayerHistorySnapshot {
  readonly id: string;
  readonly playerId: string;
  readonly recordedDate: string; // YYYY-MM-DD
  readonly overall: number;
  readonly marketValue: number;
}

export type YouthDevelopmentTrend = "surging" | "growing" | "stagnating" | "declining";
export type YouthInvestmentLevel = "standard" | "focused" | "elite";

export interface Player {
  readonly id: string;
  readonly clubId: string | null;
  readonly name: string;
  readonly age: number;
  readonly nationalityCode: string;
  readonly primaryPosition: Position;
  readonly secondaryPositions: readonly Position[];
  readonly preferredFoot: PreferredFoot;
  readonly attributes: PlayerAttributes;
  readonly overall: number;
  readonly potential: number;
  readonly playStyles: readonly PlayStyle[];
  readonly marketValue: number;
  readonly wage: number;
  readonly contractEndDate: string;
  readonly releaseClauseDomestic: number | null;
  readonly releaseClauseInternational: number | null;
  readonly goalBonus?: number;
  readonly assistBonus?: number;
  readonly autoRenewMinAppearances?: number | null;
  readonly autoRenewTriggeredSeason?: number | null;
  readonly morale: number; // 0-100
  readonly stamina: number; // 0-100
  readonly injuredUntil: string | null;
  readonly suspendedMatches: number;
  readonly isYouth: boolean;
  readonly isStarter: boolean;
  readonly seasonsAtClub: number;
  readonly seasonStats: PlayerSeasonStats;
  readonly loanFromClubId: string | null;
  readonly transferListing?: "none" | "sale" | "loan";
  readonly youthTrend?: YouthDevelopmentTrend;
  readonly youthInvestment?: YouthInvestmentLevel;
  readonly youthInitialPotential?: number;
  readonly youthLastReport?: string | null;
}

export function createEmptySeasonStats(): PlayerSeasonStats {
  return {
    appearances: 0,
    minutesPlayed: 0,
    goals: 0,
    assists: 0,
    yellowCards: 0,
    redCards: 0,
    cleanSheets: 0,
    goalsConceded: 0,
    ratingSum: 0,
    ratingCount: 0,
    bestGoalScore: 0,
  };
}

