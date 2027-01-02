import type { DispatchScoutInput } from "@/application/use-cases/dispatch-scout.use-case";
import type { EditPlayerInput } from "@/application/use-cases/edit-player.use-case";
import type { RealisticRenewalInput } from "@/application/use-cases/manage-contract.use-case";
import type { NegotiateTransferInput } from "@/application/use-cases/negotiate-transfer.use-case";
import type { StartStadiumRenovationInput } from "@/application/use-cases/manage-stadium-renovation.use-case";
import type { ScheduleStadiumEventInput } from "@/application/use-cases/schedule-stadium-event.use-case";
import type { Achievement } from "@/domain/entities/award";
import type {
  Club,
  StadiumProfile,
  TicketPriceTier,
  TrainingFocus,
} from "@/domain/entities/club";
import type { StandingRow } from "@/domain/entities/competition";
import type { Fixture, MatchEvent, MatchWeatherSnapshot } from "@/domain/entities/fixture";
import type { ManagerEmail } from "@/domain/entities/inbox";
import type { YouthInvestmentLevel } from "@/domain/entities/player";
import type { GameSave } from "@/domain/entities/save";
import type { BankCreditProfile } from "@/domain/services/bank-credit-service";
import type { BoardEvaluation } from "@/domain/services/board-service";
import type { BrasfootRankingsSummary } from "@/domain/services/brasfoot-rankings-service";
import type { ClubMomentumProfile } from "@/domain/services/club-progression-service";
import type {
  BankLoanOffer,
  SponsorOffer,
  StadiumEventPreset,
} from "@/domain/services/realistic-offers-service";
import type { TemporaryVenueOffer } from "@/domain/services/stadium-renovation-service";
import type {
  PitchSector,
  PositionFit,
} from "@/domain/services/lineup-service";
import type {
  AttackFocus,
  MarkingStyle,
  PenaltyMissVariant,
  PenaltySide,
  PenaltyTargetZone,
  Position,
  SponsorshipSlot,
  TacticalFormation,
  TacticalMentality,
} from "@/domain/types/enums";

export interface FormationSlotTemplateDto {
  readonly index: number;
  readonly roleLabel: Position;
  readonly preferredPositions: readonly Position[];
  readonly sector: PitchSector;
  readonly xPercent: number;
  readonly yPercent: number;
  readonly defaultNumber: number;
}

export interface SquadPitchSlotDto {
  readonly index: number;
  readonly roleLabel: Position;
  readonly sector: PitchSector;
  readonly xPercent: number;
  readonly yPercent: number;
  readonly playerId: string | null;
  readonly shirtNumber: number;
  readonly fit: PositionFit;
}

export interface SquadRatingsDto {
  readonly overall: number;
  readonly attack: number;
  readonly midfield: number;
  readonly defense: number;
}

export interface SquadRolesDto {
  readonly captainId: string | null;
  readonly freeKickTakerId: string | null;
  readonly cornerTakerId: string | null;
}

export interface SquadLineupViewDto {
  readonly formation: TacticalFormation;
  readonly formationLabel?: string;
  readonly isCustomFormation?: boolean;
  readonly slots: readonly SquadPitchSlotDto[];
  readonly orderedStarterIds: readonly string[];
  readonly orderedBenchIds?: readonly string[];
  readonly shirtNumbersByPlayerId: Readonly<Record<string, number>>;
  readonly ratings: SquadRatingsDto;
  readonly roles: SquadRolesDto;
}

export interface LivePenaltyDecisionDto {
  readonly penaltyMinute: number;
  readonly side?: PenaltySide;
  readonly kickerId: string;
  readonly kickerName: string;
  readonly scored: boolean;
  readonly outcome: "goal" | "saved" | "missed";
  readonly originallyScored: boolean;
  readonly originalOutcomeMinute: number;
  readonly originalScorerId: string | null;
  readonly description: string;
}

export interface ResolveLivePenaltyResponseDto {
  readonly scored: boolean;
  readonly outcome: "goal" | "saved" | "missed";
  readonly kickerZone: PenaltyTargetZone;
  readonly keeperZone: PenaltyTargetZone;
  readonly missVariant: PenaltyMissVariant | null;
  readonly conversionChance: number;
  readonly description: string;
}

export interface ScoutedPlayerView {
  readonly known: boolean;
  readonly ovrLabel: string;
  readonly potLabel: string;
}

export interface SlotSponsorOffers {
  readonly slot: SponsorshipSlot;
  readonly offers: readonly SponsorOffer[];
}

export interface GameFinancesViewDto {
  readonly momentum: ClubMomentumProfile;
  readonly creditProfile: BankCreditProfile;
  readonly loanOffers: readonly BankLoanOffer[];
  readonly sponsorGroups: readonly SlotSponsorOffers[];
  readonly pendingSponsorEmails: readonly ManagerEmail[];
  readonly pendingEventEmails: readonly ManagerEmail[];
  readonly canSelfScheduleEvents: boolean;
  readonly unlockedEvents: readonly StadiumEventPreset[];
  readonly lockedEvents: readonly StadiumEventPreset[];
  readonly estimatedEventRevenueById: Readonly<Record<string, number>>;
  readonly pitchRepairCost: number;
  readonly freeEventDates: readonly string[];
  readonly maxStadiumCapacity: number;
  readonly stadiumProfile: StadiumProfile;
  readonly temporaryVenueOffers: readonly TemporaryVenueOffer[];
  readonly activeProjectProgress: {
    readonly percent: number;
    readonly daysRemaining: number;
  } | null;
}

export interface GameDerivedViewDto {
  readonly chemistry: number;
  readonly unreadInboxCount: number;
  readonly fanConfidence: number;
  readonly avgSquadMorale: number;
  readonly pendingInterviewCount: number;
  readonly sortedStandingsBySeasonId: Readonly<Record<string, readonly StandingRow[]>>;
  readonly board: BoardEvaluation;
  readonly youthCosts: {
    readonly upgradeCost: number;
    readonly sub17Cost: number;
    readonly sub20Cost: number;
    readonly focusedCost: number;
    readonly eliteCost: number;
    readonly monthlyUpkeepCost: number;
    readonly reopenCost: number;
  };
  readonly scoutCosts: {
    readonly quickScoutCost: number;
    readonly mission14: number;
    readonly mission30: number;
    readonly mission60: number;
  };
  readonly scoutedPlayers: Readonly<Record<string, ScoutedPlayerView>>;
  readonly finances: GameFinancesViewDto | null;
  readonly squadLineup: SquadLineupViewDto | null;
  readonly brasfootRankings?: BrasfootRankingsSummary;
}

export interface LiveRoundGoalEventDto {
  readonly minute: number;
  readonly side: "home" | "away";
  readonly scorerName: string;
}

export interface LiveRoundMatchDto {
  readonly fixtureId: string;
  readonly competitionName: string;
  readonly isUserMatch: boolean;
  readonly isSameCompetition: boolean;
  readonly homeName: string;
  readonly awayName: string;
  readonly homeAssetKey?: string;
  readonly awayAssetKey?: string;
  readonly homePrimaryColor: string;
  readonly homeSecondaryColor: string;
  readonly awayPrimaryColor: string;
  readonly awaySecondaryColor: string;
  readonly homeGoals: number;
  readonly awayGoals: number;
  readonly penaltyHomeGoals: number | null;
  readonly penaltyAwayGoals: number | null;
  readonly goalEvents: readonly LiveRoundGoalEventDto[];
}

export interface LiveMatchSessionDto {
  readonly fixture: Fixture;
  readonly homeClub: Club;
  readonly awayClub: Club;
  readonly targetDate: string;
  readonly finalHomeGoals: number;
  readonly finalAwayGoals: number;
  readonly penaltyHomeGoals: number | null;
  readonly penaltyAwayGoals: number | null;
  readonly homePossession: number;
  readonly homeShots: number;
  readonly awayShots: number;
  readonly homeXg: number;
  readonly awayXg: number;
  readonly stage: string;
  readonly weather: MatchWeatherSnapshot;
  readonly events: readonly MatchEvent[];
  readonly competitionName: string;
  readonly isUserHome: boolean;
  readonly simulatedRoundSave: GameSave;
  readonly roundSummary: readonly LiveRoundMatchDto[];
  readonly formationLayouts?: Readonly<
    Record<TacticalFormation, readonly FormationSlotTemplateDto[]>
  >;
  readonly userLineup?: SquadLineupViewDto;
  readonly opponentLineup?: SquadLineupViewDto;
  readonly attendance?: number;
  readonly gateRevenue?: number;
}

export type GameCommand =
  | {
      readonly type: "update_tactics";
      readonly formation: TacticalFormation;
      readonly mentality: TacticalMentality;
      readonly starterIds: readonly string[];
      readonly benchIds?: readonly string[];
      readonly markingStyle?: MarkingStyle;
      readonly attackFocus?: AttackFocus;
      readonly clearCustomSlots?: boolean;
    }
  | {
      readonly type: "update_bench";
      readonly benchIds: readonly string[];
    }
  | {
      readonly type: "update_roles";
      readonly captainId: string | null;
      readonly freeKickTakerId: string | null;
      readonly cornerTakerId: string | null;
    }
  | {
      readonly type: "auto_pick_lineup";
      readonly formation?: TacticalFormation;
    }
  | {
      readonly type: "move_slot_zone";
      readonly slotIndex: number;
      readonly zoneId: string;
    }
  | {
      readonly type: "save_tactic_preset";
      readonly name: string;
    }
  | {
      readonly type: "load_tactic_preset";
      readonly presetId: string;
    }
  | {
      readonly type: "delete_tactic_preset";
      readonly presetId: string;
    }
  | {
      readonly type: "toggle_default_lineup";
      readonly enabled: boolean;
    }
  | {
      readonly type: "update_training_focus";
      readonly focus: TrainingFocus;
    }
  | {
      readonly type: "set_ticket_price";
      readonly tier: TicketPriceTier;
    }
  | {
      readonly type: "schedule_friendly";
      readonly opponentClubId: string;
      readonly matchDate: string;
    }
  | {
      readonly type: "retire_and_promote";
      readonly playerId: string;
      readonly youthName?: string;
    }
  | {
      readonly type: "set_player_transfer_status";
      readonly playerId: string;
      readonly listing: "none" | "sale" | "loan";
    }
  | { readonly type: "renew_contract_classic"; readonly playerId: string }
  | { readonly type: "renew_contract_realistic"; readonly input: RealisticRenewalInput }
  | { readonly type: "exercise_loan_option"; readonly contractId: string }
  | { readonly type: "negotiate_transfer"; readonly input: NegotiateTransferInput }
  | { readonly type: "sell_player"; readonly playerId: string }
  | { readonly type: "take_loan"; readonly offer: BankLoanOffer }
  | { readonly type: "repay_loan"; readonly loanId: string }
  | { readonly type: "sign_sponsor"; readonly offer: SponsorOffer }
  | {
      readonly type: "schedule_event";
      readonly input: Omit<ScheduleStadiumEventInput, "clubId">;
    }
  | { readonly type: "repair_pitch" }
  | { readonly type: "expand_stadium" }
  | {
      readonly type: "start_stadium_renovation";
      readonly input: StartStadiumRenovationInput;
    }
  | {
      readonly type: "negotiate_temporary_stadium";
      readonly venueId: string;
    }
  | {
      readonly type: "dispatch_scout";
      readonly input: Omit<DispatchScoutInput, "clubId">;
    }
  | { readonly type: "quick_scout_player"; readonly playerId: string }
  | { readonly type: "upgrade_youth" }
  | { readonly type: "recruit_youth"; readonly category: "sub17" | "sub20" }
  | { readonly type: "promote_youth"; readonly playerId: string }
  | {
      readonly type: "invest_youth_player";
      readonly playerId: string;
      readonly level: YouthInvestmentLevel;
    }
  | { readonly type: "dismiss_youth_player"; readonly playerId: string }
  | { readonly type: "close_youth_academy" }
  | { readonly type: "reopen_youth_academy" }
  | { readonly type: "edit_player"; readonly input: EditPlayerInput }
  | { readonly type: "create_custom_player"; readonly input: EditPlayerInput }
  | { readonly type: "mark_email_read"; readonly emailId: string }
  | { readonly type: "mark_all_emails_read" }
  | {
      readonly type: "respond_inbox_offer";
      readonly emailId: string;
      readonly decision: "accept" | "decline";
    }
  | {
      readonly type: "answer_press_interview";
      readonly interviewId: string;
      readonly optionId: string;
    };

import type {
  MarketListingStatus,
  TransferCounterOffer,
  WillingnessLevel,
} from "@/domain/services/transfer-market-service";

export interface MarketSearchFiltersDto {
  readonly query?: string;
  readonly position?: string; // "ALL" or Position
  readonly listingStatus?: "all" | MarketListingStatus | "expiring";
  readonly willingness?: "all" | "interested";
  readonly nationality?: string; // "ALL" or country code
  readonly ageBracket?: "all" | "u21" | "prime" | "veteran";
  readonly minOvr?: number;
  readonly maxPrice?: number;
  readonly sortBy?: "ovr" | "potential" | "price_asc" | "age_asc" | "willingness";
  readonly limit?: number;
}

export interface MarketPlayerListingDto {
  readonly playerId: string;
  readonly clubId: string | null;
  readonly clubName: string;
  readonly clubAssetKey?: string;
  readonly clubPrimaryColor: string;
  readonly clubSecondaryColor: string;
  readonly name: string;
  readonly age: number;
  readonly nationalityCode: string;
  readonly primaryPosition: Position;
  readonly overall: number;
  readonly potential: number;
  readonly known: boolean;
  readonly ovrLabel: string;
  readonly potLabel: string;
  readonly marketValue: number;
  readonly wage: number;
  readonly morale: number;
  readonly contractEndDate: string;
  readonly contractMonthsRemaining: number;
  readonly listingStatus: MarketListingStatus;
  readonly willingnessScore: number;
  readonly willingnessLevel: WillingnessLevel;
  readonly willingnessReasons: readonly string[];
  readonly askingFeeMin: number;
  readonly askingFeeFair: number;
  readonly loanFeeFair: number;
  readonly demandedWage: number;
  readonly demandedSigningBonus: number;
}

export interface MarketSearchResponseDto {
  readonly totalMatches: number;
  readonly countries: readonly string[];
  readonly listings: readonly MarketPlayerListingDto[];
}

export type ClubTacticsCommand = Extract<
  GameCommand,
  {
    type:
      | "update_tactics"
      | "update_bench"
      | "update_roles"
      | "auto_pick_lineup"
      | "move_slot_zone"
      | "save_tactic_preset"
      | "load_tactic_preset"
      | "delete_tactic_preset"
      | "toggle_default_lineup"
      | "update_training_focus";
  }
>;

export interface ClubTacticsResultDto {
  readonly ok: true;
  readonly tactics: Club["tactics"];
  readonly trainingFocus?: TrainingFocus;
  readonly squadLineup: SquadLineupViewDto;
  readonly chemistry: number;
  readonly toast: string;
}

export interface GameCommandResponseDto {
  readonly ok: boolean;
  readonly save: GameSave;
  readonly view: GameDerivedViewDto;
  readonly unlockedAchievements: readonly Achievement[];
  readonly newlyUnlocked: readonly Achievement[];
  readonly toast?: string;
  readonly error?: string;
  readonly counterOffer?: TransferCounterOffer;
  readonly soundEffect?: "deal_signed";
}
