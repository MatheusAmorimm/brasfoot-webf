import type { AwardType, NewsCategory } from "@/domain/types/enums";

export interface AwardRecord {
  readonly id: string;
  readonly seasonId: string | null;
  readonly leagueId: string | null;
  readonly awardType: AwardType;
  readonly periodLabel: string;
  readonly awardedDate: string;
  readonly winnerPlayerId: string | null;
  readonly winnerClubId: string | null;
  readonly winnerName: string;
  readonly lineUpPlayerIds?: readonly string[];
  readonly metricValue?: number;
}

export interface NewsHeadline {
  readonly id: string;
  readonly publishedDate: string;
  readonly category: NewsCategory;
  readonly title: string;
  readonly body: string;
  readonly relatedClubId: string | null;
}

export interface Achievement {
  readonly id: string;
  readonly key: string;
  readonly title: string;
  readonly description: string;
  readonly unlockedAt: string | null;
}

