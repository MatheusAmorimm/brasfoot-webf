import type {
  GameDerivedViewDto,
  LiveMatchSessionDto,
  LivePenaltyDecisionDto,
} from "@/application/dtos/game-view.dto";
import { advanceRegionSeason } from "@/application/use-cases/advance-season.use-case";
import { buildGameView } from "@/application/use-cases/build-game-view.use-case";
import type { Achievement } from "@/domain/entities/award";
import type { CustomPitchSlot } from "@/domain/entities/club";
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
import { reconcilePostMatchPressInterview } from "@/domain/services/press-interview-service";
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
  overrideCustomSlots?: readonly CustomPitchSlot[] | null,
): CommitLiveMatchResult {
  let nextSave = liveMatch.simulatedRoundSave;

  if (
    (overrideMentality ||
      overrideFormation ||
      overrideMarkingStyle ||
      overrideAttackFocus ||
      overrideCustomSlots !== undefined) &&
    nextSave.userClubId
  ) {
    const clubs = nextSave.world.clubs.map((c) => {
      if (c.id !== nextSave.userClubId) return c;
      const formationChanged =
        overrideFormation !== undefined && overrideFormation !== c.tactics.formation;
      const nextCustomSlots =
        overrideCustomSlots === null
          ? undefined
          : Array.isArray(overrideCustomSlots) && overrideCustomSlots.length === 11
            ? overrideCustomSlots
            : formationChanged
              ? undefined
              : c.tactics.customSlots;
      return {
        ...c,
        tactics: {
          ...c.tactics,
          mentality: overrideMentality ?? c.tactics.mentality,
          formation: overrideFormation ?? c.tactics.formation,
          markingStyle: overrideMarkingStyle ?? c.tactics.markingStyle,
          attackFocus: overrideAttackFocus ?? c.tactics.attackFocus,
          customSlots: nextCustomSlots,
        },
      };
    });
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
      const oldPenaltyHomeGoals = targetFixture.penaltyHomeGoals ?? null;
      const oldPenaltyAwayGoals = targetFixture.penaltyAwayGoals ?? null;

      let homeGoalDelta = 0;
      let awayGoalDelta = 0;
      for (const p of livePenalties) {
        const isForUser = (p.side ?? "for") === "for";
        const kickingClubId = isForUser ? userClubId : oppClubId;
        const delta = (p.scored ? 1 : 0) - (p.originallyScored ? 1 : 0);
        if (kickingClubId === targetFixture.homeClubId) homeGoalDelta += delta;
        else awayGoalDelta += delta;
      }

      const newHomeGoals = Math.max(0, oldHomeGoals + homeGoalDelta);
      const newAwayGoals = Math.max(0, oldAwayGoals + awayGoalDelta);
      const oldUserGoals = isUserHome ? oldHomeGoals : oldAwayGoals;
      const newUserGoals = isUserHome ? newHomeGoals : newAwayGoals;
      const oldOppGoals = isUserHome ? oldAwayGoals : oldHomeGoals;
      const newOppGoals = isUserHome ? newAwayGoals : newHomeGoals;
      const userGoalDelta = newUserGoals - oldUserGoals;
      const oppGoalDelta = newOppGoals - oldOppGoals;
      const scoreChanged = homeGoalDelta !== 0 || awayGoalDelta !== 0;

      // Reconcile matchLog events for the fixture
      const matchLogs = nextSave.world.matchLogs.map((log) => {
        if (log.fixtureId !== targetFixture.id) return log;
        let nextEvents = [...log.events];
        for (const pen of livePenalties) {
          const isForUser = (pen.side ?? "for") === "for";
          const kickingClubId = isForUser ? userClubId : oppClubId;
          const defendingClubId = isForUser ? oppClubId : userClubId;
          const replaceIdx = nextEvents.findIndex(
            (ev) =>
              ev.minute === pen.originalOutcomeMinute &&
              ((pen.originallyScored && ev.type === "goal" && ev.clubId === kickingClubId) ||
                (!pen.originallyScored && ev.type === "penalty_saved" && ev.clubId === defendingClubId)),
          );
          if (replaceIdx !== -1) {
            nextEvents.splice(replaceIdx, 1);
          }
          nextEvents.push({
            minute: Math.min(90, Math.max(pen.penaltyMinute, pen.originalOutcomeMinute)),
            type: pen.scored ? "goal" : "penalty_saved",
            clubId: pen.scored ? kickingClubId : defendingClubId,
            playerId: pen.kickerId,
            secondaryPlayerId: null,
            description: pen.description,
          });
        }
        nextEvents = nextEvents.sort((a, b) => a.minute - b.minute);
        return { ...log, events: nextEvents };
      });

      // Reconcile player goals and both GKs conceded / cleanSheet stats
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
      const findClubGkId = (clubId: string): string | null =>
        nextSave.world.players.find(
          (p) =>
            p.clubId === clubId &&
            p.primaryPosition === "GOL" &&
            oppLog &&
            p.id in oppLog.playerRatings,
        )?.id ??
        nextSave.world.players.find(
          (p) => p.clubId === clubId && p.primaryPosition === "GOL",
        )?.id ??
        null;

      const oppGkId = findClubGkId(oppClubId);
      const userGkId = findClubGkId(userClubId);

      const players = nextSave.world.players.map((p) => {
        const gDelta = goalDeltaByPlayer.get(p.id) ?? 0;
        const isOppGk = p.id === oppGkId && userGoalDelta !== 0;
        const isUserGk = p.id === userGkId && oppGoalDelta !== 0;
        if (gDelta === 0 && !isOppGk && !isUserGk) return p;

        let goalsConceded = p.seasonStats.goalsConceded;
        let cleanSheets = p.seasonStats.cleanSheets;
        if (isOppGk) {
          goalsConceded = Math.max(0, goalsConceded + userGoalDelta);
          const wasClean = oldUserGoals === 0;
          const isClean = newUserGoals === 0;
          if (wasClean && !isClean) cleanSheets = Math.max(0, cleanSheets - 1);
          if (!wasClean && isClean) cleanSheets += 1;
        }
        if (isUserGk) {
          goalsConceded = Math.max(0, goalsConceded + oppGoalDelta);
          const wasClean = oldOppGoals === 0;
          const isClean = newOppGoals === 0;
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
      if (isKnockoutStage(targetFixture.stage) && scoreChanged) {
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
        scoreChanged &&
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

      if (scoreChanged) {
        const updatedFixture = fixtures.find((f) => f.id === targetFixture.id);
        if (updatedFixture) {
          nextSave = reconcilePostMatchPressInterview(
            nextSave,
            updatedFixture,
            oldHomeGoals,
            oldAwayGoals,
            createSeededRng((nextSave.rngState ^ 0x2c1b3c6d) >>> 0),
            oldPenaltyHomeGoals,
            oldPenaltyAwayGoals,
          );
        }
      }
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
