import { describe, expect, it } from "vitest";
import { buildGameView } from "@/application/use-cases/build-game-view.use-case";
import { commitLiveMatch } from "@/application/use-cases/commit-live-match.use-case";
import { executeGameCommand } from "@/application/use-cases/execute-game-command.use-case";
import { prepareLiveMatch } from "@/application/use-cases/prepare-live-match.use-case";
import type { Club } from "@/domain/entities/club";
import { createEmptySeasonStats, type Player } from "@/domain/entities/player";
import type { GameSave } from "@/domain/entities/save";
import { createSeededRng } from "@/domain/services/seeded-rng";

const rng = createSeededRng(7);
const u = () => rng.uuid();

function makeTestSave(): GameSave {
  const rId = u();
  const lId = u();
  const sId = u();
  const clubs: Club[] = ["Alpha", "Beta"].map((name) => ({
    id: u(),
    regionId: rId,
    leagueId: lId,
    stateLeagueId: null,
    stateCode: "SP",
    slug: name.toLowerCase(),
    assetKey: name.toLowerCase(),
    name,
    primaryColor: "#10b981",
    secondaryColor: "#ffffff",
    stadiumName: `${name} Arena`,
    stadiumCapacity: 22_000,
    stadiumNamingRights: null,
    pitchCondition: 90,
    coachName: "Professor",
    reputation: 70,
    youthLevel: 65,
    cohesion: 70,
    finances: {
      balance: 12_000_000,
      totalDebt: 0,
      monthlyWageBill: 100_000,
      missedPayments: 0,
      transferbanUntil: null,
      ffpPointsDeducted: 0,
    },
    tactics: {
      formation: "4-3-3",
      mentality: "balanced",
      starterIds: [],
      captainId: null,
    },
  }));

  const players: Player[] = [];
  for (const club of clubs) {
    for (let i = 0; i < 12; i++) {
      const isGk = i === 0;
      players.push({
        id: u(),
        clubId: club.id,
        name: `${club.name}-${i}`,
        age: 22,
        nationalityCode: "BRA",
        primaryPosition: isGk ? "GOL" : i < 5 ? "ZAG" : i < 9 ? "MC" : "ATA",
        secondaryPositions: [],
        preferredFoot: "right",
        attributes: isGk
          ? {
              kind: "goalkeeper",
              diving: 72,
              handling: 72,
              kicking: 68,
              reflexes: 74,
              speed: 50,
              positioning: 72,
            }
          : {
              kind: "outfield",
              pace: 75,
              shooting: 72,
              passing: 74,
              dribbling: 73,
              defending: 62,
              physical: 71,
            },
        overall: 72,
        potential: 82,
        playStyles: [],
        marketValue: 2_000_000,
        wage: 40_000,
        contractEndDate: "2027-12-31",
        releaseClauseDomestic: 4_000_000,
        releaseClauseInternational: 6_000_000,
        morale: 75,
        stamina: 100,
        injuredUntil: null,
        suspendedMatches: 0,
        isYouth: false,
        isStarter: i < 11,
        seasonsAtClub: 1,
        seasonStats: createEmptySeasonStats(),
        loanFromClubId: null,
      });
    }
  }

  return {
    id: u(),
    name: "Backend Arch Test",
    gameMode: "realistic",
    currentDate: "2026-02-01",
    userClubId: clubs[0]!.id,
    boardConfidence: 72,
    activeCountryCodes: ["BRA"],
    rngState: 99,
    snapshotVersion: 1,
    world: {
      regions: [
        {
          id: rId,
          countryCode: "BRA",
          name: "Brasil",
          confederation: "CONMEBOL",
          calendarType: "annual",
          climateZone: "tropical",
          hemisphere: "south",
        },
      ],
      leagues: [
        {
          id: lId,
          regionId: rId,
          name: "Liga Teste",
          competitionType: "league",
          division: 1,
          clubCount: 2,
          promotedCount: 0,
          relegatedCount: 0,
          doubleRoundRobin: true,
          stateCode: null,
          seasonStartMonth: 1,
          seasonEndMonth: 12,
        },
      ],
      seasons: [
        {
          id: sId,
          leagueId: lId,
          seasonNumber: 1,
          label: "2026",
          startDate: "2026-01-10",
          endDate: "2026-12-10",
          status: "active",
          championClubId: null,
          standings: clubs.map((c) => ({
            clubId: c.id,
            played: 0,
            won: 0,
            drawn: 0,
            lost: 0,
            goalsFor: 0,
            goalsAgainst: 0,
            points: 0,
            pointDeduction: 0,
          })),
        },
      ],
      clubs,
      players,
      playerHistory: [],
      contracts: [],
      sponsorships: [],
      loans: [],
      stadiumEvents: [],
      fixtures: [
        {
          id: u(),
          leagueId: lId,
          seasonId: sId,
          round: 1,
          stage: "regular",
          matchDate: "2026-02-05",
          homeClubId: clubs[0]!.id,
          awayClubId: clubs[1]!.id,
          homeGoals: null,
          awayGoals: null,
          weather: null,
          status: "scheduled",
        },
      ],
      matchLogs: [],
      awards: [],
      news: [],
      internationalTournaments: [],
    },
  };
}

describe("Backend / Frontend Clean Architecture Boundary", () => {
  it("computes full GameDerivedViewDto entirely on the backend", () => {
    const save = makeTestSave();
    const view = buildGameView(save);
    expect(view.chemistry).toBeGreaterThanOrEqual(0);
    expect(view.board.objectives.length).toBeGreaterThan(0);
    expect(view.finances).not.toBeNull();
    expect(view.finances!.loanOffers.length).toBeGreaterThan(0);
    expect(view.finances!.sponsorGroups.length).toBe(5);
    expect(Object.keys(view.sortedStandingsBySeasonId).length).toBe(1);
  });

  it("executes tactics, youth, and stadium commands via executeGameCommand", () => {
    const save = makeTestSave();
    const t = executeGameCommand(save, {
      type: "update_tactics",
      formation: "4-4-2",
      mentality: "attacking",
      starterIds: [],
    });
    expect(t.ok).toBe(true);
    expect(t.save.world.clubs[0]!.tactics.formation).toBe("4-4-2");

    const y = executeGameCommand(t.save, { type: "recruit_youth", category: "sub17" });
    expect(y.ok).toBe(true);
    expect(y.save.world.players.length).toBe(save.world.players.length + 1);

    const e = executeGameCommand(y.save, { type: "expand_stadium" });
    expect(e.ok).toBe(true);
    expect(e.save.world.clubs[0]!.stadiumCapacity).toBeGreaterThan(22_000);
  });

  it("prepares and commits live matches on the backend", () => {
    const save = makeTestSave();
    const prep = prepareLiveMatch(save);
    expect(prep.kind).toBe("ready");
    if (prep.kind !== "ready") return;

    const reserve = save.world.players.find(
      (p) => p.clubId === save.userClubId && !p.isStarter,
    )!;
    const committed = commitLiveMatch(prep.session, "attacking", [
      { playerId: reserve.id, minute: 70 },
    ]);
    expect(committed.save.world.fixtures[0]!.status).toBe("played");
    expect(committed.view).toBeDefined();
  });
});

