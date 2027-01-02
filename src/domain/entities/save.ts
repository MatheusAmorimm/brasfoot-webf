import type { AwardRecord, NewsHeadline } from "@/domain/entities/award";
import type { Club } from "@/domain/entities/club";
import type { League, Region, Season } from "@/domain/entities/competition";
import type {
  BankLoan,
  Sponsorship,
  StadiumEvent,
  TransferContract,
} from "@/domain/entities/economy";
import type { Fixture, MatchLog } from "@/domain/entities/fixture";
import type { ManagerEmail } from "@/domain/entities/inbox";
import type { InternationalTournament } from "@/domain/entities/international";
import type { Player, PlayerAttributes, PlayerHistorySnapshot } from "@/domain/entities/player";
import type { PressInterview } from "@/domain/entities/press-interview";
import type { ScoutMission } from "@/domain/entities/scouting";
import type { GameMode, PlayStyle, Position, PreferredFoot } from "@/domain/types/enums";

export interface CreatePlayerOverridePayload {
  readonly primaryPosition: Position;
  readonly nationalityCode: string;
  readonly preferredFoot: PreferredFoot;
  readonly playStyles: readonly PlayStyle[];
  readonly attributes: PlayerAttributes;
  readonly clubName?: string;
}

export interface TransferOverride {
  readonly id: string;
  readonly playerId: string;
  readonly playerName: string;
  readonly fromClubId: string | null;
  readonly toClubId: string | null;
  readonly overrideType:
    | "transfer"
    | "free_agent"
    | "attribute_update"
    | "contract_update";
  readonly fee: number;
  readonly notes: string | null;
  readonly effectiveDate: string;
  readonly patch?: Partial<Pick<Player, "age" | "overall" | "potential" | "wage">> & {
    readonly createPlayer?: CreatePlayerOverridePayload;
  };
}

export interface SaveWorldState {
  readonly regions: readonly Region[];
  readonly leagues: readonly League[];
  readonly seasons: readonly Season[];
  readonly clubs: readonly Club[];
  readonly players: readonly Player[];
  readonly playerHistory: readonly PlayerHistorySnapshot[];
  readonly contracts: readonly TransferContract[];
  readonly sponsorships: readonly Sponsorship[];
  readonly loans: readonly BankLoan[];
  readonly stadiumEvents: readonly StadiumEvent[];
  readonly fixtures: readonly Fixture[];
  readonly matchLogs: readonly MatchLog[];
  readonly awards: readonly AwardRecord[];
  readonly news: readonly NewsHeadline[];
  readonly scoutMissions?: readonly ScoutMission[];
  readonly scoutedPlayerIds?: readonly string[];
  readonly internationalTournaments?: readonly InternationalTournament[];
  readonly inbox?: readonly ManagerEmail[];
  readonly pressInterviews?: readonly PressInterview[];
}

export interface GameSave {
  readonly id: string;
  readonly name: string;
  readonly managerName?: string;
  readonly gameMode: GameMode;
  readonly currentDate: string; // YYYY-MM-DD
  readonly userClubId: string | null;
  readonly boardConfidence: number;
  readonly fanConfidence?: number;
  readonly activeCountryCodes: readonly string[];
  readonly rngState: number;
  readonly snapshotVersion: number;
  readonly world: SaveWorldState;
}

