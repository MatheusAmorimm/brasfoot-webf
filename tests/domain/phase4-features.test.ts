import { describe, expect, it } from "vitest";
import { createCustomPlayer, editPlayer } from "@/application/use-cases/edit-player.use-case";
import {
  promoteYouthPlayer,
  recruitYouthProspect,
  upgradeYouthAcademy,
} from "@/application/use-cases/manage-youth-academy.use-case";
import { simulateMatchday } from "@/application/use-cases/simulate-matchday.use-case";
import type { Club } from "@/domain/entities/club";
import { createEmptySeasonStats, type Player } from "@/domain/entities/player";
import type { GameSave } from "@/domain/entities/save";
import { evaluateAchievements } from "@/domain/services/achievement-service";
import { calculatePotm } from "@/domain/services/award-calculator";
import { evaluateBoardStatus } from "@/domain/services/board-service";
import { createSeededRng } from "@/domain/services/seeded-rng";

function buildSave(): GameSave {
  const club: Club = {
    id: "10000000-0000-4000-8000-000000000001",
    regionId: "20000000-0000-4000-8000-000000000001",
    leagueId: "30000000-0000-4000-8000-000000000001",
    stateCode: "SP",
    slug: "clube-p4",
    name: "Clube P4",
    primaryColor: "#10b981",
    secondaryColor: "#ffffff",
    stadiumName: "Arena P4",
    stadiumCapacity: 40000,
    stadiumNamingRights: null,
    pitchCondition: 95,
    coachName: "Técnico P4",
    reputation: 82,
    youthLevel: 70,
    cohesion: 72,
    finances: {
      balance: 20_000_000,
      totalDebt: 0,
      monthlyWageBill: 400_000,
      missedPayments: 0,
      transferbanUntil: null,
      ffpPointsDeducted: 0,
    },
    tactics: { formation: "4-3-3", mentality: "balanced", starterIds: [], captainId: null },
  };
  const star: Player = {
    id: "40000000-0000-4000-8000-000000000001",
    clubId: club.id,
    name: "Estrela P4",
    age: 20,
    nationalityCode: "BRA",
    primaryPosition: "ATA",
    secondaryPositions: [],
    preferredFoot: "right",
    attributes: { kind: "outfield", pace: 86, shooting: 85, passing: 76, dribbling: 84, defending: 35, physical: 77 },
    overall: 81,
    potential: 90,
    playStyles: ["clinical_finisher"],
    marketValue: 12_000_000,
    wage: 90_000,
    contractEndDate: "2029-12-31",
    releaseClauseDomestic: null,
    releaseClauseInternational: null,
    morale: 85,
    stamina: 100,
    injuredUntil: null,
    suspendedMatches: 0,
    isYouth: false,
    isStarter: true,
    seasonsAtClub: 2,
    seasonStats: { ...createEmptySeasonStats(), appearances: 5, goals: 6, assists: 2, ratingSum: 39, ratingCount: 5 },
    loanFromClubId: null,
  };

  return {
    id: "50000000-0000-4000-8000-000000000004",
    name: "Save Fase 4",
    gameMode: "realistic",
    currentDate: "2026-03-25",
    userClubId: club.id,
    boardConfidence: 72,
    activeCountryCodes: ["BRA"],
    rngState: 404,
    snapshotVersion: 1,
    world: {
      regions: [{ id: club.regionId, countryCode: "BRA", name: "Brasil", confederation: "CONMEBOL", calendarType: "annual", climateZone: "tropical", hemisphere: "south" }],
      leagues: [{ id: club.leagueId!, regionId: club.regionId, name: "Série A", competitionType: "league", division: 1, clubCount: 2, promotedCount: 0, relegatedCount: 0, doubleRoundRobin: true, stateCode: null, seasonStartMonth: 1, seasonEndMonth: 12 }],
      seasons: [{ id: "60000000-0000-4000-8000-000000000001", leagueId: club.leagueId!, seasonNumber: 1, label: "2026", startDate: "2026-01-18", endDate: "2026-12-08", status: "active", championClubId: null, standings: [{ clubId: club.id, played: 5, won: 4, drawn: 1, lost: 0, goalsFor: 12, goalsAgainst: 3, points: 13, pointDeduction: 0 }] }],
      clubs: [club],
      players: [star],
      playerHistory: [],
      contracts: [],
      sponsorships: [],
      loans: [],
      stadiumEvents: [],
      fixtures: [
        { id: "70000000-0000-4000-8000-000000000001", leagueId: club.leagueId!, seasonId: "60000000-0000-4000-8000-000000000001", round: 1, stage: "regular", matchDate: "2026-03-01", homeClubId: club.id, awayClubId: club.id, homeGoals: 2, awayGoals: 0, weather: null, status: "played" },
      ],
      matchLogs: [],
      awards: [{ id: "80000000-0000-4000-8000-000000000001", seasonId: null, leagueId: null, awardType: "ballon_dor", periodLabel: "2026", awardedDate: "2026-03-20", winnerPlayerId: star.id, winnerClubId: club.id, winnerName: star.name }],
      news: [],
    },
  };
}

describe("Phase 4 Features", () => {
  it("calculates POTM awards and records monthly playerHistory snapshots", () => {
    const save = buildSave();
    const rng = createSeededRng(10);
    const potm = calculatePotm(
      save.world.clubs[0]!.leagueId!,
      "03/2026",
      "2026-04-01",
      new Set([save.world.clubs[0]!.id]),
      save.world.players,
      rng,
    );
    expect(potm.some((a) => a.awardType === "potm")).toBe(true);
    expect(potm.some((a) => a.awardType === "team_of_month")).toBe(true);

    const next = simulateMatchday(save, "2026-04-02").save;
    expect(next.world.playerHistory.length).toBeGreaterThanOrEqual(1);
    expect(next.world.awards.some((a) => a.awardType === "potm")).toBe(true);
  });

  it("upgrades youth academy, recruits sub-17 prospects, and promotes them", () => {
    let save = buildSave();
    const clubId = save.userClubId!;

    const up = upgradeYouthAcademy(save, clubId);
    expect(up.ok).toBe(true);
    save = up.save;
    expect(save.world.clubs[0]?.youthLevel).toBe(75);

    const rec = recruitYouthProspect(save, clubId, "sub17");
    expect(rec.ok).toBe(true);
    expect(rec.player?.isYouth).toBe(true);
    expect(rec.player?.age).toBeLessThanOrEqual(17);
    save = rec.save;

    const prom = promoteYouthPlayer(save, clubId, rec.player!.id);
    expect(prom.ok).toBe(true);
    const promoted = prom.save.world.players.find((p) => p.id === rec.player!.id);
    expect(promoted?.isYouth).toBe(false);
  });

  it("edits existing players and creates custom goalkeepers with live overall recalculation", () => {
    let save = buildSave();
    const existing = save.world.players[0]!;

    const edited = editPlayer(save, {
      playerId: existing.id,
      clubId: save.userClubId!,
      name: "Estrela Editada",
      age: 21,
      nationalityCode: "BRA",
      primaryPosition: "ATA",
      preferredFoot: "both",
      potential: 96,
      playStyles: ["clinical_finisher", "finesse_shot", "speedster"],
      attributes: { kind: "outfield", pace: 95, shooting: 94, passing: 85, dribbling: 92, defending: 40, physical: 85 },
    });
    expect(edited.ok).toBe(true);
    expect(edited.player?.overall).toBeGreaterThanOrEqual(89);
    save = edited.save;

    const created = createCustomPlayer(save, {
      clubId: save.userClubId!,
      name: "Muralha GK",
      age: 24,
      nationalityCode: "BRA",
      primaryPosition: "GOL",
      preferredFoot: "right",
      potential: 90,
      playStyles: ["penalty_saver"],
      attributes: { kind: "goalkeeper", diving: 88, handling: 86, kicking: 78, reflexes: 91, speed: 55, positioning: 87 },
    });
    expect(created.ok).toBe(true);
    expect(created.player?.overall).toBeGreaterThanOrEqual(85);
  });

  it("evaluates board objectives and unlocks global achievements", () => {
    const save = buildSave();
    const board = evaluateBoardStatus(save);
    expect(board.objectives.length).toBe(3);
    expect(board.confidence).toBeGreaterThanOrEqual(save.boardConfidence);

    const unlocked = evaluateAchievements(save, new Set(), "2026-03-25");
    const keys = unlocked.map((a) => a.key);
    expect(keys).toContain("first_win");
    expect(keys).toContain("debt_free");
    expect(keys).toContain("youth_gem");
    expect(keys).toContain("ballon_dor_club");
  });
});

