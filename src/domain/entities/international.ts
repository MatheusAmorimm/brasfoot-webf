import type { Confederation } from "@/domain/types/enums";

export type InternationalConfederation = Confederation | "WORLD";

export interface NationalTeamSnapshot {
  readonly countryCode: string;
  readonly name: string;
  readonly confederation: Confederation;
  readonly averageOverall: number;
  readonly squadPlayerIds: readonly string[];
}

export interface InternationalGoalScorer {
  readonly countryCode: string;
  readonly playerId: string | null;
  readonly playerName: string;
  readonly minute: number;
}

export interface InternationalFixture {
  readonly id: string;
  readonly tournamentId: string;
  readonly stage: string; // "round_of_16" | "quarter" | "semi" | "final"
  readonly matchDate: string; // YYYY-MM-DD
  readonly homeCountryCode: string;
  readonly awayCountryCode: string;
  readonly homeGoals: number | null;
  readonly awayGoals: number | null;
  readonly penaltyHomeGoals: number | null;
  readonly penaltyAwayGoals: number | null;
  readonly status: "scheduled" | "played";
  readonly scorers: readonly InternationalGoalScorer[];
}

export interface InternationalTournament {
  readonly id: string;
  readonly name: string;
  readonly year: number;
  readonly confederation: InternationalConfederation;
  readonly status: "active" | "completed";
  readonly championCountryCode: string | null;
  readonly teams: readonly NationalTeamSnapshot[];
  readonly fixtures: readonly InternationalFixture[];
}

