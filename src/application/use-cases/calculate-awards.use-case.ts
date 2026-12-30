import type { AwardRecord } from "@/domain/entities/award";
import type { GameSave } from "@/domain/entities/save";
import {
  calculateGlobalAwards,
  calculateLeagueSeasonAwards,
} from "@/domain/services/award-calculator";
import { createSeededRng } from "@/domain/services/seeded-rng";

export function calculateAllCurrentAwards(
  gameSave: GameSave,
  periodLabel: string,
): { save: GameSave; awards: readonly AwardRecord[] } {
  const rng = createSeededRng(gameSave.rngState);
  const computed: AwardRecord[] = [];

  for (const league of gameSave.world.leagues) {
    const season = gameSave.world.seasons.find(
      (s) => s.leagueId === league.id && s.status === "active",
    );
    if (!season) continue;
    computed.push(
      ...calculateLeagueSeasonAwards(
        league,
        season,
        gameSave.world.clubs,
        gameSave.world.players,
        gameSave.currentDate,
        rng,
      ),
    );
  }

  computed.push(
    ...calculateGlobalAwards(
      periodLabel,
      gameSave.currentDate,
      gameSave.world.clubs,
      gameSave.world.players,
      rng,
    ),
  );

  return {
    save: {
      ...gameSave,
      rngState: rng.state,
      world: {
        ...gameSave.world,
        awards: [...gameSave.world.awards, ...computed],
      },
    },
    awards: computed,
  };
}

