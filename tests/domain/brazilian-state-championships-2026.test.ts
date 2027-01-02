import fs from "node:fs";
import path from "node:path";
import { describe, expect, it } from "vitest";
import { createSaveFromCatalog } from "@/application/use-cases/create-save.use-case";
import type { Club } from "@/domain/entities/club";
import type { StateCode } from "@/domain/entities/state-championship-rules";
import { runSeasonSanityCheck } from "@/domain/services/season-transition-service";
import { createSeededRng } from "@/domain/services/seeded-rng";
import {
  ALL_STATE_CODES,
  getOfficialStateQualifyCount,
  getStateChampionshipRegulation,
  STATE_CHAMPIONSHIP_REGULATIONS_2026,
} from "@/domain/services/state-championship-regulations";
import { simulateFullStateChampionship } from "@/domain/services/state-championship-engine";
import { sortStateStandings } from "@/domain/services/state-standings-sorter";
import { ensureCatalogLoaded } from "@/infrastructure/catalog/catalog-loader";

const catalogPath = path.join(process.cwd(), "data", "generated", "catalog.json");
const hasCatalog = fs.existsSync(catalogPath);

function makeClubs(count: number, stateCode: StateCode, seed = 100): Club[] {
  const rng = createSeededRng(seed);
  const regionId = rng.uuid();
  return Array.from({ length: count }, (_, i) => ({
    id: rng.uuid(),
    regionId,
    leagueId: null,
    stateLeagueId: null,
    stateCode,
    slug: `${stateCode.toLowerCase()}-club-${i + 1}`,
    assetKey: `${stateCode.toLowerCase()}_club_${i + 1}`,
    name: `${stateCode} Clube ${i + 1}`,
    primaryColor: "#16a34a",
    secondaryColor: "#ffffff",
    stadiumName: `Estádio ${stateCode} ${i + 1}`,
    stadiumCapacity: 12_000,
    stadiumNamingRights: null,
    pitchCondition: 90,
    coachName: "Técnico",
    reputation: 78 - i * 2,
    youthLevel: 55,
    cohesion: 65,
    finances: {
      balance: 2_000_000,
      totalDebt: 0,
      monthlyWageBill: 150_000,
      missedPayments: 0,
      transferbanUntil: null,
      ffpPointsDeducted: 0,
    },
    tactics: {
      formation: "4-4-2",
      mentality: "balanced",
      starterIds: [],
      captainId: null,
    },
  }));
}

const EXPECTED_PHASE1_GAMES: Readonly<Record<StateCode, number>> = {
  SP: 8,
  RJ: 6,
  MG: 8,
  ES: 9,
  RS: 6,
  PR: 6,
  SC: 6,
  BA: 9,
  PE: 7,
  CE: 4,
  AL: 7,
  SE: 9,
  PB: 9,
  RN: 7,
  MA: 7,
  PI: 7,
  AM: 4,
  PA: 6,
  RO: 12,
  AC: 7,
  TO: 7,
  RR: 8,
  AP: 7,
  GO: 8,
  DF: 9,
  MT: 9,
  MS: 9,
};

const EXPECTED_RELEGATED: Readonly<Record<StateCode, number>> = {
  SP: 2,
  RJ: 1,
  MG: 2,
  ES: 2,
  RS: 2,
  PR: 2,
  SC: 3,
  BA: 2,
  PE: 1,
  CE: 2,
  AL: 1,
  SE: 2,
  PB: 2,
  RN: 2,
  MA: 2,
  PI: 2,
  AM: 1,
  PA: 2,
  RO: 1,
  AC: 2,
  TO: 2,
  RR: 1,
  AP: 2,
  GO: 2,
  DF: 2,
  MT: 2,
  MS: 2,
};

describe("Brazilian State Championships 2026 (all 27 federations)", () => {
  it("registers all 27 state codes with exact official rules", () => {
    expect(ALL_STATE_CODES).toHaveLength(27);
    expect(new Set(ALL_STATE_CODES).size).toBe(27);

    for (const uf of ALL_STATE_CODES) {
      const reg = STATE_CHAMPIONSHIP_REGULATIONS_2026[uf];
      expect(reg.stateCode).toBe(uf);
      expect(reg.seasonYear).toBe(2026);
      expect(reg.points).toEqual({ win: 3, draw: 1, loss: 0 });
      expect(reg.tiebreakers.length).toBeGreaterThanOrEqual(4);
      expect(reg.summaryLabel.length).toBeGreaterThan(10);
      expect(reg.berths.copaDoBrasilSlots).toBeGreaterThanOrEqual(1);
    }

    expect(STATE_CHAMPIONSHIP_REGULATIONS_2026.RO.clubCount).toBe(7);
    expect(STATE_CHAMPIONSHIP_REGULATIONS_2026.RR.clubCount).toBe(9);
    expect(STATE_CHAMPIONSHIP_REGULATIONS_2026.RR.tiebreakers[1]).toBe("head_to_head");
    expect(STATE_CHAMPIONSHIP_REGULATIONS_2026.RR.tiebreakers[3]).toBe("goals_against_asc");
  });

  it("simulates all 27 state championships end-to-end with exact match counts, champions, and relegations", () => {
    for (let i = 0; i < ALL_STATE_CODES.length; i++) {
      const uf = ALL_STATE_CODES[i]!;
      const reg = getStateChampionshipRegulation(uf)!;
      const clubs = makeClubs(reg.clubCount, uf, 202600 + i * 31);
      const result = simulateFullStateChampionship(uf, clubs, 202600 + i * 17, 2026);

      expect(result.season.status, `${uf} should complete`).toBe("completed");
      expect(result.season.championClubId, `${uf} champion`).not.toBeNull();
      const st = result.season.stateTournament!;
      expect(st.runnerUpClubId, `${uf} runner-up`).not.toBeNull();
      expect(st.runnerUpClubId, `${uf} champ != runner-up`).not.toBe(result.season.championClubId);
      expect(st.relegatedClubIds.length, `${uf} relegated count`).toBe(EXPECTED_RELEGATED[uf]);
      expect(st.berths?.copaDoBrasil.length, `${uf} CdB berths`).toBe(reg.berths.copaDoBrasilSlots);

      // Phase-1 match count per club
      const p1Matches = result.fixtures.filter((f) =>
        uf === "AM"
          ? f.stage === "turn1_group"
          : f.stage === "regular" || f.stage.startsWith("group_"),
      );
      const countByClub = new Map<string, number>();
      for (const fx of p1Matches) {
        countByClub.set(fx.homeClubId, (countByClub.get(fx.homeClubId) ?? 0) + 1);
        countByClub.set(fx.awayClubId, (countByClub.get(fx.awayClubId) ?? 0) + 1);
      }
      for (const club of clubs) {
        expect(countByClub.get(club.id), `${uf} phase-1 games for ${club.name}`).toBe(
          EXPECTED_PHASE1_GAMES[uf],
        );
      }
    }
  });

  it("enforces Paulistão 2026 pot format (3 own-pot + 5 cross-pot = 8 unique opponents)", () => {
    const clubs = makeClubs(16, "SP", 777);
    const { fixtures, season } = simulateFullStateChampionship("SP", clubs, 777, 2026);
    const pots = season.stateTournament!.groups;
    expect(pots).toHaveLength(4);
    for (const pot of pots) expect(pot.clubIds).toHaveLength(4);

    const p1 = fixtures.filter((f) => f.stage === "regular");
    expect(p1).toHaveLength(64);
    const potOf = new Map<string, number>();
    pots.forEach((p, idx) => p.clubIds.forEach((id) => potOf.set(id, idx)));

    for (const club of clubs) {
      let own = 0;
      let cross = 0;
      const opps = new Set<string>();
      for (const fx of p1) {
        if (fx.homeClubId !== club.id && fx.awayClubId !== club.id) continue;
        const opp = fx.homeClubId === club.id ? fx.awayClubId : fx.homeClubId;
        opps.add(opp);
        if (potOf.get(opp) === potOf.get(club.id)) own += 1;
        else cross += 1;
      }
      expect(own).toBe(3);
      expect(cross).toBe(5);
      expect(opps.size).toBe(8);
    }

    // QF/SF single leg, Final two legs
    expect(getOfficialStateQualifyCount(getStateChampionshipRegulation("SP")!)).toBe(8);
    const quarterFixtures = fixtures.filter((f) => f.stage === "quarter");
    expect(quarterFixtures).toHaveLength(4);
    expect(fixtures.filter((f) => f.stage === "semi")).toHaveLength(2);
    expect(fixtures.filter((f) => f.stage === "final")).toHaveLength(2);

    // Exactly the top 8 of overall standings advance to quarterfinals; bottom 2 are relegated
    const overallSorted = sortStateStandings(
      season.standings,
      STATE_CHAMPIONSHIP_REGULATIONS_2026.SP.tiebreakers,
      p1,
    );
    const expectedTop8 = new Set(overallSorted.slice(0, 8).map((r) => r.clubId));
    const actualQuarterClubs = new Set(
      quarterFixtures.flatMap((f) => [f.homeClubId, f.awayClubId]),
    );
    expect(actualQuarterClubs).toEqual(expectedTop8);
    expect(season.stateTournament?.relegatedClubIds).toEqual(
      expect.arrayContaining(overallSorted.slice(-2).map((r) => r.clubId)),
    );
  });

  it("enforces RJ Taça Guanabara + Grupo X, MG Troféu Inconfidência, CE 2nd phase, and RS Taça Farroupilha", () => {
    const rj = simulateFullStateChampionship("RJ", makeClubs(12, "RJ", 1), 101, 2026);
    expect(rj.season.stateTournament?.secondaryTrophyWinners.taca_guanabara).toBeDefined();
    expect(rj.fixtures.filter((f) => f.stage === "relegation_quad")).toHaveLength(12);
    expect(rj.season.stateTournament?.relegatedClubIds).toHaveLength(1);

    const mg = simulateFullStateChampionship("MG", makeClubs(12, "MG", 2), 102, 2026);
    expect(mg.season.stateTournament?.secondaryTrophyWinners.trofeu_inconfidencia).toBeDefined();
    expect(mg.fixtures.filter((f) => f.stage === "final")).toHaveLength(1);

    const ce = simulateFullStateChampionship("CE", makeClubs(10, "CE", 3), 103, 2026);
    expect(ce.fixtures.filter((f) => f.stage === "phase2_group")).toHaveLength(9);
    expect(ce.fixtures.filter((f) => f.stage === "fifth_place")).toHaveLength(1);
    expect(ce.fixtures.filter((f) => f.stage === "relegation_quad")).toHaveLength(6);
    expect(ce.season.stateTournament?.fifthPlaceClubId).toBeDefined();

    const rs = simulateFullStateChampionship("RS", makeClubs(12, "RS", 4), 104, 2026);
    expect(rs.season.stateTournament?.secondaryTrophyWinners.taca_farroupilha).toBeDefined();
    expect(rs.season.stateTournament?.relegatedClubIds).toHaveLength(2);
  });

  it("enforces Roraimense (FRF) tiebreaker order: head-to-head before wins, goals against asc before goal diff", () => {
    const reg = STATE_CHAMPIONSHIP_REGULATIONS_2026.RR;
    const rows = [
      { clubId: "A", played: 2, won: 1, drawn: 0, lost: 1, goalsFor: 3, goalsAgainst: 2, points: 3, pointDeduction: 0 },
      { clubId: "B", played: 2, won: 1, drawn: 0, lost: 1, goalsFor: 2, goalsAgainst: 2, points: 3, pointDeduction: 0 },
    ];
    const h2hFixtures = [
      {
        id: "f1", leagueId: "l1", seasonId: "s1", round: 1, stage: "regular", matchDate: "2026-01-20",
        homeClubId: "B", awayClubId: "A", homeGoals: 2, awayGoals: 1, weather: null, status: "played" as const,
      },
    ];
    const sorted = sortStateStandings(rows, reg.tiebreakers, h2hFixtures);
    expect(sorted[0]?.clubId).toBe("B");
  });

  it("enforces AM turn-champion relegation immunity and dual-turn overall final logic", () => {
    const am = simulateFullStateChampionship("AM", makeClubs(8, "AM", 9), 909, 2026);
    const st = am.season.stateTournament!;
    expect(st.turn1ChampionClubId).toBeDefined();
    expect(st.turn2ChampionClubId).toBeDefined();
    expect(st.relegatedClubIds).toHaveLength(1);
    expect(st.relegatedClubIds).not.toContain(st.turn1ChampionClubId);
    expect(st.relegatedClubIds).not.toContain(st.turn2ChampionClubId);
    const hasOverallFinal = am.fixtures.some((f) => f.stage === "overall_final");
    expect(hasOverallFinal).toBe(st.turn1ChampionClubId !== st.turn2ChampionClubId);
  });

  it.skipIf(!hasCatalog)("creates valid saves with real catalog clubs for odd-count states (RO=7, RR=9) and passes sanity check", async () => {
    const catalog = await ensureCatalogLoaded();
    for (const uf of ["SP", "RJ", "CE", "AM", "RO", "RR"] as const) {
      const sampleClub = catalog.clubs.find((c) => c.countryCode === "BRA" && c.stateCode === uf);
      expect(sampleClub, `catalog club for ${uf}`).toBeDefined();
      const save = createSaveFromCatalog(catalog, {
        name: `Teste ${uf}`,
        gameMode: "classic",
        userClubId: sampleClub!.id,
        selectedCountryCodes: ["BRA"],
        baseYear: 2026,
        seed: 4242,
      });
      const braRegion = save.world.regions.find((r) => r.countryCode === "BRA")!;
      const sanity = runSeasonSanityCheck(save.world, braRegion.id);
      expect(sanity.ok, `${uf} sanity: ${sanity.errors.join("; ")}`).toBe(true);
      const stateLeague = save.world.leagues.find(
        (l) => l.competitionType === "state_cup" && l.stateCode === uf && l.tier === 1,
      )!;
      expect(stateLeague.clubCount).toBe(STATE_CHAMPIONSHIP_REGULATIONS_2026[uf].clubCount);
      const stateSeason = save.world.seasons.find((s) => s.leagueId === stateLeague.id)!;
      expect(stateSeason.stateTournament?.stateCode).toBe(uf);
    }
  });
});

