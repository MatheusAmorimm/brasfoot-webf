import type { StadiumEvent } from "@/domain/entities/economy";
import type { GameSave } from "@/domain/entities/save";
import { getPitchRepairCost } from "@/domain/services/realistic-offers-service";
import { clamp, createSeededRng } from "@/domain/services/seeded-rng";
import type { StadiumEventType } from "@/domain/types/enums";

export interface ScheduleStadiumEventInput {
  readonly clubId: string;
  readonly eventName: string;
  readonly eventType: StadiumEventType;
  readonly eventDate: string;
  readonly revenueMultiplier?: number;
  readonly pitchWear?: number;
}

export interface ScheduleStadiumEventResult {
  readonly ok: boolean;
  readonly error?: string;
  readonly save: GameSave;
  readonly event?: StadiumEvent;
}

export function scheduleStadiumEvent(
  gameSave: GameSave,
  input: ScheduleStadiumEventInput,
): ScheduleStadiumEventResult {
  if (gameSave.gameMode !== "realistic") {
    return {
      ok: false,
      error: "Eventos no estádio estão disponíveis apenas no Modo Realista.",
      save: gameSave,
    };
  }

  const club = gameSave.world.clubs.find((c) => c.id === input.clubId);
  if (!club) {
    return { ok: false, error: "Clube não encontrado.", save: gameSave };
  }

  const hasMatchSameDay = gameSave.world.fixtures.some(
    (f) => f.matchDate === input.eventDate && f.homeClubId === club.id,
  );
  if (hasMatchSameDay) {
    return {
      ok: false,
      error: "Já existe uma partida em casa agendada para esta data.",
      save: gameSave,
    };
  }

  const rng = createSeededRng(gameSave.rngState);
  const multiplier =
    input.revenueMultiplier ??
    (input.eventType === "festival" ? 1.55 : input.eventType === "concert" ? 1.15 : 0.7);
  const pitchWear =
    input.pitchWear ??
    (input.eventType === "festival" ? 20 : input.eventType === "concert" ? 14 : 5);
  const revenue = Math.round(club.stadiumCapacity * 32 * multiplier);

  const event: StadiumEvent = {
    id: rng.uuid(),
    clubId: club.id,
    eventName: input.eventName,
    eventType: input.eventType,
    eventDate: input.eventDate,
    revenue,
    pitchWear,
    processed: false,
  };

  return {
    ok: true,
    event,
    save: {
      ...gameSave,
      rngState: rng.state,
      world: {
        ...gameSave.world,
        stadiumEvents: [...gameSave.world.stadiumEvents, event],
      },
    },
  };
}

export function repairStadiumPitch(
  gameSave: GameSave,
  clubId: string,
): { ok: boolean; error?: string; save: GameSave } {
  const club = gameSave.world.clubs.find((c) => c.id === clubId);
  if (!club) return { ok: false, error: "Clube não encontrado.", save: gameSave };
  if (club.pitchCondition >= 100) {
    return { ok: false, error: "O gramado já está em perfeitas condições (100%).", save: gameSave };
  }
  const cost = getPitchRepairCost(club);
  if (club.finances.balance < cost) {
    return { ok: false, error: "Saldo insuficiente para reformar o gramado.", save: gameSave };
  }

  const clubs = gameSave.world.clubs.map((c) =>
    c.id === clubId
      ? {
          ...c,
          pitchCondition: clamp(c.pitchCondition + 25, 0, 100),
          finances: { ...c.finances, balance: c.finances.balance - cost },
        }
      : c,
  );
  return { ok: true, save: { ...gameSave, world: { ...gameSave.world, clubs } } };
}

