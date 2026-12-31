import type {
  GameDerivedViewDto,
  LiveMatchSessionDto,
  LivePenaltyDecisionDto,
} from "@/application/dtos/game-view.dto";
import { advanceRegionSeason } from "@/application/use-cases/advance-season.use-case";
import { buildGameView } from "@/application/use-cases/build-game-view.use-case";
import type { Achievement } from "@/domain/entities/award";
import type { StandingRow } from "@/domain/entities/competition";
import type { MatchEvent } from "@/domain/entities/fixture";
import type { GameSave } from "@/domain/entities/save";
import {
  buildAchievementList,
  evaluateAchievements,
} from "@/domain/services/achievement-service";
import { applyMatchToStandings } from "@/domain/services/calendar-scheduler";
import {
  isKnockoutStage,
  resolvePenaltyShootout,
} from "@/domain/services/knockout-engine";
import { addDays, createSeededRng, parseIsoDate } from "@/domain/services/seeded-rng";
import type {
  AttackFocus,
  MarkingStyle,
  TacticalFormation,
  TacticalMentality,
} from "@/domain/types/enums";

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

function revertMatchFromStandings(
  standings: readonly StandingRow[],
  homeClubId: string,
  awayClubId: string,
  homeGoals: number,
  awayGoals: number,
): StandingRow[] {
  return standings.map((row) => {
    if (row.clubId === homeClubId) {
      const won = homeGoals > awayGoals ? 1 : 0;
      const drawn = homeGoals === awayGoals ? 1 : 0;
      const lost = homeGoals < awayGoals ? 1 : 0;
      return {
        ...row,
        played: Math.max(0, row.played - 1),
        won: Math.max(0, row.won - won),
        drawn: Math.max(0, row.drawn - drawn),
        lost: Math.max(0, row.lost - lost),
        goalsFor: Math.max(0, row.goalsFor - homeGoals),
        goalsAgainst: Math.max(0, row.goalsAgainst - awayGoals),
        points: Math.max(0, row.points - (won * 3 + drawn)),
      };
    }
    if (row.clubId === awayClubId) {
      const won = awayGoals > homeGoals ? 1 : 0;
      const drawn = awayGoals === homeGoals ? 1 : 0;
      const lost = awayGoals < homeGoals ? 1 : 0;
      return {
        ...row,
        played: Math.max(0, row.played - 1),
        won: Math.max(0, row.won - won),
        drawn: Math.max(0, row.drawn - drawn),
        lost: Math.max(0, row.lost - lost),
        goalsFor: Math.max(0, row.goalsFor - awayGoals),
        goalsAgainst: Math.max(0, row.goalsAgainst - homeGoals),
        points: Math.max(0, row.points - (won * 3 + drawn)),
      };
    }
    return row;
  });
}

export function commitLiveMatch(
  liveMatch: LiveMatchSessionDto,
  overrideMentality?: TacticalMentality,
  liveSubs?: readonly LiveSubInput[],
  existingUnlockedMap: ReadonlyMap<string, string> = new Map(),
  overrideFormation?: TacticalFormation,
  livePenalties?: readonly LivePenaltyDecisionDto[],
  overrideMarkingStyle?: MarkingStyle,
  overrideAttackFocus?: AttackFocus,
): CommitLiveMatchResult {
  let nextSave = liveMatch.simulatedRoundSave;

  if (
    (overrideMentality || overrideFormation || overrideMarkingStyle || overrideAttackFocus) &&
    nextSave.userClubId
  ) {
    const clubs = nextSave.world.clubs.map((c) =>
      c.id === nextSave.userClubId
        ? {
            ...c,
            tactics: {
              ...c.tactics,
              mentality: overrideMentality ?? c.tactics.mentality,
              formation: overrideFormation ?? c.tactics.formation,
              markingStyle: overrideMarkingStyle ?? c.tactics.markingStyle,
              attackFocus: overrideAttackFocus ?? c.tactics.attackFocus,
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

  if (livePenalties && livePenalties.length > 0 && nextSave.userClubId) {
    const userClubId = nextSave.userClubId;
    const targetFixture = nextSave.world.fixtures.find(
      (f) => f.id === liveMatch.fixture.id,
    );
    if (targetFixture) {
      const isUserHome = targetFixture.homeClubId === userClubId;
      const oppClubId = isUserHome ? targetFixture.awayClubId : targetFixture.homeClubId;
      const oldHomeGoals = targetFixture.homeGoals ?? liveMatch.finalHomeGoals;
      const oldAwayGoals = targetFixture.awayGoals ?? liveMatch.finalAwayGoals;
      const netGoalDelta = livePenalties.reduce(
        (sum, p) => sum + (p.scored ? 1 : 0) - (p.originallyScored ? 1 : 0),
        0,
      );
      const newHomeGoals = isUserHome ? Math.max(0, oldHomeGoals + netGoalDelta) : oldHomeGoals;
      const newAwayGoals = !isUserHome ? Math.max(0, oldAwayGoals + netGoalDelta) : oldAwayGoals;
      const oldUserGoals = isUserHome ? oldHomeGoals : oldAwayGoals;
      const newUserGoals = isUserHome ? newHomeGoals : newAwayGoals;

      // Reconcile matchLog events for the fixture
      const matchLogs = nextSave.world.matchLogs.map((log) => {
        if (log.fixtureId !== targetFixture.id) return log;
        let nextEvents = [...log.events];
        for (const pen of livePenalties) {
          const replaceIdx = nextEvents.findIndex(
            (ev) =>
              ev.minute === pen.originalOutcomeMinute &&
              ((pen.originallyScored && ev.type === "goal" && ev.clubId === userClubId) ||
                (!pen.originallyScored && ev.type === "penalty_saved" && ev.clubId === oppClubId)),
          );
          if (replaceIdx !== -1) {
            nextEvents.splice(replaceIdx, 1);
          }
          nextEvents.push({
            minute: Math.min(90, Math.max(pen.penaltyMinute, pen.originalOutcomeMinute)),
            type: pen.scored ? "goal" : "penalty_saved",
            clubId: pen.scored ? userClubId : oppClubId,
            playerId: pen.kickerId,
            secondaryPlayerId: null,
            description: pen.description,
          });
        }
        nextEvents = nextEvents.sort((a, b) => a.minute - b.minute);
        return { ...log, events: nextEvents };
      });

      // Reconcile player goals and opposing GK conceded / cleanSheet stats
      const goalDeltaByPlayer = new Map<string, number>();
      for (const pen of livePenalties) {
        if (pen.originallyScored && pen.originalScorerId) {
          goalDeltaByPlayer.set(
            pen.originalScorerId,
            (goalDeltaByPlayer.get(pen.originalScorerId) ?? 0) - 1,
          );
        }
        if (pen.scored) {
          goalDeltaByPlayer.set(
            pen.kickerId,
            (goalDeltaByPlayer.get(pen.kickerId) ?? 0) + 1,
          );
        }
      }

      const oppLog = matchLogs.find((l) => l.fixtureId === targetFixture.id);
      const oppGkId =
        nextSave.world.players.find(
          (p) =>
            p.clubId === oppClubId &&
            p.primaryPosition === "GOL" &&
            oppLog &&
            p.id in oppLog.playerRatings,
        )?.id ??
        nextSave.world.players.find(
          (p) => p.clubId === oppClubId && p.primaryPosition === "GOL",
        )?.id ??
        null;

      const players = nextSave.world.players.map((p) => {
        const gDelta = goalDeltaByPlayer.get(p.id) ?? 0;
        const isOppGk = p.id === oppGkId && netGoalDelta !== 0;
        if (gDelta === 0 && !isOppGk) return p;

        let goalsConceded = p.seasonStats.goalsConceded;
        let cleanSheets = p.seasonStats.cleanSheets;
        if (isOppGk) {
          goalsConceded = Math.max(0, goalsConceded + netGoalDelta);
          const wasClean = oldUserGoals === 0;
          const isClean = newUserGoals === 0;
          if (wasClean && !isClean) cleanSheets = Math.max(0, cleanSheets - 1);
          if (!wasClean && isClean) cleanSheets += 1;
        }

        return {
          ...p,
          seasonStats: {
            ...p.seasonStats,
            goals: Math.max(0, p.seasonStats.goals + gDelta),
            goalsConceded,
            cleanSheets,
          },
        };
      });

      // Update fixture score (and knockout shootout if needed)
      let penaltyHomeGoals = targetFixture.penaltyHomeGoals ?? null;
      let penaltyAwayGoals = targetFixture.penaltyAwayGoals ?? null;
      if (isKnockoutStage(targetFixture.stage) && netGoalDelta !== 0) {
        if (newHomeGoals === newAwayGoals) {
          const homeClub = nextSave.world.clubs.find((c) => c.id === targetFixture.homeClubId);
          const awayClub = nextSave.world.clubs.find((c) => c.id === targetFixture.awayClubId);
          if (homeClub && awayClub) {
            const shootout = resolvePenaltyShootout(
              homeClub,
              awayClub,
              players.filter((p) => p.clubId === homeClub.id && !p.isYouth),
              players.filter((p) => p.clubId === awayClub.id && !p.isYouth),
              createSeededRng((nextSave.rngState ^ 0xc2b2ae35) >>> 0),
            );
            penaltyHomeGoals = shootout.homePenalties;
            penaltyAwayGoals = shootout.awayPenalties;
          }
        } else {
          penaltyHomeGoals = null;
          penaltyAwayGoals = null;
        }
      }

      const fixtures = nextSave.world.fixtures.map((f) =>
        f.id === targetFixture.id
          ? {
              ...f,
              homeGoals: newHomeGoals,
              awayGoals: newAwayGoals,
              penaltyHomeGoals,
              penaltyAwayGoals,
            }
          : f,
      );

      // Reconcile standings if league or group stage match score changed
      const seasons =
        netGoalDelta !== 0 &&
        (targetFixture.stage === "regular" || targetFixture.stage.startsWith("group_"))
          ? nextSave.world.seasons.map((s) => {
              if (s.id !== targetFixture.seasonId) return s;
              const reverted = revertMatchFromStandings(
                s.standings,
                targetFixture.homeClubId,
                targetFixture.awayClubId,
                oldHomeGoals,
                oldAwayGoals,
              );
              return {
                ...s,
                standings: applyMatchToStandings(
                  reverted,
                  targetFixture.homeClubId,
                  targetFixture.awayClubId,
                  newHomeGoals,
                  newAwayGoals,
                ),
              };
            })
          : nextSave.world.seasons;

      nextSave = {
        ...nextSave,
        world: { ...nextSave.world, fixtures, matchLogs, players, seasons },
      };
    }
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
