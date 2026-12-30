import type { GameSave } from "@/domain/entities/save";
import { getStadiumTier } from "@/domain/services/club-progression-service";
import { createSeededRng } from "@/domain/services/seeded-rng";

export const MAX_STADIUM_CAPACITY = 90_000;

export interface ExpandStadiumResult {
  readonly ok: boolean;
  readonly error?: string;
  readonly save: GameSave;
  readonly leveledUp: boolean;
}

export function expandStadium(
  gameSave: GameSave,
  clubId: string,
): ExpandStadiumResult {
  const club = gameSave.world.clubs.find((c) => c.id === clubId);
  if (!club) {
    return { ok: false, error: "Clube não encontrado.", save: gameSave, leveledUp: false };
  }
  if (club.stadiumCapacity >= MAX_STADIUM_CAPACITY) {
    return {
      ok: false,
      error: `O estádio já atingiu a capacidade máxima (${MAX_STADIUM_CAPACITY.toLocaleString("pt-BR")} lugares).`,
      save: gameSave,
      leveledUp: false,
    };
  }

  const prevTier = getStadiumTier(club.stadiumCapacity);
  if (club.finances.balance < prevTier.expansionCost) {
    return {
      ok: false,
      error: `Saldo insuficiente para expandir o estádio (custo: ${prevTier.expansionCost.toLocaleString("pt-BR")}).`,
      save: gameSave,
      leveledUp: false,
    };
  }

  const nextCapacity = Math.min(MAX_STADIUM_CAPACITY, club.stadiumCapacity + prevTier.expansionSeats);
  const nextTier = getStadiumTier(nextCapacity);
  const leveledUp = nextTier.level > prevTier.level;
  const repBoost = leveledUp ? 2 : 1;
  const rng = createSeededRng(gameSave.rngState);

  const clubs = gameSave.world.clubs.map((c) =>
    c.id === clubId
      ? {
          ...c,
          stadiumCapacity: nextCapacity,
          reputation: Math.min(99, c.reputation + repBoost),
          finances: {
            ...c.finances,
            balance: c.finances.balance - prevTier.expansionCost,
          },
        }
      : c,
  );

  const headline = leveledUp
    ? `${club.name} inaugura ${nextTier.label} (${nextCapacity.toLocaleString("pt-BR")} lugares)!`
    : `${club.name} amplia capacidade do estádio para ${nextCapacity.toLocaleString("pt-BR")} lugares.`;

  const body = leveledUp
    ? `Com a obra concluída, o clube subiu para o Nível ${nextTier.level} de estádio e desbloqueou eventos maiores e cotas de Naming Rights mais valiosas!`
    : `Mais torcedores nas arquibancadas aumentam a bilheteria e o apelo comercial do clube.`;

  return {
    ok: true,
    leveledUp,
    save: {
      ...gameSave,
      rngState: rng.state,
      world: {
        ...gameSave.world,
        clubs,
        news: [
          ...gameSave.world.news,
          {
            id: rng.uuid(),
            publishedDate: gameSave.currentDate,
            category: "season_transition" as const,
            title: headline,
            body,
            relatedClubId: club.id,
          },
        ].slice(-150),
      },
    },
  };
}

