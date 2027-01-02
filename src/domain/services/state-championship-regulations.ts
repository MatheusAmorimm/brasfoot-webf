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

