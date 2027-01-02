import type {
  AttackFocus,
  MarkingStyle,
  Position,
  TacticalFormation,
  TacticalMentality,
} from "@/domain/types/enums";

export type TrainingFocus = "primary" | "secondary" | "assistant";
export type TicketPriceTier = "low" | "normal" | "high" | "final";

export interface CustomPitchSlot {
  readonly index: number;
  readonly zoneId: string;
  readonly roleLabel: Position;
  readonly sector: "GK" | "DEF" | "MID" | "ATT";
  readonly xPercent: number;
  readonly yPercent: number;
  readonly defaultNumber: number;
}

export interface SavedTacticPreset {
  readonly id: string;
  readonly name: string;
  readonly formation: TacticalFormation;
  readonly mentality: TacticalMentality;
  readonly markingStyle?: MarkingStyle;
  readonly attackFocus?: AttackFocus;
  readonly customSlots?: readonly CustomPitchSlot[];
}

export interface ClubTactics {
  readonly formation: TacticalFormation;
  readonly mentality: TacticalMentality;
  readonly markingStyle?: MarkingStyle;
  readonly attackFocus?: AttackFocus;
  readonly starterIds: readonly string[];
  readonly benchIds?: readonly string[];
  readonly captainId: string | null;
  readonly freeKickTakerId?: string | null;
  readonly cornerTakerId?: string | null;
  readonly slotOrdered?: boolean;
  readonly customSlots?: readonly CustomPitchSlot[];
  readonly savedTactics?: readonly SavedTacticPreset[];
  readonly useDefaultLineup?: boolean;
}

export interface ClubCreditHistory {
  readonly score: number; // 0-1000
  readonly loansRepaidCount: number;
  readonly installmentsPaidOnTime: number;
  readonly missedLoanPayments: number;
}

export interface ClubFinances {
  readonly balance: number;
  readonly totalDebt: number;
  readonly monthlyWageBill: number;
  readonly missedPayments: number;
  readonly transferbanUntil: string | null; // YYYY-MM-DD
  readonly ffpPointsDeducted: number;
  readonly creditHistory?: ClubCreditHistory;
}

export interface Club {
  readonly id: string;
  readonly regionId: string;
  readonly leagueId: string | null;
  readonly stateLeagueId?: string | null;
  readonly stateCode: string | null;
  readonly slug: string;
  readonly assetKey?: string;
  readonly name: string;
  readonly primaryColor: string;
  readonly secondaryColor: string;
  readonly stadiumName: string;
  readonly stadiumCapacity: number;
  readonly stadiumNamingRights: string | null;
  readonly pitchCondition: number; // 0-100
  readonly coachName: string;
  readonly reputation: number; // 1-100
  readonly youthLevel: number; // 1-100
  readonly cohesion: number; // 0-100
  readonly finances: ClubFinances;
  readonly tactics: ClubTactics;
  readonly trainingFocus?: TrainingFocus;
  readonly ticketPriceTier?: TicketPriceTier;
  readonly youthAcademyClosed?: boolean;
}

