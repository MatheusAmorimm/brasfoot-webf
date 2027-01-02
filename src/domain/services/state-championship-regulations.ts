import type {
  StateChampionshipRegulation,
  StateCode,
} from "@/domain/entities/state-championship-rules";
import { STATE_REGULATIONS_NORTH_NORTHEAST } from "@/domain/services/state-regulations-north-northeast";
import { STATE_REGULATIONS_SOUTH_SOUTHEAST } from "@/domain/services/state-regulations-south-southeast";

const ALL_REGS: readonly StateChampionshipRegulation[] = [
  ...STATE_REGULATIONS_SOUTH_SOUTHEAST,
  ...STATE_REGULATIONS_NORTH_NORTHEAST,
];

const BY_CODE: Record<string, StateChampionshipRegulation> = {};
for (const reg of ALL_REGS) {
  BY_CODE[reg.stateCode] = reg;
}

export const STATE_CHAMPIONSHIP_REGULATIONS_2026: Readonly<
  Record<StateCode, StateChampionshipRegulation>
> = BY_CODE as Record<StateCode, StateChampionshipRegulation>;

export const ALL_STATE_CODES: readonly StateCode[] = ALL_REGS.map((r) => r.stateCode);

export function getStateChampionshipRegulation(
  stateCode: string | null | undefined,
): StateChampionshipRegulation | null {
  if (!stateCode) return null;
  const upper = stateCode.toUpperCase();
  return BY_CODE[upper] ?? null;
}

export function listAllStateChampionshipRegulations(): readonly StateChampionshipRegulation[] {
  return ALL_REGS;
}

export function getOfficialStateQualifyCount(reg: StateChampionshipRegulation): number {
  const q = reg.qualification;
  switch (q.mode) {
    case "top_overall":
      return q.count;
    case "top_per_group": {
      const fp = reg.firstPhase;
      const groupCount =
        fp.kind === "groups_cross_play" ||
        fp.kind === "groups_intra_play" ||
        fp.kind === "two_turns_with_groups"
          ? fp.groupCount
          : 2;
      return q.perGroup * groupCount;
    }
    case "group_leaders_plus_best_runners_up":
      return q.leaders + q.bestRunnersUp;
    case "bye_plus_playoff":
      return q.playoffToRank;
    case "two_turn_champions":
      return 6;
  }
}

