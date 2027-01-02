export type PressInterviewTrigger =
  | "presentation"
  | "post_match_win"
  | "post_match_draw"
  | "post_match_loss"
  | "financial_pressure"
  | "youth_spotlight"
  | "title_race";

export type PressInterviewTone =
  | "ambitious"
  | "protective"
  | "demanding"
  | "humble"
  | "diplomatic";

export interface PressInterviewImpact {
  readonly fanConfidenceDelta: number;
  readonly boardConfidenceDelta: number;
  readonly squadMoraleDelta: number;
}

export interface PressInterviewOption {
  readonly id: string;
  readonly tone: PressInterviewTone;
  readonly label: string;
  readonly quote: string;
  readonly impact: PressInterviewImpact;
  readonly headlineSuffix: string;
}

export interface PressInterview {
  readonly id: string;
  readonly createdDate: string;
  readonly trigger: PressInterviewTrigger;
  readonly outlet: string;
  readonly journalist: string;
  readonly contextLabel: string;
  readonly question: string;
  readonly options: readonly PressInterviewOption[];
  readonly status: "pending" | "answered";
  readonly chosenOptionId?: string;
  readonly answeredDate?: string;
  readonly appliedImpact?: PressInterviewImpact;
}

