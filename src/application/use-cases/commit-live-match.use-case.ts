import type {
  GameDerivedViewDto,
  LiveMatchSessionDto,
} from "@/application/dtos/game-view.dto";
import { advanceRegionSeason } from "@/application/use-cases/advance-season.use-case";
import { buildGameView } from "@/application/use-cases/build-game-view.use-case";
import type { Achievement } from "@/domain/entities/award";
import type { MatchEvent } from "@/domain/entities/fixture";
import type { GameSave } from "@/domain/entities/save";
import {
  buildAchievementList,
  evaluateAchievements,
} from "@/domain/services/achievement-service";
import { addDays, parseIsoDate } from "@/domain/services/seeded-rng";
import type { TacticalFormation, TacticalMentality } from "@/domain/types/enums";

export interface LiveSubInput {
  readonly playerId: string;
  readonly outPlayerId?: string;
  readonly minute: number;
}

export interface CommitLiveMatchResult {
  readonly save: GameSave;
  readonly view: GameDerivedViewDto;
  readonly unlockedAchievements: readonly Achievement[];
  readonly newlyUnlocked: readonly Achievement[];
}

export function commitLiveMatch(
  liveMatch: LiveMatchSessionDto,
  overrideMentality?: TacticalMentality,
  liveSubs?: readonly LiveSubInput[],
  existingUnlockedMap: ReadonlyMap<string, string> = new Map(),
  overrideFormation?: TacticalFormation,
): CommitLiveMatchResult {
  let nextSave = liveMatch.simulatedRoundSave;

  if ((overrideMentality || overrideFormation) && nextSave.userClubId) {
    const clubs = nextSave.world.clubs.map((c) =>
      c.id === nextSave.userClubId
        ? {
            ...c,
            tactics: {
              ...c.tactics,
              mentality: overrideMentality ?? c.tactics.mentality,
              formation: overrideFormation ?? c.tactics.formation,
            },
          }
        : c,
    );
    nextSave = { ...nextSave, world: { ...nextSave.world, clubs } };
  }

  if (liveSubs && liveSubs.length > 0 && nextSave.userClubId) {
    const userClubId = nextSave.userClubId;
    const playerById = new Map(nextSave.world.players.map((p) => [p.id, p]));
    const subEvents: MatchEvent[] = liveSubs.map((sub) => {
      const inPlayer = playerById.get(sub.playerId);
      const outPlayer = sub.outPlayerId ? playerById.get(sub.outPlayerId) : undefined;
      return {
        minute: sub.minute,
        type: "substitution" as const,
        clubId: userClubId,
        playerId: sub.playerId,
        secondaryPlayerId: sub.outPlayerId ?? null,
        description: outPlayer
          ? `Substituição: ${inPlayer?.name ?? "Reserva"} entra no lugar de ${outPlayer.name} aos ${sub.minute}'.`
          : `Substituição: ${inPlayer?.name ?? "Reserva"} entra em campo aos ${sub.minute}'.`,
      };
    });

    const subIds = new Set(liveSubs.map((s) => s.playerId));
    const exactOutIds = new Set(
      liveSubs.map((s) => s.outPlayerId).filter((id): id is string => Boolean(id)),
    );
    const userClub = nextSave.world.clubs.find((c) => c.id === userClubId);
    const restedStarterIds =
      exactOutIds.size > 0
        ? exactOutIds
        : new Set((userClub?.tactics.starterIds ?? []).slice(-liveSubs.length));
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

  const nextMap = new Map(existingUnlockedMap);
  const newlyUnlocked = evaluateAchievements(
    nextSave,
    new Set(nextMap.keys()),
    nextSave.currentDate,
  );
  for (const a of newlyUnlocked) {
    nextMap.set(a.key, a.unlockedAt ?? nextSave.currentDate);
  }

  return {
    save: nextSave,
    view: buildGameView(nextSave),
    unlockedAchievements: buildAchievementList(nextMap),
    newlyUnlocked,
  };
}
