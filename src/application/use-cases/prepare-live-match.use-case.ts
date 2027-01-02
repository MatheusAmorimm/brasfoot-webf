import type {
  GameDerivedViewDto,
  LiveMatchSessionDto,
  LiveRoundGoalEventDto,
  LiveRoundMatchDto,
} from "@/application/dtos/game-view.dto";
import { advanceRegionSeason } from "@/application/use-cases/advance-season.use-case";
import { buildGameView } from "@/application/use-cases/build-game-view.use-case";
import { simulateMatchday } from "@/application/use-cases/simulate-matchday.use-case";
import type { GameSave } from "@/domain/entities/save";
import { generateMatchWeather } from "@/domain/services/climate-engine";
import {
  FORMATION_SLOTS,
  resolveSquadLineup,
} from "@/domain/services/lineup-service";
import { simulateMatch } from "@/domain/services/match-simulator";
import { createSeededRng, parseIsoDate } from "@/domain/services/seeded-rng";
import { getEffectiveStadiumProfile } from "@/domain/services/stadium-renovation-service";

export type PrepareLiveMatchResult =
  | { readonly kind: "ready"; readonly session: LiveMatchSessionDto }
  | {
      readonly kind: "season_advanced";
      readonly save: GameSave;
      readonly view: GameDerivedViewDto;
    }
  | { readonly kind: "none" };

export function prepareLiveMatch(
  activeSave: GameSave,
  runtimeSeed?: number,
): PrepareLiveMatchResult {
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

  const simResult = simulateMatchday(activeSave, nextFixture.matchDate, runtimeSeed);
  const playedFixture = simResult.save.world.fixtures.find((f) => f.id === nextFixture.id);
  const playedLog = simResult.matchLogs.find((l) => l.fixtureId === nextFixture.id);

  const fallbackSeed =
    (((activeSave.rngState + 17) ^ ((runtimeSeed ?? 0) >>> 0)) >>> 0) || 1;
  const rng = createSeededRng(fallbackSeed);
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
  const leagueById = new Map(activeSave.world.leagues.map((l) => [l.id, l]));
  const playerById = new Map(activeSave.world.players.map((p) => [p.id, p]));
  const logByFixtureId = new Map(simResult.matchLogs.map((l) => [l.fixtureId, l]));

  const sameDayFixtures = simResult.save.world.fixtures
    .filter((f) => {
      if (f.matchDate !== nextFixture.matchDate || f.status !== "played") return false;
      if (f.leagueId === nextFixture.leagueId) return true;
      return leagueById.get(f.leagueId)?.regionId === region.id;
    })
    .sort((a, b) => {
      const aSame = a.leagueId === nextFixture.leagueId ? 0 : 1;
      const bSame = b.leagueId === nextFixture.leagueId ? 0 : 1;
      if (aSame !== bSame) return aSame - bSame;

      const aUser = a.id === nextFixture.id ? 0 : 1;
      const bUser = b.id === nextFixture.id ? 0 : 1;
      if (aUser !== bUser) return aUser - bUser;

      const leagueA = leagueById.get(a.leagueId);
      const leagueB = leagueById.get(b.leagueId);
      const tierA = leagueA?.tier ?? leagueA?.division ?? 99;
      const tierB = leagueB?.tier ?? leagueB?.division ?? 99;
      if (tierA !== tierB) return tierA - tierB;

      const nameCmp = (leagueA?.name ?? "").localeCompare(leagueB?.name ?? "");
      if (nameCmp !== 0) return nameCmp;

      const homeA = clubById.get(a.homeClubId)?.name ?? "";
      const homeB = clubById.get(b.homeClubId)?.name ?? "";
      return homeA.localeCompare(homeB);
    });

  const sameCompetitionCount = sameDayFixtures.filter(
    (f) => f.leagueId === nextFixture.leagueId,
  ).length;
  const cappedFixtures = sameDayFixtures.slice(0, Math.max(24, sameCompetitionCount));

  const roundSummary: LiveRoundMatchDto[] = cappedFixtures.map((f) => {
    const home = clubById.get(f.homeClubId);
    const away = clubById.get(f.awayClubId);
    const fixLeague = leagueById.get(f.leagueId);
    const rawEvents =
      logByFixtureId.get(f.id)?.events ??
      (f.id === nextFixture.id ? (fallbackSim?.matchLog.events ?? []) : []);

    const goalEvents: LiveRoundGoalEventDto[] = rawEvents
      .filter((ev) => ev.type === "goal")
      .map(
        (ev): LiveRoundGoalEventDto => ({
          minute: ev.minute,
          side: ev.clubId === f.homeClubId ? "home" : "away",
          scorerName: (ev.playerId ? playerById.get(ev.playerId)?.name : undefined) ?? "Gol",
        }),
      )
      .sort((a, b) => a.minute - b.minute);

    return {
      fixtureId: f.id,
      competitionName: fixLeague?.name ?? league.name,
      isUserMatch: f.id === nextFixture.id,
      isSameCompetition: f.leagueId === nextFixture.leagueId,
      homeName: home?.name ?? "Casa",
      awayName: away?.name ?? "Fora",
      homeAssetKey: home?.assetKey,
      awayAssetKey: away?.assetKey,
      homePrimaryColor: home?.primaryColor ?? "#16a34a",
      homeSecondaryColor: home?.secondaryColor ?? "#ffffff",
      awayPrimaryColor: away?.primaryColor ?? "#38bdf8",
      awaySecondaryColor: away?.secondaryColor ?? "#ffffff",
      homeGoals: f.homeGoals ?? 0,
      awayGoals: f.awayGoals ?? 0,
      penaltyHomeGoals: f.penaltyHomeGoals ?? null,
      penaltyAwayGoals: f.penaltyAwayGoals ?? null,
      goalEvents,
    };
  });

  const isUserHome = homeClub.id === activeSave.userClubId;
  const userClub = isUserHome ? homeClub : awayClub;
  const oppClub = isUserHome ? awayClub : homeClub;
  const userSquad = activeSave.world.players.filter(
    (p) => p.clubId === userClub.id && !p.isYouth,
  );
  const oppSquad = activeSave.world.players.filter(
    (p) => p.clubId === oppClub.id && !p.isYouth,
  );
  const resolvedUserLineup = resolveSquadLineup(userClub, userSquad);
  const resolvedOppLineup = resolveSquadLineup(oppClub, oppSquad);

  const toLineupDto = (resolved: typeof resolvedUserLineup) => ({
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
  });

  const homeProfile = getEffectiveStadiumProfile(homeClub);
  const displayHomeClub = homeProfile.activeProject?.requiresRelocation
    ? {
        ...homeClub,
        stadiumName: homeProfile.temporaryLease
          ? `${homeProfile.temporaryLease.venueName} (Alugado)`
          : "Estádio Municipal (Temporário)",
        stadiumNamingRights: null,
        stadiumCapacity: homeProfile.temporaryLease?.capacity ?? 5_000,
      }
    : homeClub;

  return {
    kind: "ready",
    session: {
      fixture: nextFixture,
      homeClub: displayHomeClub,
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
      isUserHome,
      simulatedRoundSave: simResult.save,
      roundSummary,
      formationLayouts: FORMATION_SLOTS,
      userLineup: toLineupDto(resolvedUserLineup),
      opponentLineup: toLineupDto(resolvedOppLineup),
      attendance: playedLog?.attendance ?? fallbackSim?.matchLog.attendance ?? 0,
      gateRevenue: playedLog?.gateRevenue ?? fallbackSim?.matchLog.gateRevenue ?? 0,
    },
  };
}

