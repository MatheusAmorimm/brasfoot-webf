import type { GameSave } from "@/domain/entities/save";

export interface SaveSummaryDto {
  readonly id: string;
  readonly name: string;
  readonly gameMode: "classic" | "realistic";
  readonly currentDate: string;
  readonly userClubId: string | null;
  readonly clubName: string;
  readonly clubAssetKey?: string;
  readonly primaryColor: string;
  readonly secondaryColor: string;
  readonly natLeagueName: string | null;
  readonly stateLeagueName: string | null;
  readonly balance: number;
}

export function extractSaveSummary(save: GameSave): SaveSummaryDto {
  const userClub = save.userClubId
    ? save.world.clubs.find((c) => c.id === save.userClubId)
    : undefined;
  const natLeague = userClub?.leagueId
    ? save.world.leagues.find((l) => l.id === userClub.leagueId)
    : undefined;
  const stateLeague = userClub?.stateLeagueId
    ? save.world.leagues.find((l) => l.id === userClub.stateLeagueId)
    : undefined;

  return {
    id: save.id,
    name: save.name,
    gameMode: save.gameMode,
    currentDate: save.currentDate,
    userClubId: save.userClubId,
    clubName: userClub?.name ?? "Clube",
    clubAssetKey: userClub?.assetKey,
    primaryColor: userClub?.primaryColor ?? "#16a34a",
    secondaryColor: userClub?.secondaryColor ?? "#ffffff",
    natLeagueName: natLeague?.name ?? null,
    stateLeagueName: stateLeague?.name ?? null,
    balance: userClub?.finances.balance ?? 0,
  };
}

