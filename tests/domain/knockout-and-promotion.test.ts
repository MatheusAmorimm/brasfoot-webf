import { describe, expect, it } from "vitest";
import type { Club } from "@/domain/entities/club";
import type { League, Region, Season } from "@/domain/entities/competition";
import type { Fixture } from "@/domain/entities/fixture";
import {
  advanceCupBrackets,
  getFixtureWinnerClubId,
  resolvePenaltyShootout,
} from "@/domain/services/knockout-engine";
import {
  runSeasonSanityCheck,
  transitionRegionSeason,
} from "@/domain/services/season-transition-service";
import { createSeededRng } from "@/domain/services/seeded-rng";

function makeClub(
  id: string,
  name: string,
  regionId: string,
  leagueId: string | null,
  stateLeagueId: string | null,
): Club {
  return {
    id,
    regionId,
    leagueId,
    stateLeagueId,
    stateCode: "SP",
    slug: id,
    name,
    primaryColor: "#10b981",
    secondaryColor: "#ffffff",
    stadiumName: "Arena",
    stadiumCapacity: 15_000,
    stadiumNamingRights: null,
    pitchCondition: 95,
    coachName: "Coach",
    reputation: 60,
    youthLevel: 60,
    cohesion: 70,
    finances: {
      balance: 5_000_000,
      totalDebt: 0,
      monthlyWageBill: 200_000,
      missedPayments: 0,
      transferbanUntil: null,
      ffpPointsDeducted: 0,
    },
    tactics: { formation: "4-3-3", mentality: "balanced", starterIds: [], captainId: null },
  };
}

describe("Phase 5 — Knockout Cups, Penalties & State-to-Série D Promotion", () => {
  it("resolves penalty shootouts decisively and advances knockout cups through Final + champion prize", () => {
    const rng = createSeededRng(505);
    const regionId = rng.uuid();
    const cupId = rng.uuid();
    const seasonId = rng.uuid();
    const clubs = [
      makeClub(rng.uuid(), "Alpha", regionId, null, cupId),
      makeClub(rng.uuid(), "Beta", regionId, null, cupId),
      makeClub(rng.uuid(), "Gamma", regionId, null, cupId),
      makeClub(rng.uuid(), "Delta", regionId, null, cupId),
    ];

    const shootout = resolvePenaltyShootout(clubs[0]!, clubs[1]!, [], [], rng);
    expect(shootout.homePenalties).not.toBe(shootout.awayPenalties);
    expect([clubs[0]!.id, clubs[1]!.id]).toContain(shootout.winnerClubId);

    const cupLeague: League = {
      id: cupId,
      regionId,
      name: "Copa Brasil",
      competitionType: "national_cup",
      division: 1,
      clubCount: 4,
      promotedCount: 0,
      relegatedCount: 0,
      doubleRoundRobin: false,
      stateCode: null,
      seasonStartMonth: 2,
      seasonEndMonth: 11,
    };

    const season: Season = {
      id: seasonId,
      leagueId: cupId,
      seasonNumber: 1,
      label: "2026",
      startDate: "2026-02-01",
      endDate: "2026-11-30",
      status: "active",
      championClubId: null,
      standings: [],
    };

    const semis: Fixture[] = [
      {
        id: rng.uuid(),
        leagueId: cupId,
        seasonId,
        round: 1,
        stage: "semi",
        matchDate: "2026-05-01",
        homeClubId: clubs[0]!.id,
        awayClubId: clubs[1]!.id,
        homeGoals: 1,
        awayGoals: 1,
        penaltyHomeGoals: 5,
        penaltyAwayGoals: 4,
        weather: null,
        status: "played",
      },
      {
        id: rng.uuid(),
        leagueId: cupId,
        seasonId,
        round: 1,
        stage: "semi",
        matchDate: "2026-05-01",
        homeClubId: clubs[2]!.id,
        awayClubId: clubs[3]!.id,
        homeGoals: 2,
        awayGoals: 0,
        weather: null,
        status: "played",
      },
    ];
    expect(getFixtureWinnerClubId(semis[0]!)).toBe(clubs[0]!.id);

    // Semis -> Final
    const toFinal = advanceCupBrackets([cupLeague], [season], semis, clubs, "2026-05-02", rng);
    const finalMatch = toFinal.fixtures.find((f) => f.stage === "final");
    expect(finalMatch).toBeDefined();

    // Play Final -> Crown Champion + Prize Money
    const playedFinal = toFinal.fixtures.map((f) =>
      f.stage === "final" ? { ...f, homeGoals: 3, awayGoals: 1, status: "played" as const } : f,
    );
    const finished = advanceCupBrackets(
      [cupLeague],
      toFinal.seasons,
      playedFinal,
      toFinal.clubs,
      "2026-05-20",
      rng,
    );
    expect(finished.seasons[0]?.status).toBe("completed");
    expect(finished.seasons[0]?.championClubId).toBe(clubs[0]!.id);
    const champClub = finished.clubs.find((c) => c.id === clubs[0]!.id);
    expect(champClub?.finances.balance).toBeGreaterThan(5_000_000);
    expect(finished.news.some((n) => n.title.includes("CAMPEÃO"))).toBe(true);
  });

  it("swaps relegated lowest-division club with best Sem Divisão state club keeping sanity checks green", () => {
    const rng = createSeededRng(707);
    const region: Region = {
      id: rng.uuid(),
      countryCode: "BRA",
      name: "Brasil",
      confederation: "CONMEBOL",
      calendarType: "annual",
      climateZone: "tropical",
      hemisphere: "south",
    };
    const serieDId = rng.uuid();
    const stateId = rng.uuid();

    const serieD: League = {
      id: serieDId,
      regionId: region.id,
      name: "Brasileirão Série D",
      competitionType: "league",
      division: 4,
      clubCount: 4,
      promotedCount: 0,
      relegatedCount: 1,
      doubleRoundRobin: true,
      stateCode: null,
      seasonStartMonth: 1,
      seasonEndMonth: 12,
    };
    const stateLeague: League = {
      id: stateId,
      regionId: region.id,
      name: "Paulistão A2",
      competitionType: "state_cup",
      division: 2,
      tier: 2,
      clubCount: 2,
      promotedCount: 0,
      relegatedCount: 0,
      doubleRoundRobin: false,
      stateCode: "SP",
      seasonStartMonth: 1,
      seasonEndMonth: 4,
    };

    const c1 = makeClub(rng.uuid(), "D1", region.id, serieDId, null);
    const c2 = makeClub(rng.uuid(), "D2", region.id, serieDId, null);
    const c3 = makeClub(rng.uuid(), "D3", region.id, serieDId, null);
    const c4 = makeClub(rng.uuid(), "D4 Rebaixado", region.id, serieDId, stateId);
    const juv = makeClub(rng.uuid(), "Juventus-SP", region.id, null, stateId);

    const world = {
      regions: [region],
      leagues: [serieD, stateLeague],
      seasons: [
        {
          id: rng.uuid(),
          leagueId: serieDId,
          seasonNumber: 1,
          label: "2026",
          startDate: "2026-01-18",
          endDate: "2026-12-08",
          status: "active" as const,
          championClubId: null,
          standings: [
            { clubId: c1.id, played: 6, won: 5, drawn: 0, lost: 1, goalsFor: 10, goalsAgainst: 3, points: 15, pointDeduction: 0 },
            { clubId: c2.id, played: 6, won: 3, drawn: 1, lost: 2, goalsFor: 7, goalsAgainst: 6, points: 10, pointDeduction: 0 },
            { clubId: c3.id, played: 6, won: 2, drawn: 1, lost: 3, goalsFor: 5, goalsAgainst: 7, points: 7, pointDeduction: 0 },
            { clubId: c4.id, played: 6, won: 0, drawn: 1, lost: 5, goalsFor: 2, goalsAgainst: 12, points: 1, pointDeduction: 0 },
          ],
        },
        {
          id: rng.uuid(),
          leagueId: stateId,
          seasonNumber: 1,
          label: "2026",
          startDate: "2026-01-14",
          endDate: "2026-04-12",
          status: "active" as const,
          championClubId: null,
          standings: [
            { clubId: juv.id, played: 4, won: 4, drawn: 0, lost: 0, goalsFor: 9, goalsAgainst: 1, points: 12, pointDeduction: 0 },
            { clubId: c4.id, played: 4, won: 1, drawn: 0, lost: 3, goalsFor: 3, goalsAgainst: 7, points: 3, pointDeduction: 0 },
          ],
        },
      ],
      clubs: [c1, c2, c3, c4, juv],
      players: [],
      playerHistory: [],
      contracts: [],
      sponsorships: [],
      loans: [],
      stadiumEvents: [],
      fixtures: [],
      matchLogs: [],
      awards: [],
      news: [],
    };

    const res = transitionRegionSeason(world, region, 2027, "2026-12-10", rng);
    expect(res.sanity.ok, res.sanity.errors.join("; ")).toBe(true);
    expect(runSeasonSanityCheck(res.world, region.id).ok).toBe(true);

    const juvAfter = res.world.clubs.find((c) => c.id === juv.id);
    const c4After = res.world.clubs.find((c) => c.id === c4.id);
    expect(juvAfter?.leagueId).toBe(serieDId);
    expect(c4After?.leagueId).toBeNull();
  });
});

