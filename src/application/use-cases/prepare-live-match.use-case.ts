import type {
  GameDerivedViewDto,
  LiveMatchSessionDto,
} from "@/application/dtos/game-view.dto";
import { advanceRegionSeason } from "@/application/use-cases/advance-season.use-case";
import { buildGameView } from "@/application/use-cases/build-game-view.use-case";
import { simulateMatchday } from "@/application/use-cases/simulate-matchday.use-case";
import type { GameSave } from "@/domain/entities/save";
import { generateMatchWeather } from "@/domain/services/climate-engine";
import { simulateMatch } from "@/domain/services/match-simulator";
import { createSeededRng, parseIsoDate } from "@/domain/services/seeded-rng";

export type PrepareLiveMatchResult =
  | { readonly kind: "ready"; readonly session: LiveMatchSessionDto }
  | {
      readonly kind: "season_advanced";
      readonly save: GameSave;
      readonly view: GameDerivedViewDto;
    }
  | { readonly kind: "none" };

export function prepareLiveMatch(activeSave: GameSave): PrepareLiveMatchResult {
  if (!activeSave.userClubId) return { kind: "none" };

  const scheduledUser = activeSave.world.fixtures
    .filter(
      (f) =>
        f.status === "scheduled" &&
        (f.homeClubId === activeSave.userClubId || f.awayClubId === activeSave.userClubId),
    )
    .sort((a, b) => a.matchDate.localeCompare(b.matchDate));

  const nextFixture = scheduledUser[0];
  if (!nextFixture) {
    const year = parseIsoDate(activeSave.currentDate).year + 1;
    let nextSave = activeSave;
    for (const r of activeSave.world.regions) {
      const res = advanceRegionSeason(nextSave, r.id, year, r.countryCode === "BRA");
      if (res.sanity.ok) nextSave = res.save;
    }
    return { kind: "season_advanced", save: nextSave, view: buildGameView(nextSave) };
  }

  const homeClub = activeSave.world.clubs.find((c) => c.id === nextFixture.homeClubId);
  const awayClub = activeSave.world.clubs.find((c) => c.id === nextFixture.awayClubId);
  const league = activeSave.world.leagues.find((l) => l.id === nextFixture.leagueId);
  const region = league ? activeSave.world.regions.find((r) => r.id === league.regionId) : undefined;
  if (!homeClub || !awayClub || !league || !region) return { kind: "none" };

  const simResult = simulateMatchday(activeSave, nextFixture.matchDate);
  const playedFixture = simResult.save.world.fixtures.find((f) => f.id === nextFixture.id);
  const playedLog = simResult.matchLogs.find((l) => l.fixtureId === nextFixture.id);

  const rng = createSeededRng(activeSave.rngState + 17);
  const fallbackWeather = generateMatchWeather(
    region.climateZone,
    region.hemisphere,
    parseIsoDate(nextFixture.matchDate).month,
    rng,
  );
  const fallbackSim =
    playedFixture && playedLog
      ? null
      : simulateMatch({
          fixture: nextFixture,
          homeClub,
          awayClub,
          homeSquad: activeSave.world.players.filter((p) => p.clubId === homeClub.id),
          awaySquad: activeSave.world.players.filter((p) => p.clubId === awayClub.id),
          climateZone: region.climateZone,
          hemisphere: region.hemisphere,
          rng,
        });

  const clubById = new Map(activeSave.world.clubs.map((c) => [c.id, c]));
  const roundSummary = simResult.save.world.fixtures
    .filter(
      (f) =>
        f.leagueId === nextFixture.leagueId &&
        f.matchDate === nextFixture.matchDate &&
        f.status === "played",
    )
    .map((f) => ({
      fixtureId: f.id,
      homeName: clubById.get(f.homeClubId)?.name ?? "Casa",
      awayName: clubById.get(f.awayClubId)?.name ?? "Fora",
      homeGoals: f.homeGoals ?? 0,
      awayGoals: f.awayGoals ?? 0,
    }));

  return {
    kind: "ready",
    session: {
      fixture: nextFixture,
      homeClub,
      awayClub,
      targetDate: nextFixture.matchDate,
      finalHomeGoals: playedFixture?.homeGoals ?? fallbackSim?.updatedFixture.homeGoals ?? 0,
      finalAwayGoals: playedFixture?.awayGoals ?? fallbackSim?.updatedFixture.awayGoals ?? 0,
      penaltyHomeGoals:
        playedFixture?.penaltyHomeGoals ?? fallbackSim?.updatedFixture.penaltyHomeGoals ?? null,
      penaltyAwayGoals:
        playedFixture?.penaltyAwayGoals ?? fallbackSim?.updatedFixture.penaltyAwayGoals ?? null,
      homePossession: playedLog?.homePossession ?? fallbackSim?.matchLog.homePossession ?? 50,
      homeShots: playedLog?.homeShots ?? fallbackSim?.matchLog.homeShots ?? 0,
      awayShots: playedLog?.awayShots ?? fallbackSim?.matchLog.awayShots ?? 0,
      homeXg: playedLog?.homeXg ?? fallbackSim?.matchLog.homeXg ?? 0,
      awayXg: playedLog?.awayXg ?? fallbackSim?.matchLog.awayXg ?? 0,
      stage: nextFixture.stage,
      weather: playedFixture?.weather ?? fallbackSim?.weather ?? fallbackWeather,
      events: playedLog?.events ?? fallbackSim?.matchLog.events ?? [],
      competitionName: league.name,
      isUserHome: homeClub.id === activeSave.userClubId,
      simulatedRoundSave: simResult.save,
      roundSummary,
    },
  };
}

