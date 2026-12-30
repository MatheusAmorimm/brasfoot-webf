import { advanceRegionSeason } from "@/application/use-cases/advance-season.use-case";
import { simulateMatchday } from "@/application/use-cases/simulate-matchday.use-case";
import type { Club } from "@/domain/entities/club";
import type { Fixture, MatchEvent, MatchWeatherSnapshot } from "@/domain/entities/fixture";
import type { GameSave } from "@/domain/entities/save";
import { generateMatchWeather } from "@/domain/services/climate-engine";
import { simulateMatch } from "@/domain/services/match-simulator";
import { addDays, createSeededRng, parseIsoDate } from "@/domain/services/seeded-rng";
import type { TacticalMentality } from "@/domain/types/enums";

export interface LiveMatchSession {
  readonly fixture: Fixture;
  readonly homeClub: Club;
  readonly awayClub: Club;
  readonly targetDate: string;
  readonly finalHomeGoals: number;
  readonly finalAwayGoals: number;
  readonly penaltyHomeGoals: number | null;
  readonly penaltyAwayGoals: number | null;
  readonly homePossession: number;
  readonly homeShots: number;
  readonly awayShots: number;
  readonly homeXg: number;
  readonly awayXg: number;
  readonly stage: string;
  readonly weather: MatchWeatherSnapshot;
  readonly events: readonly MatchEvent[];
  readonly competitionName: string;
  readonly isUserHome: boolean;
  readonly simulatedRoundSave: GameSave;
  readonly roundSummary: ReadonlyArray<{
    readonly fixtureId: string;
    readonly homeName: string;
    readonly awayName: string;
    readonly homeGoals: number;
    readonly awayGoals: number;
  }>;
}

export type PrepareMatchResult =
  | { readonly kind: "ready"; readonly session: LiveMatchSession }
  | { readonly kind: "season_advanced"; readonly save: GameSave }
  | { readonly kind: "none" };

export function buildLiveMatchSession(activeSave: GameSave): PrepareMatchResult {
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
    return { kind: "season_advanced", save: nextSave };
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

export function finalizeLiveMatchSave(
  liveMatch: LiveMatchSession,
  overrideMentality?: TacticalMentality,
  liveSubs?: ReadonlyArray<{ readonly playerId: string; readonly minute: number }>,
): GameSave {
  let nextSave = liveMatch.simulatedRoundSave;

  if (overrideMentality && nextSave.userClubId) {
    const clubs = nextSave.world.clubs.map((c) =>
      c.id === nextSave.userClubId
        ? { ...c, tactics: { ...c.tactics, mentality: overrideMentality } }
        : c,
    );
    nextSave = { ...nextSave, world: { ...nextSave.world, clubs } };
  }

  if (liveSubs && liveSubs.length > 0 && nextSave.userClubId) {
    const userClubId = nextSave.userClubId;
    const playerById = new Map(nextSave.world.players.map((p) => [p.id, p]));
    const subEvents: MatchEvent[] = liveSubs.map((sub) => {
      const p = playerById.get(sub.playerId);
      return {
        minute: sub.minute,
        type: "substitution" as const,
        clubId: userClubId,
        playerId: sub.playerId,
        secondaryPlayerId: null,
        description: `Substituição: ${p?.name ?? "Reserva"} entra em campo aos ${sub.minute}'.`,
      };
    });

    const subIds = new Set(liveSubs.map((s) => s.playerId));
    const userClub = nextSave.world.clubs.find((c) => c.id === userClubId);
    const restedStarterIds = new Set(
      (userClub?.tactics.starterIds ?? []).slice(-liveSubs.length),
    );
    const subMinutesById = new Map(
      liveSubs.map((s) => [s.playerId, Math.max(1, 90 - s.minute)]),
    );

    const matchLogs = nextSave.world.matchLogs.map((log) => {
      if (log.fixtureId !== liveMatch.fixture.id) return log;
      return {
        ...log,
        events: [...log.events, ...subEvents].sort((a, b) => a.minute - b.minute),
      };
    });

    const players = nextSave.world.players.map((p) => {
      if (subIds.has(p.id)) {
        const mins = subMinutesById.get(p.id) ?? 15;
        return {
          ...p,
          stamina: Math.max(20, p.stamina - Math.round(mins * 0.14)),
          seasonStats: {
            ...p.seasonStats,
            appearances: p.seasonStats.appearances + 1,
            minutesPlayed: p.seasonStats.minutesPlayed + mins,
          },
        };
      }
      if (restedStarterIds.has(p.id)) {
        return { ...p, stamina: Math.min(100, p.stamina + 8) };
      }
      return p;
    });

    nextSave = {
      ...nextSave,
      world: { ...nextSave.world, matchLogs, players },
    };
  }

  for (const region of nextSave.world.regions) {
    const regionLeagueIds = new Set(
      nextSave.world.leagues.filter((l) => l.regionId === region.id).map((l) => l.id),
    );
    const pending = nextSave.world.fixtures.some(
      (f) => f.status === "scheduled" && regionLeagueIds.has(f.leagueId),
    );
    if (!pending) {
      const nextYear = parseIsoDate(addDays(nextSave.currentDate, 45)).year;
      const transition = advanceRegionSeason(
        nextSave,
        region.id,
        nextYear,
        region.countryCode === "BRA",
      );
      if (transition.sanity.ok) nextSave = transition.save;
    }
  }

  return nextSave;
}

