import type { StateSeasonState } from "@/domain/entities/state-championship-rules";
import type {
  CalendarType,
  ClimateZone,
  CompetitionType,
  Confederation,
  Hemisphere,
} from "@/domain/types/enums";

export interface Region {
  readonly id: string;
  readonly countryCode: string;
  readonly name: string;
  readonly confederation: Confederation;
  readonly calendarType: CalendarType;
  readonly climateZone: ClimateZone;
  readonly hemisphere: Hemisphere;
}

export interface League {
  readonly id: string;
  readonly regionId: string;
  readonly name: string;
  readonly competitionType: CompetitionType;
  readonly division: number;
  readonly clubCount: number;
  readonly promotedCount: number;
  readonly relegatedCount: number;
  readonly doubleRoundRobin: boolean;
  readonly stateCode: string | null;
  readonly seasonStartMonth: number; // 1-12
  readonly seasonEndMonth: number; // 1-12
  readonly tier?: number;
  readonly groupCount?: number;
  readonly qualifyCount?: number;
  readonly knockoutCount?: number;
  readonly ruleLabel?: string;
}

export interface StandingRow {
  readonly clubId: string;
  readonly played: number;
  readonly won: number;
  readonly drawn: number;
  readonly lost: number;
  readonly goalsFor: number;
  readonly goalsAgainst: number;
  readonly points: number;
  readonly pointDeduction: number;
  readonly yellowCards?: number;
  readonly redCards?: number;
}

export interface Season {
  readonly id: string;
  readonly leagueId: string;
  readonly seasonNumber: number;
  readonly label: string;
  readonly startDate: string; // YYYY-MM-DD
  readonly endDate: string; // YYYY-MM-DD
  readonly status: "upcoming" | "active" | "completed";
  readonly championClubId: string | null;
  readonly standings: readonly StandingRow[];
  readonly stateTournament?: StateSeasonState;
}

