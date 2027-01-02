import type { StandingRow } from "@/domain/entities/competition";

export type StateCode =
  | "AC"
  | "AL"
  | "AM"
  | "AP"
  | "BA"
  | "CE"
  | "DF"
  | "ES"
  | "GO"
  | "MA"
  | "MG"
  | "MS"
  | "MT"
  | "PA"
  | "PB"
  | "PE"
  | "PI"
  | "PR"
  | "RJ"
  | "RN"
  | "RO"
  | "RR"
  | "RS"
  | "SC"
  | "SE"
  | "SP"
  | "TO";

export type BrazilianRegionName =
  | "Sudeste"
  | "Sul"
  | "Nordeste"
  | "Norte"
  | "Centro-Oeste";

export type TiebreakerCriterion =
  | "points"
  | "wins"
  | "goal_diff"
  | "goals_for"
  | "goals_against_asc"
  | "head_to_head"
  | "red_cards_asc"
  | "yellow_cards_asc"
  | "draw";

export type KnockoutTieBreaker =
  | "penalties"
  | "campaign_advantage"
  | "extra_time_then_penalties";

export type KnockoutStageName =
  | "repescagem"
  | "quarter"
  | "semi"
  | "final"
  | "third_place"
  | "fifth_place"
  | "relegation_playoff"
  | "turn1_playoff"
  | "turn1_semi"
  | "turn1_final"
  | "turn2_playoff"
  | "turn2_semi"
  | "turn2_final"
  | "overall_final"
  | "secondary_semi"
  | "secondary_final";

export type KnockoutHomeAdvantage =
  | "better_campaign_single"
  | "better_campaign_second_leg"
  | "neutral";

export type KnockoutPairingMode =
  | "olympic_overall"
  | "within_group"
  | "cross_group"
  | "bye_seeded"
  | "reseed_overall";

export interface KnockoutStageRule {
  readonly stage: KnockoutStageName;
  readonly legs: 1 | 2;
  readonly tieBreaker: KnockoutTieBreaker;
  readonly homeAdvantage: KnockoutHomeAdvantage;
  readonly pairingMode: KnockoutPairingMode;
  readonly extraTime: boolean;
  readonly awayGoalsRule: boolean;
}

export type FirstPhaseFormat =
  | { readonly kind: "single_table_rr"; readonly turns: 1 | 2 }
  | {
      readonly kind: "pots_swiss_single_table";
      readonly potCount: 4;
      readonly potSize: 4;
      readonly ownPotMatches: 3;
      readonly crossPotMatches: 5;
    }
  | {
      readonly kind: "groups_cross_play";
      readonly groupCount: number;
      readonly groupSizes: readonly number[];
      readonly turns: 1;
      readonly rankingMode: "per_group" | "overall";
    }
  | {
      readonly kind: "groups_intra_play";
      readonly groupCount: number;
      readonly groupSizes: readonly number[];
      readonly turns: 1;
    }
  | {
      readonly kind: "two_turns_with_groups";
      readonly groupCount: 2;
      readonly groupSizes: readonly [4, 4];
      readonly turn1Mode: "cross_group";
      readonly turn2Mode: "intra_group";
      readonly leaderByeToSemi: true;
    };

export interface SecondGroupPhaseRule {
  readonly kind: "cearense_second_phase";
  readonly groupCount: 2;
  readonly groupSize: 3;
  readonly crossPlay: true;
  readonly qualifyPerGroup: 2;
  readonly fifthPlacePlayoff: true;
}

export type QualificationRule =
  | { readonly mode: "top_overall"; readonly count: number }
  | { readonly mode: "top_per_group"; readonly perGroup: number }
  | {
      readonly mode: "group_leaders_plus_best_runners_up";
      readonly leaders: number;
      readonly bestRunnersUp: number;
    }
  | {
      readonly mode: "bye_plus_playoff";
      readonly directToSemi: number;
      readonly playoffFromRank: number;
      readonly playoffToRank: number;
      readonly playoffStage: "quarter" | "repescagem";
    }
  | { readonly mode: "two_turn_champions" };

export type RelegationRule =
  | {
      readonly kind: "direct_bottom_overall";
      readonly count: number;
      readonly immuneTurnChampions?: boolean;
    }
  | {
      readonly kind: "relegation_quadrangular";
      readonly fromPerGroupBottom: number;
      readonly turns: 1 | 2;
      readonly relegatedCount: number;
      readonly name: string;
    }
  | {
      readonly kind: "relegation_playoff_pairs";
      readonly pairs: readonly (readonly [number, number])[];
      readonly legs: 1 | 2;
      readonly tieBreaker: KnockoutTieBreaker;
      readonly directBottomCount: number;
      readonly name: string;
    };

export interface SecondaryTrophyRule {
  readonly id: string;
  readonly name: string;
  readonly kind:
    | "first_phase_leader"
    | "turn_champion"
    | "rank_playoff_5_to_8"
    | "qf_losers_cup";
}

export interface StateBerthsRule {
  readonly copaDoBrasilSlots: number;
  readonly serieDSlots: number;
  readonly regionalCup: "Copa do Nordeste" | "Copa Verde" | null;
  readonly regionalCupSlots: number;
}

export interface StateChampionshipRegulation {
  readonly stateCode: StateCode;
  readonly region: BrazilianRegionName;
  readonly name: string;
  readonly federation: string;
  readonly seasonYear: 2026;
  readonly clubCount: number;
  readonly points: { readonly win: 3; readonly draw: 1; readonly loss: 0 };
  readonly tiebreakers: readonly TiebreakerCriterion[];
  readonly firstPhase: FirstPhaseFormat;
  readonly secondGroupPhase?: SecondGroupPhaseRule;
  readonly qualification: QualificationRule;
  readonly knockoutStages: readonly KnockoutStageRule[];
  readonly thirdPlaceMatch?: KnockoutStageRule;
  readonly relegation: RelegationRule;
  readonly secondaryTrophies: readonly SecondaryTrophyRule[];
  readonly berths: StateBerthsRule;
  readonly lowerDivisionName: string;
  readonly summaryLabel: string;
}

export interface StateGroupTable {
  readonly groupId: string;
  readonly name: string;
  readonly clubIds: readonly string[];
  readonly standings: readonly StandingRow[];
}

export type StateTournamentPhase =
  | "phase1"
  | "phase2_groups"
  | "turn1_groups"
  | "turn1_knockout"
  | "turn2_groups"
  | "turn2_knockout"
  | "knockout"
  | "overall_final"
  | "completed";

export interface StateBerthsResult {
  readonly copaDoBrasil: readonly string[];
  readonly serieD: readonly string[];
  readonly regionalCup: readonly string[];
}

export interface StateSeasonState {
  readonly stateCode: StateCode;
  readonly phase: StateTournamentPhase;
  readonly groups: readonly StateGroupTable[];
  readonly phase2Groups?: readonly StateGroupTable[];
  readonly turn1Groups?: readonly StateGroupTable[];
  readonly turn2Groups?: readonly StateGroupTable[];
  readonly relegationTable?: StateGroupTable;
  readonly turn1ChampionClubId?: string | null;
  readonly turn2ChampionClubId?: string | null;
  readonly secondaryTrophyWinners: Readonly<Record<string, string>>;
  readonly runnerUpClubId?: string | null;
  readonly thirdPlaceClubId?: string | null;
  readonly fifthPlaceClubId?: string | null;
  readonly relegatedClubIds: readonly string[];
  readonly berths?: StateBerthsResult;
}

