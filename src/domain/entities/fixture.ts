import type { KnockoutTieBreaker } from "@/domain/entities/state-championship-rules";
import type { TimeOfDay, WeatherType } from "@/domain/types/enums";

export interface WeatherModifiers {
  readonly ballSpeed: number; // e.g. 1.15 wet, 0.82 snow
  readonly passAccuracyDelta: number; // negative reduces accuracy
  readonly longShotBonus: number; // positive increases long shot danger
  readonly gkErrorDelta: number; // positive increases GK mistakes
  readonly staminaDrainMultiplier: number; // >1 drains faster (heat/heavy rain)
  readonly physicalWeightMultiplier: number; // >1 favors FIS (snow/mud)
  readonly crossAccuracyDelta: number; // negative reduces cross accuracy (wind)
}

export interface MatchWeatherSnapshot {
  readonly type: WeatherType;
  readonly temperatureC: number;
  readonly windKmh: number;
  readonly visibility: number; // 0-100
  readonly timeOfDay: TimeOfDay;
  readonly modifiers: WeatherModifiers;
}

export type MatchEventType =
  | "goal"
  | "yellow_card"
  | "red_card"
  | "offside"
  | "var_review"
  | "var_goal_disallowed"
  | "var_penalty_awarded"
  | "var_foul_card"
  | "injury"
  | "substitution"
  | "big_chance"
  | "penalty_awarded"
  | "penalty_saved"
  | "penalty_shootout"
  | "weather_note";

export type VarDecisionType =
  | "goal_disallowed"
  | "goal_confirmed"
  | "penalty_awarded"
  | "foul_card";

export interface MatchEvent {
  readonly minute: number;
  readonly type: MatchEventType;
  readonly clubId: string | null;
  readonly playerId: string | null;
  readonly secondaryPlayerId: string | null;
  readonly description: string;
  readonly puskasScore?: number;
  readonly varDecision?: VarDecisionType;
}

export interface MatchLog {
  readonly id: string;
  readonly fixtureId: string;
  readonly homeXg: number;
  readonly awayXg: number;
  readonly homePossession: number;
  readonly homeShots: number;
  readonly awayShots: number;
  readonly events: readonly MatchEvent[];
  readonly playerRatings: Readonly<Record<string, number>>;
  readonly attendance: number;
  readonly gateRevenue: number;
}

export interface FixtureKnockoutRule {
  readonly legs: 1 | 2;
  readonly tieBreaker: KnockoutTieBreaker;
  readonly advantagedClubId?: string | null;
  readonly extraTime?: boolean;
  readonly awayGoalsRule?: boolean;
}

export interface Fixture {
  readonly id: string;
  readonly leagueId: string;
  readonly seasonId: string;
  readonly round: number;
  readonly stage: string; // "regular", "round_of_16", "quarter", "semi", "final", etc.
  readonly matchDate: string; // YYYY-MM-DD
  readonly homeClubId: string;
  readonly awayClubId: string;
  readonly homeGoals: number | null;
  readonly awayGoals: number | null;
  readonly penaltyHomeGoals?: number | null;
  readonly penaltyAwayGoals?: number | null;
  readonly extraTimeHomeGoals?: number | null;
  readonly extraTimeAwayGoals?: number | null;
  readonly leg?: 1 | 2;
  readonly tieId?: string;
  readonly knockoutRule?: FixtureKnockoutRule;
  readonly weather: MatchWeatherSnapshot | null;
  readonly status: "scheduled" | "played";
}

