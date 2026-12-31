import type { SponsorOffer } from "@/domain/services/realistic-offers-service";
import type { StadiumEventType } from "@/domain/types/enums";

export type ManagerEmailCategory =
  | "welcome"
  | "sponsor_offer"
  | "stadium_event_offer"
  | "bank_credit"
  | "board"
  | "press";

export type ManagerEmailActionStatus =
  | "none"
  | "pending"
  | "accepted"
  | "declined"
  | "expired";

export interface StadiumEventOffer {
  readonly id: string;
  readonly presetId: string;
  readonly promoterName: string;
  readonly eventName: string;
  readonly eventType: StadiumEventType;
  readonly suggestedDate: string; // YYYY-MM-DD
  readonly revenue: number;
  readonly pitchWear: number;
  readonly minStadiumLevel: 1 | 2 | 3 | 4 | 5;
}

export interface ManagerEmail {
  readonly id: string;
  readonly date: string; // YYYY-MM-DD
  readonly senderName: string;
  readonly senderRole: string;
  readonly subject: string;
  readonly body: string;
  readonly category: ManagerEmailCategory;
  readonly read: boolean;
  readonly actionStatus: ManagerEmailActionStatus;
  readonly expiresOnDate?: string | null;
  readonly sponsorOffer?: SponsorOffer | null;
  readonly eventOffer?: StadiumEventOffer | null;
}

