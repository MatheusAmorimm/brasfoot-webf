import type { GameSave } from "@/domain/entities/save";
import type { ScoutMission } from "@/domain/entities/scouting";
import { addDays, createSeededRng } from "@/domain/services/seeded-rng";
import type { Position } from "@/domain/types/enums";

export const QUICK_SCOUT_COST = 50_000;

export function calculateScoutMissionCost(durationDays: number): number {
  if (durationDays <= 14) return 120_000;
  if (durationDays <= 30) return 220_000;
  return 380_000;
}

export interface DispatchScoutInput {
  readonly clubId: string;
  readonly countryCode: string;
  readonly targetPosition: Position | "ALL";
  readonly durationDays: 14 | 30 | 60;
}

export interface ScoutActionResult {
  readonly ok: boolean;
  readonly error?: string;
  readonly save: GameSave;
}

export function dispatchScoutMission(
  gameSave: GameSave,
  input: DispatchScoutInput,
): ScoutActionResult {
  if (gameSave.gameMode !== "realistic") {
    return {
      ok: false,
      error: "Rede de olheiros disponível apenas no Modo Realista.",
      save: gameSave,
    };
  }
  const club = gameSave.world.clubs.find((c) => c.id === input.clubId);
  if (!club) return { ok: false, error: "Clube não encontrado.", save: gameSave };

  const cost = calculateScoutMissionCost(input.durationDays);
  if (club.finances.balance < cost) {
    return { ok: false, error: "Saldo insuficiente para enviar olheiro.", save: gameSave };
  }

  const rng = createSeededRng(gameSave.rngState);
  const mission: ScoutMission = {
    id: rng.uuid(),
    clubId: club.id,
    countryCode: input.countryCode,
    targetPosition: input.targetPosition,
    startDate: gameSave.currentDate,
    endDate: addDays(gameSave.currentDate, input.durationDays),
    cost,
    status: "active",
    discoveredPlayerIds: [],
  };

  const clubs = gameSave.world.clubs.map((c) =>
    c.id === club.id
      ? { ...c, finances: { ...c.finances, balance: c.finances.balance - cost } }
      : c,
  );

  return {
    ok: true,
    save: {
      ...gameSave,
      rngState: rng.state,
      world: {
        ...gameSave.world,
        clubs,
        scoutMissions: [...(gameSave.world.scoutMissions ?? []), mission],
      },
    },
  };
}

export function scoutSinglePlayer(
  gameSave: GameSave,
  clubId: string,
  playerId: string,
): ScoutActionResult {
  if (gameSave.gameMode !== "realistic") {
    return { ok: true, save: gameSave };
  }
  const club = gameSave.world.clubs.find((c) => c.id === clubId);
  if (!club) return { ok: false, error: "Clube não encontrado.", save: gameSave };

  const existing = new Set(gameSave.world.scoutedPlayerIds ?? []);
  if (existing.has(playerId)) return { ok: true, save: gameSave };

  if (club.finances.balance < QUICK_SCOUT_COST) {
    return { ok: false, error: "Saldo insuficiente para relatório rápido.", save: gameSave };
  }
  existing.add(playerId);

  const clubs = gameSave.world.clubs.map((c) =>
    c.id === clubId
      ? { ...c, finances: { ...c.finances, balance: c.finances.balance - QUICK_SCOUT_COST } }
      : c,
  );

  return {
    ok: true,
    save: {
      ...gameSave,
      world: {
        ...gameSave.world,
        clubs,
        scoutedPlayerIds: [...existing],
      },
    },
  };
}

