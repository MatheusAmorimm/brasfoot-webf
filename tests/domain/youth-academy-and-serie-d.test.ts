import fs from "node:fs";
import path from "node:path";
import { describe, expect, it } from "vitest";
import { createSaveFromCatalog } from "@/application/use-cases/create-save.use-case";
import {
  closeYouthAcademy,
  dismissYouthPlayer,
  investInYouthPlayer,
  reopenYouthAcademy,
} from "@/application/use-cases/manage-youth-academy.use-case";
import { simulateMatch } from "@/domain/services/match-simulator";
import {
  runSeasonSanityCheck,
  transitionRegionSeason,
} from "@/domain/services/season-transition-service";
import { createSeededRng } from "@/domain/services/seeded-rng";
import {
  evolveYouthSquadMonthly,
  getYouthMonthlyUpkeepCost,
} from "@/domain/services/youth-academy-service";
import { loadImportedCatalog } from "@/infrastructure/catalog/catalog-loader";

describe("Dynamic Youth Academy, Rich Play-by-Play & State Playoffs -> Série D", () => {
  const catalogPath = path.join(process.cwd(), "data", "generated", "catalog.json");
  const hasCatalog = fs.existsSync(catalogPath);

  it.skipIf(!hasCatalog)(
    "seeds 6 initial youth players and evolves, stagnates, and adjusts potential over months",
    () => {
      const catalog = loadImportedCatalog();
      const juv = catalog.clubs.find((c) => c.assetKey === "juventussp_bra")!;
      const save = createSaveFromCatalog(catalog, {
        name: "Base Dinâmica",
        gameMode: "realistic",
        userClubId: juv.id,
        selectedCountryCodes: ["BRA"],
        baseYear: 2027,
        seed: 4242,
      });

      const userClub = save.world.clubs.find((c) => c.id === juv.id)!;
      let players = save.world.players;
      const initialYouth = players.filter((p) => p.clubId === juv.id && p.isYouth);
      expect(initialYouth.length).toBe(6);

      const initialPotById = new Map(initialYouth.map((p) => [p.id, p.potential]));
      const observedTrends = new Set<string>();
      const rng = createSeededRng(998877);

      for (let m = 1; m <= 10; m++) {
        const res = evolveYouthSquadMonthly(
          players,
          save.world.clubs,
          `2027-${String(m).padStart(2, "0")}-28`,
          rng,
        );
        players = res.players;
        for (const p of players) {
          if (p.clubId === juv.id && p.isYouth && p.youthTrend) {
            observedTrends.add(p.youthTrend);
          }
        }
      }

      const evolvedYouth = players.filter((p) => p.clubId === juv.id && p.isYouth);
      const anyPotentialChanged = evolvedYouth.some(
        (p) => p.potential !== initialPotById.get(p.id),
      );
      expect(observedTrends.size).toBeGreaterThanOrEqual(2);
      expect(anyPotentialChanged).toBe(true);

      // Investment, dismissal, close (waives upkeep), and reopen flows
      expect(getYouthMonthlyUpkeepCost(userClub)).toBeGreaterThan(0);
      const target = initialYouth[0]!;
      const invested = investInYouthPlayer(save, juv.id, target.id, "focused");
      expect(invested.ok).toBe(true);
      expect(
        invested.save.world.players.find((p) => p.id === target.id)?.youthInvestment,
      ).toBe("focused");

      const dismissed = dismissYouthPlayer(invested.save, juv.id, target.id);
      expect(dismissed.ok).toBe(true);
      expect(
        dismissed.save.world.players.filter((p) => p.clubId === juv.id && p.isYouth).length,
      ).toBe(5);

      const closed = closeYouthAcademy(dismissed.save, juv.id);
      expect(closed.ok).toBe(true);
      const closedClub = closed.save.world.clubs.find((c) => c.id === juv.id)!;
      expect(closedClub.youthAcademyClosed).toBe(true);
      expect(getYouthMonthlyUpkeepCost(closedClub)).toBe(0);
      expect(
        closed.save.world.players.filter((p) => p.clubId === juv.id && p.isYouth).length,
      ).toBe(0);

      const reopened = reopenYouthAcademy(closed.save, juv.id);
      expect(reopened.ok).toBe(true);
      expect(
        reopened.save.world.players.filter((p) => p.clubId === juv.id && p.isYouth).length,
      ).toBe(4);
    },
  );

  it.skipIf(!hasCatalog)(
    "qualifies Juventus-SP into Brasileirão Série D next season after reaching Paulistão A1 eliminatórias",
    () => {
      const catalog = loadImportedCatalog();
      const juv = catalog.clubs.find((c) => c.assetKey === "juventussp_bra")!;
      const save = createSaveFromCatalog(catalog, {
        name: "Rumo à Série D",
        gameMode: "classic",
        userClubId: juv.id,
        selectedCountryCodes: ["BRA"],
        baseYear: 2027,
        seed: 202705,
      });

      const braRegion = save.world.regions.find((r) => r.countryCode === "BRA")!;
      const spA1 = save.world.leagues.find(
        (l) => l.competitionType === "state_cup" && l.stateCode === "SP" && l.tier === 1,
      )!;
      const spA1Season = save.world.seasons.find(
        (s) => s.leagueId === spA1.id && s.status === "active",
      )!;
      const oppId = spA1Season.standings.find((r) => r.clubId !== juv.id)!.clubId;

      // Put Juventus-SP in a Paulistão A1 quarter-final fixture
      const worldWithQuarter = {
        ...save.world,
        fixtures: [
          ...save.world.fixtures,
          {
            id: "20270002-0001-4000-8000-000000000001",
            leagueId: spA1.id,
            seasonId: spA1Season.id,
            round: 1,
            stage: "quarter",
            matchDate: "2027-02-28",
            homeClubId: juv.id,
            awayClubId: oppId,
            homeGoals: 2,
            awayGoals: 1,
            weather: null,
            status: "played" as const,
          },
        ],
      };

      const res = transitionRegionSeason(
        worldWithQuarter,
        braRegion,
        2028,
        "2027-12-10",
        createSeededRng(777),
      );
      expect(res.sanity.ok, res.sanity.errors.join("; ")).toBe(true);

      const serieD = res.world.leagues.find(
        (l) => l.regionId === braRegion.id && l.competitionType === "league" && l.division === 4,
      )!;
      const juvAfter = res.world.clubs.find((c) => c.id === juv.id)!;
      expect(juvAfter.leagueId).toBe(serieD.id);
      expect(res.world.clubs.filter((c) => c.leagueId === serieD.id).length).toBe(96);

      const check = runSeasonSanityCheck(res.world, braRegion.id);
      expect(check.ok, check.errors.join("; ")).toBe(true);
    },
  );

  it.skipIf(!hasCatalog)(
    "emits rich deterministic big_chance play-by-play events in match simulation",
    () => {
      const catalog = loadImportedCatalog();
      const juv = catalog.clubs.find((c) => c.assetKey === "juventussp_bra")!;
      const save = createSaveFromCatalog(catalog, {
        name: "Lance a Lance",
        gameMode: "classic",
        userClubId: juv.id,
        selectedCountryCodes: ["BRA"],
        baseYear: 2027,
        seed: 555,
      });

      const fx = save.world.fixtures.find((f) => f.homeClubId === juv.id || f.awayClubId === juv.id)!;
      const homeClub = save.world.clubs.find((c) => c.id === fx.homeClubId)!;
      const awayClub = save.world.clubs.find((c) => c.id === fx.awayClubId)!;
      const homeSquad = save.world.players.filter((p) => p.clubId === homeClub.id && !p.isYouth);
      const awaySquad = save.world.players.filter((p) => p.clubId === awayClub.id && !p.isYouth);

      const run1 = simulateMatch({
        fixture: fx,
        homeClub,
        awayClub,
        homeSquad,
        awaySquad,
        climateZone: "tropical",
        hemisphere: "south",
        rng: createSeededRng(12345),
      });
      const run2 = simulateMatch({
        fixture: fx,
        homeClub,
        awayClub,
        homeSquad,
        awaySquad,
        climateZone: "tropical",
        hemisphere: "south",
        rng: createSeededRng(12345),
      });

      const bigChances = run1.matchLog.events.filter((e) => e.type === "big_chance");
      expect(bigChances.length).toBeGreaterThanOrEqual(13);
      expect(bigChances.length).toBeLessThanOrEqual(19);
      expect(run1.updatedFixture.homeGoals).toBe(run2.updatedFixture.homeGoals);
      expect(run1.updatedFixture.awayGoals).toBe(run2.updatedFixture.awayGoals);
      expect(run1.matchLog.events).toEqual(run2.matchLog.events);
    },
  );
});

