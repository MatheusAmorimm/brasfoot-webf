import type { Position } from "@/domain/types/enums";

export interface ScoutMission {
  readonly id: string;
  readonly clubId: string;
  readonly countryCode: string;
  readonly targetPosition: Position | "ALL";
  readonly startDate: string; // YYYY-MM-DD
  readonly endDate: string; // YYYY-MM-DD
  readonly cost: number;
  readonly status: "active" | "completed";
  readonly discoveredPlayerIds: readonly string[];
}

export interface ScoutedValueRange {
  readonly min: number;
  readonly max: number;
  readonly exact: number | null;
}

