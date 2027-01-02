import type { SponsorshipSlot, StadiumEventType } from "@/domain/types/enums";

export interface MandatoryBuyTrigger {
  readonly minAppearances?: number;
  readonly minGoals?: number;
  readonly triggerFee: number;
  readonly currentAppearances: number;
  readonly currentGoals: number;
}

export interface TransferPerformanceBonus {
  readonly minAppearances?: number;
  readonly minGoals?: number;
  readonly bonusFee: number;
  readonly paid: boolean;
}

export interface TransferContract {
  readonly id: string;
  readonly playerId: string;
  readonly fromClubId: string | null;
  readonly toClubId: string;
  readonly contractType: "permanent" | "loan";
  readonly totalFee: number;
  readonly remainingInstallments: number;
  readonly installmentAmount: number;
  readonly sellOnPercentage: number;
  readonly wageSplitPercentage: number; // % paid by receiving club
  readonly buyOptionFee: number | null;
  readonly mandatoryBuyTrigger: MandatoryBuyTrigger | null;
  readonly performanceBonus?: TransferPerformanceBonus | null;
  readonly status: "active" | "triggered" | "completed" | "cancelled";
  readonly createdDate: string;
}

export interface BankLoan {
  readonly id: string;
  readonly clubId: string;
  readonly bankName: string;
  readonly principal: number;
  readonly remainingBalance: number;
  readonly monthlyInterestRate: number;
  readonly monthlyPayment: number;
  readonly remainingMonths: number;
  readonly startDate: string;
  readonly active: boolean;
}

export type SponsorGoalType =
  | "avoid_relegation"
  | "top_half"
  | "qualify_knockout"
  | "top_four"
  | "win_title"
  | "promotion"
  | "home_wins"
  | "goals_scored";

export interface SponsorGoal {
  readonly type: SponsorGoalType;
  readonly title: string;
  readonly description: string;
  readonly targetValue?: number;
}

export interface Sponsorship {
  readonly id: string;
  readonly clubId: string;
  readonly slot: SponsorshipSlot;
  readonly sponsorName: string;
  readonly annualValue: number;
  readonly performanceBonus: number;
  readonly goal?: SponsorGoal;
  readonly startDate: string;
  readonly endDate: string;
  readonly active: boolean;
}

export interface StadiumEvent {
  readonly id: string;
  readonly clubId: string;
  readonly eventName: string;
  readonly eventType: StadiumEventType;
  readonly eventDate: string; // YYYY-MM-DD
  readonly revenue: number;
  readonly pitchWear: number; // 1-50
  readonly processed: boolean;
}

