import type {
  GameDerivedViewDto,
  GameFinancesViewDto,
  ScoutedPlayerView,
  SquadLineupViewDto,
} from "@/application/dtos/game-view.dto";
import {
  calculateScoutMissionCost,
  QUICK_SCOUT_COST,
} from "@/application/use-cases/dispatch-scout.use-case";
import { MAX_STADIUM_CAPACITY } from "@/application/use-cases/expand-stadium.use-case";
import {
  getYouthRecruitCost,
  getYouthUpgradeCost,
} from "@/application/use-cases/manage-youth-academy.use-case";
import type { StandingRow } from "@/domain/entities/competition";
import type { GameSave } from "@/domain/entities/save";
import { evaluateBankCreditProfile } from "@/domain/services/bank-credit-service";
import { evaluateBoardStatus } from "@/domain/services/board-service";
import { calculateBrasfootRankings } from "@/domain/services/brasfoot-rankings-service";
import { sortStandings } from "@/domain/services/calendar-scheduler";
import { getStateChampionshipRegulation } from "@/domain/services/state-championship-regulations";
import { sortStateStandings } from "@/domain/services/state-standings-sorter";
import { calculateTeamChemistry } from "@/domain/services/chemistry-calculator";
import { evaluateClubMomentum } from "@/domain/services/club-progression-service";
import { resolveSquadLineup } from "@/domain/services/lineup-service";
import {
  calculateAverageSquadMorale,
  getFanConfidence,
} from "@/domain/services/press-interview-service";
import {
  estimateStadiumEventRevenue,
  generateSponsorOffersBySlot,
  getAvailableStadiumEvents,
  getPitchRepairCost,
  getSuggestedFreeEventDates,
} from "@/domain/services/realistic-offers-service";
import {
  formatScoutedRange,
  getScoutedRange,
  isPlayerKnown,
} from "@/domain/services/scouting-service";
import {
  generateTemporaryVenueOffers,
  getActiveProjectProgress,
  getEffectiveStadiumProfile,
} from "@/domain/services/stadium-renovation-service";
import {
  getYouthMonthlyUpkeepCost,
  getYouthPlayerInvestmentCost,
  getYouthReopenCost,
} from "@/domain/services/youth-academy-service";

/**
 * Backend use case that computes ALL derived presentation metrics from a GameSave.
 * Keeps `src/presentation/` 100% free of domain/business calculations.
 */
export function buildGameView(save: GameSave): GameDerivedViewDto {
  const userClub = save.world.clubs.find((c) => c.id === save.userClubId) ?? null;

  const sortedStandingsBySeasonId: Record<string, readonly StandingRow[]> = {};
  const playedBySeasonId = new Map<string, typeof save.world.fixtures[number][]>();
  for (const fx of save.world.fixtures) {
    if (fx.status !== "played") continue;
    const arr = playedBySeasonId.get(fx.seasonId) ?? [];
    arr.push(fx);
    playedBySeasonId.set(fx.seasonId, arr);
  }
  for (const season of save.world.seasons) {
    const reg = season.stateTournament
      ? getStateChampionshipRegulation(season.stateTournament.stateCode)
      : null;
    sortedStandingsBySeasonId[season.id] = reg
      ? sortStateStandings(
          season.standings,
          reg.tiebreakers,
          playedBySeasonId.get(season.id) ?? [],
        )
      : sortStandings(season.standings);
  }

  let chemistry = 0;
  let squadLineup: SquadLineupViewDto | null = null;
  if (userClub) {
    const userSquad = save.world.players.filter(
      (p) => p.clubId === userClub.id && !p.isYouth,
    );
    const starterSet = new Set(userClub.tactics.starterIds);
    const starters = userSquad.filter((p) => starterSet.has(p.id));
    chemistry = calculateTeamChemistry(userClub, starters);

    const resolved = resolveSquadLineup(userClub, userSquad);
    squadLineup = {
      formation: resolved.formation,
      formationLabel: resolved.formationLabel,
      isCustomFormation: resolved.isCustomFormation,
      slots: resolved.slots.map((rs) => ({
        index: rs.slot.index,
        roleLabel: rs.slot.roleLabel,
        sector: rs.slot.sector,
        xPercent: rs.slot.xPercent,
        yPercent: rs.slot.yPercent,
        playerId: rs.playerId,
        shirtNumber: rs.shirtNumber,
        fit: rs.fit,
      })),
      orderedStarterIds: resolved.orderedStarterIds,
      orderedBenchIds: resolved.orderedBenchIds,
      shirtNumbersByPlayerId: resolved.shirtNumbersByPlayerId,
      ratings: resolved.ratings,
      roles: resolved.roles,
    };
  }

  const board = evaluateBoardStatus(save);
  const inbox = save.world.inbox ?? [];
  const unreadInboxCount = inbox.filter((m) => !m.read).length;
  const fanConfidence = getFanConfidence(save);
  const avgSquadMorale = calculateAverageSquadMorale(save);
  const pendingInterviewCount = (save.world.pressInterviews ?? []).filter(
    (i) => i.status === "pending",
  ).length;

  const scoutedSet = new Set(save.world.scoutedPlayerIds ?? []);
  const isRealistic = save.gameMode === "realistic";
  const scoutedPlayers: Record<string, ScoutedPlayerView> = {};

  if (isRealistic && userClub) {
    for (const p of save.world.players) {
      if (p.clubId === userClub.id) continue;
      const known = isPlayerKnown(p, userClub.id, scoutedSet);
      if (!known) {
        scoutedPlayers[p.id] = {
          known: false,
          ovrLabel: formatScoutedRange(getScoutedRange(p.overall, p.id, false)),
          potLabel: formatScoutedRange(getScoutedRange(p.potential, `${p.id}:pot`, false)),
        };
      }
    }
  }

  let finances: GameFinancesViewDto | null = null;
  if (userClub && isRealistic) {
    const momentum = evaluateClubMomentum(save, userClub.id);
    const creditProfile = evaluateBankCreditProfile(save, userClub.id);
    const eventGroups = getAvailableStadiumEvents(userClub, momentum);
    const estimatedEventRevenueById: Record<string, number> = {};
    for (const preset of eventGroups.unlocked) {
      estimatedEventRevenueById[preset.id] = estimateStadiumEventRevenue(
        userClub,
        preset,
        momentum,
      );
    }
    const pendingSponsorEmails = inbox
      .filter((m) => m.category === "sponsor_offer" && m.actionStatus === "pending")
      .reverse();
    const pendingEventEmails = inbox
      .filter((m) => m.category === "stadium_event_offer" && m.actionStatus === "pending")
      .reverse();
    const canSelfScheduleEvents =
      momentum.stadiumTier.level >= 2 || momentum.commercialAppeal >= 28;
    const stadiumProfile = getEffectiveStadiumProfile(userClub);
    const temporaryVenueOffers = generateTemporaryVenueOffers(save, userClub);
    const activeProjectProgress = stadiumProfile.activeProject
      ? getActiveProjectProgress(stadiumProfile.activeProject, save.currentDate)
      : null;

    finances = {
      momentum,
      creditProfile,
      loanOffers: creditProfile.unlockedOffers,
      sponsorGroups: generateSponsorOffersBySlot(userClub, save.currentDate, momentum),
      pendingSponsorEmails,
      pendingEventEmails,
      canSelfScheduleEvents,
      unlockedEvents: eventGroups.unlocked,
      lockedEvents: eventGroups.locked,
      estimatedEventRevenueById,
      pitchRepairCost: getPitchRepairCost(userClub),
      freeEventDates: getSuggestedFreeEventDates(save, userClub.id, 6),
      maxStadiumCapacity: MAX_STADIUM_CAPACITY,
      stadiumProfile,
      temporaryVenueOffers,
      activeProjectProgress,
    };
  }

  return {
    chemistry,
    unreadInboxCount,
    fanConfidence,
    avgSquadMorale,
    pendingInterviewCount,
    sortedStandingsBySeasonId,
    board,
    youthCosts: {
      upgradeCost: userClub ? getYouthUpgradeCost(userClub.youthLevel) : 0,
      sub17Cost: getYouthRecruitCost("sub17"),
      sub20Cost: getYouthRecruitCost("sub20"),
      focusedCost: userClub ? getYouthPlayerInvestmentCost("focused", userClub.youthLevel) : 0,
      eliteCost: userClub ? getYouthPlayerInvestmentCost("elite", userClub.youthLevel) : 0,
      monthlyUpkeepCost: userClub ? getYouthMonthlyUpkeepCost(userClub) : 0,
      reopenCost: userClub ? getYouthReopenCost(userClub) : 0,
    },
    scoutCosts: {
      quickScoutCost: QUICK_SCOUT_COST,
      mission14: calculateScoutMissionCost(14),
      mission30: calculateScoutMissionCost(30),
      mission60: calculateScoutMissionCost(60),
    },
    scoutedPlayers,
    finances,
    squadLineup,
    brasfootRankings: calculateBrasfootRankings(save),
  };
}

