import type { StadiumEvent } from "@/domain/entities/economy";
import type { GameSave } from "@/domain/entities/save";
import { createSeededRng } from "@/domain/services/seeded-rng";
import type { StadiumEventType } from "@/domain/types/enums";

export interface ScheduleStadiumEventInput {
  readonly clubId: string;
  readonly eventName: string;
  readonly eventType: StadiumEventType;
  readonly eventDate: string;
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
    input.eventType === "festival" ? 1.55 : input.eventType === "concert" ? 1.15 : 0.7;
  const pitchWear =
    input.eventType === "festival" ? 20 : input.eventType === "concert" ? 14 : 5;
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

