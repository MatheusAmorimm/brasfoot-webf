import type { AwardRecord, NewsHeadline } from "@/domain/entities/award";
import type { GameSave } from "@/domain/entities/save";
import {
  calculateGlobalAwards,
  calculateLeagueSeasonAwards,
} from "@/domain/services/award-calculator";
import { createInitialInternationalTournaments } from "@/domain/services/national-team-service";
import {
  transitionRegionSeason,
  type SanityCheckResult,
} from "@/domain/services/season-transition-service";
import { createSeededRng } from "@/domain/services/seeded-rng";

export interface AdvanceRegionSeasonResult {
  readonly save: GameSave;
  readonly sanity: SanityCheckResult;
  readonly awardsCreated: number;
}

export function advanceRegionSeason(
  gameSave: GameSave,
  regionId: string,
  nextYear: number,
  includeGlobalAwards = false,
): AdvanceRegionSeasonResult {
  const rng = createSeededRng(gameSave.rngState);
  const region = gameSave.world.regions.find((r) => r.id === regionId);
  if (!region) {
    return {
      save: gameSave,
      sanity: { ok: false, errors: [`Região não encontrada: ${regionId}`] },
      awardsCreated: 0,
    };
  }

  const newAwards: AwardRecord[] = [];
  const regionLeagues = gameSave.world.leagues.filter((l) => l.regionId === region.id);
  for (const league of regionLeagues) {
    const activeSeason = gameSave.world.seasons.find(
      (s) => s.leagueId === league.id && s.status === "active",
    );
    if (!activeSeason) continue;
    newAwards.push(
      ...calculateLeagueSeasonAwards(
        league,
        activeSeason,
        gameSave.world.clubs,
        gameSave.world.players,
        gameSave.currentDate,
        rng,
      ),
    );
  }

  if (includeGlobalAwards) {
    newAwards.push(
      ...calculateGlobalAwards(
        `${nextYear - 1}`,
        gameSave.currentDate,
        gameSave.world.clubs,
        gameSave.world.players,
        rng,
      ),
    );
  }

  const transition = transitionRegionSeason(
    {
      ...gameSave.world,
      awards: [...gameSave.world.awards, ...newAwards],
    },
    region,
    nextYear,
    gameSave.currentDate,
    rng,
  );

  if (!transition.sanity.ok) {
    return {
      save: gameSave,
      sanity: transition.sanity,
      awardsCreated: 0,
    };
  }

  const awardHeadlines: NewsHeadline[] = newAwards
    .filter((a) => a.awardType === "ballon_dor" || a.awardType === "league_mvp")
    .map((a) => ({
      id: rng.uuid(),
      publishedDate: gameSave.currentDate,
      category: "award",
      title:
        a.awardType === "ballon_dor"
          ? `${a.winnerName} conquista a Bola de Ouro!`
          : `${a.winnerName} é eleito Craque da Temporada (${a.periodLabel})`,
      body: `Premiação oficial registrada no histórico do jogador e do clube.`,
      relatedClubId: a.winnerClubId,
    }));

  const existingIntl = transition.world.internationalTournaments ?? [];
  const internationalTournaments =
    includeGlobalAwards && existingIntl.every((t) => t.status === "completed")
      ? [
          ...existingIntl.slice(-6),
          ...createInitialInternationalTournaments(
            transition.world.regions,
            transition.world.players,
            nextYear,
            rng,
          ),
        ]
      : existingIntl;

  return {
    save: {
      ...gameSave,
      rngState: rng.state,
      snapshotVersion: gameSave.snapshotVersion + 1,
      world: {
        ...transition.world,
        internationalTournaments,
        news: [...gameSave.world.news, ...awardHeadlines, ...transition.news].slice(-150),
      },
    },
    sanity: transition.sanity,
    awardsCreated: newAwards.length,
  };
}

