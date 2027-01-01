import type {
  AttackFocus,
  ClimateZone,
  Hemisphere,
  MarkingStyle,
  PenaltySide,
  PenaltyTargetZone,
  Position,
  TacticalFormation,
  TacticalMentality,
} from "@/domain/types/enums";
import type { TicketPriceTier, TrainingFocus } from "@/domain/entities/club";

export type QaModuleSlug =
  | "penalties"
  | "var-match"
  | "audio"
  | "climate"
  | "tactics"
  | "economy"
  | "transfers"
  | "calendar-season"
  | "awards-board"
  | "security";

export interface QaPenaltyShootoutRequest {
  readonly scenario: "penalty_shootout";
  readonly homeKeeperSaver: boolean;
  readonly awayKeeperSaver: boolean;
  readonly seed?: number;
}

export interface QaPenaltyForcedRequest {
  readonly scenario: "penalty_forced";
  readonly side: PenaltySide;
  readonly kickerZone: PenaltyTargetZone;
  readonly keeperZone: PenaltyTargetZone;
  readonly shooterOvr: number;
  readonly keeperOvr: number;
  readonly keeperSaver: boolean;
  readonly seed?: number;
}

export interface QaMatchSimulationRequest {
  readonly scenario: "match_simulation";
  readonly homeOvr: number;
  readonly awayOvr: number;
  readonly formation: TacticalFormation;
  readonly mentality: TacticalMentality;
  readonly markingStyle: MarkingStyle;
  readonly attackFocus: AttackFocus;
  readonly pitchCondition: number;
  readonly ticketPriceTier: TicketPriceTier;
  readonly climateZone: ClimateZone;
  readonly month: number;
  readonly seed?: number;
}

export interface QaClimateAuditRequest {
  readonly scenario: "climate_audit";
  readonly climateZone: ClimateZone;
  readonly hemisphere: Hemisphere;
  readonly month: number;
  readonly sampleSize: number;
  readonly seed?: number;
}

export interface QaTacticsAuditRequest {
  readonly scenario: "tactics_audit";
  readonly position: Position;
  readonly slotPosition: Position;
  readonly formation: TacticalFormation;
  readonly pace: number;
  readonly shooting: number;
  readonly passing: number;
  readonly dribbling: number;
  readonly defending: number;
  readonly physical: number;
  readonly trainingFocus: TrainingFocus;
  readonly simulateRetirement: boolean;
}

export interface QaEconomyAdversityRequest {
  readonly scenario: "economy_adversity";
  readonly missedMonths: number;
  readonly clubTier: "small" | "medium" | "giant";
  readonly stadiumCapacity: number;
  readonly reputation: number;
  readonly initialBalance: number;
  readonly ticketPriceTier: TicketPriceTier;
}

export interface QaTransferSuiteRequest {
  readonly scenario: "transfer_suite";
  readonly contractType: "permanent" | "loan";
  readonly offeredFee: number;
  readonly installments: number;
  readonly signingBonus: number;
  readonly offeredWage: number;
  readonly squadRole: "key" | "starter" | "rotation" | "prospect";
  readonly transferListing: "none" | "sale" | "loan";
  readonly simulateTransferban: boolean;
  readonly triggerAppearances: number;
}

export interface QaCalendarSeasonRequest {
  readonly scenario: "calendar_season";
  readonly baseYear: number;
  readonly seasonsToSimulate: number;
  readonly testFriendlyConflict: boolean;
}

export interface QaAwardsBoardRequest {
  readonly scenario: "awards_board";
  readonly leaguePosition: number;
  readonly clubReputation: number;
  readonly balance: number;
  readonly missedPayments: number;
  readonly titles: {
    readonly world: number;
    readonly continental: number;
    readonly national: number;
    readonly cup: number;
    readonly state: number;
  };
}

export interface QaSecurityChecksRequest {
  readonly scenario: "security_checks";
  readonly password: string;
  readonly textInput: string;
  readonly honeypotTrap: string;
  readonly elapsedMs: number;
}

export type QaScenarioRequest =
  | QaPenaltyShootoutRequest
  | QaPenaltyForcedRequest
  | QaMatchSimulationRequest
  | QaClimateAuditRequest
  | QaTacticsAuditRequest
  | QaEconomyAdversityRequest
  | QaTransferSuiteRequest
  | QaCalendarSeasonRequest
  | QaAwardsBoardRequest
  | QaSecurityChecksRequest;

export interface QaScenarioResponse {
  readonly ok: true;
  readonly scenario: QaScenarioRequest["scenario"];
  readonly summary: string;
  readonly data: Record<string, unknown>;
}

