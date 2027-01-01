import { describe, expect, it } from "vitest";
import { advanceRegionSeason } from "@/application/use-cases/advance-season.use-case";
import { negotiateTransfer } from "@/application/use-cases/negotiate-transfer.use-case";
import { scheduleStadiumEvent } from "@/application/use-cases/schedule-stadium-event.use-case";
import { simulateMatchday } from "@/application/use-cases/simulate-matchday.use-case";
import type { Club } from "@/domain/entities/club";
import type { League, Region, Season } from "@/domain/entities/competition";
import type { Fixture } from "@/domain/entities/fixture";
import type { BankLoan, Sponsorship } from "@/domain/entities/economy";
import { createEmptySeasonStats, type Player } from "@/domain/entities/player";
import type { GameSave } from "@/domain/entities/save";
import {
  createInitialStandings,
  generateKnockoutOpeningFixtures,
  generateRoundRobinFixtures,
  getSeasonDateRange,
} from "@/domain/services/calendar-scheduler";
import { calculateOverall } from "@/domain/services/overall-calculator";
import { runSeasonSanityCheck } from "@/domain/services/season-transition-service";
import { createSeededRng } from "@/domain/services/seeded-rng";
import type { Position } from "@/domain/types/enums";

function createSquad(
  clubId: string,
  nat: string,
  baseOvr: number,
  rng: ReturnType<typeof createSeededRng>,
): Player[] {
  const positions: readonly Position[] = [
    "GOL", "GOL", "LD", "LE", "ZAG", "ZAG", "ZAG", "ALA",
    "VOL", "VOL", "MC", "MC", "MEI", "MD", "ME", "PD", "PE", "ATA",
  ];
  return positions.map((pos, idx) => {
    const attrs =
      pos === "GOL"
        ? ({
            kind: "goalkeeper",
            diving: baseOvr,
            handling: baseOvr - 1,
            kicking: baseOvr - 4,
            reflexes: baseOvr + 1,
            speed: 55,
            positioning: baseOvr,
          } as const)
        : ({
            kind: "outfield",
            pace: baseOvr + (idx % 5) - 2,
            shooting: baseOvr + (pos === "ATA" ? 4 : -4),
            passing: baseOvr + (pos === "MC" || pos === "MEI" ? 3 : -2),
            dribbling: baseOvr + (pos === "PD" || pos === "PE" ? 3 : -2),
            defending: pos === "ZAG" || pos === "VOL" ? baseOvr + 3 : baseOvr - 16,
            physical: baseOvr,
          } as const);
    return {
      id: rng.uuid(),
      clubId,
      name: `${nat}-${idx + 1}`,
      age: 19 + (idx % 12),
      nationalityCode: nat,
      primaryPosition: pos,
      secondaryPositions: [],
      preferredFoot: pos === "LE" || pos === "PE" ? "left" : "right",
      attributes: attrs,
      overall: calculateOverall(pos, attrs),
      potential: Math.min(95, baseOvr + 6),
      playStyles: idx === 4 ? ["leader"] : [],
      marketValue: 4_000_000,
      wage: 45_000,
      contractEndDate: "2030-12-31",
      releaseClauseDomestic: null,
      releaseClauseInternational: null,
      morale: 80,
      stamina: 100,
      injuredUntil: null,
      suspendedMatches: 0,
      isYouth: false,
      isStarter: idx < 11,
      seasonsAtClub: 2,
      seasonStats: createEmptySeasonStats(),
      loanFromClubId: null,
    };
  });
}

function buildMultiRegionWorld(): GameSave {
  const rng = createSeededRng(20261230);
  const regions: Region[] = [
    {
      id: rng.uuid(),
      countryCode: "BRA",
      name: "Brasil",
      confederation: "CONMEBOL",
      calendarType: "annual",
      climateZone: "tropical",
      hemisphere: "south",
    },
    {
      id: rng.uuid(),
      countryCode: "ING",
      name: "Inglaterra",
      confederation: "UEFA",
      calendarType: "european",
      climateZone: "temperate_atlantic",
      hemisphere: "north",
    },
  ];

  const leagues: League[] = [];
  const seasons: Season[] = [];
  const clubs: Club[] = [];
  const players: Player[] = [];
  const fixtures: Fixture[] = [];
  const loans: BankLoan[] = [];
  const sponsorships: Sponsorship[] = [];

  for (const region of regions) {
    const div1: League = {
      id: rng.uuid(),
      regionId: region.id,
      name: `${region.name} Série A`,
      competitionType: "league",
      division: 1,
      clubCount: 6,
      promotedCount: 0,
      relegatedCount: 2,
      doubleRoundRobin: true,
      stateCode: null,
      seasonStartMonth: region.calendarType === "annual" ? 1 : 8,
      seasonEndMonth: region.calendarType === "annual" ? 12 : 5,
    };
    const div2: League = {
      id: rng.uuid(),
      regionId: region.id,
      name: `${region.name} Série B`,
      competitionType: "league",
      division: 2,
      clubCount: 6,
      promotedCount: 2,
      relegatedCount: 0,
      doubleRoundRobin: true,
      stateCode: null,
      seasonStartMonth: region.calendarType === "annual" ? 1 : 8,
      seasonEndMonth: region.calendarType === "annual" ? 12 : 5,
    };
    const cup: League = {
      id: rng.uuid(),
      regionId: region.id,
      name: `Copa ${region.name}`,
      competitionType: "national_cup",
      division: 1,
      clubCount: 12,
      promotedCount: 0,
      relegatedCount: 0,
      doubleRoundRobin: false,
      stateCode: null,
      seasonStartMonth: region.calendarType === "annual" ? 2 : 9,
      seasonEndMonth: region.calendarType === "annual" ? 11 : 5,
    };
    leagues.push(div1, div2, cup);

    const regionClubIds: string[] = [];
    const range = getSeasonDateRange(region.calendarType, 2026);

    for (const div of [div1, div2]) {
      const divClubIds: string[] = [];
      for (let i = 0; i < div.clubCount; i++) {
        const clubId = rng.uuid();
        divClubIds.push(clubId);
        regionClubIds.push(clubId);
        const club: Club = {
          id: clubId,
          regionId: region.id,
          leagueId: div.id,
          stateCode: region.countryCode === "BRA" ? "SP" : null,
          slug: `${region.countryCode.toLowerCase()}-d${div.division}-${i + 1}`,
          name: `${region.name} D${div.division} #${i + 1}`,
          primaryColor: "#16a34a",
          secondaryColor: "#ffffff",
          stadiumName: `Arena ${region.countryCode} ${i + 1}`,
          stadiumCapacity: 28000 + i * 3000,
          stadiumNamingRights: i === 0 ? "Sponsor Arena" : null,
          pitchCondition: 95,
          coachName: `Técnico ${region.countryCode} ${div.division}-${i + 1}`,
          reputation: div.division === 1 ? 78 - i * 2 : 62 - i * 2,
          youthLevel: 72,
          cohesion: 65,
          finances: {
            balance: 15_000_000,
            totalDebt: i === 1 ? 2_000_000 : 0,
            monthlyWageBill: 800_000,
            missedPayments: 0,
            transferbanUntil: null,
            ffpPointsDeducted: 0,
          },
          tactics: {
            formation: i % 2 === 0 ? "4-3-3" : "3-5-2",
            mentality: "balanced",
            starterIds: [],
            captainId: null,
          },
        };
        clubs.push(club);
        players.push(...createSquad(clubId, region.countryCode, div.division === 1 ? 76 : 68, rng));

        sponsorships.push({
          id: rng.uuid(),
          clubId,
          slot: "master",
          sponsorName: "GlobalTech",
          annualValue: 4_800_000,
          performanceBonus: 500_000,
          startDate: "2026-01-01",
          endDate: "2040-12-31",
          active: true,
        });

        if (i === 1 && div.division === 1) {
          loans.push({
            id: rng.uuid(),
            clubId,
            bankName: "Banco Sul",
            principal: 2_000_000,
            remainingBalance: 2_000_000,
            monthlyInterestRate: 0.01,
            monthlyPayment: 200_000,
            remainingMonths: 12,
            startDate: "2026-01-01",
            active: true,
          });
        }
      }

      const seasonId = rng.uuid();
      seasons.push({
        id: seasonId,
        leagueId: div.id,
        seasonNumber: 1,
        label: range.label,
        startDate: range.startDate,
        endDate: range.endDate,
        status: "active",
        championClubId: null,
        standings: createInitialStandings(divClubIds),
      });
      fixtures.push(...generateRoundRobinFixtures(div, seasonId, divClubIds, range.startDate, range.endDate, rng));
    }

    const cupSeasonId = rng.uuid();
    seasons.push({
      id: cupSeasonId,
      leagueId: cup.id,
      seasonNumber: 1,
      label: range.label,
      startDate: range.startDate,
      endDate: range.endDate,
      status: "active",
      championClubId: null,
      standings: createInitialStandings(regionClubIds),
    });
    fixtures.push(...generateKnockoutOpeningFixtures(cup, cupSeasonId, regionClubIds, range.startDate, rng));
  }

  return {
    id: rng.uuid(),
    name: "Headless 10 Seasons Test",
    gameMode: "realistic",
    currentDate: "2026-01-01",
    userClubId: clubs[0]?.id ?? null,
    boardConfidence: 75,
    activeCountryCodes: ["BRA", "ING"],
    rngState: rng.state,
    snapshotVersion: 1,
    world: {
      regions,
      leagues,
      seasons,
      clubs,
      players,
      playerHistory: [],
      contracts: [],
      sponsorships,
      loans,
      stadiumEvents: [],
      fixtures,
      matchLogs: [],
      awards: [],
      news: [],
    },
  };
}

describe("10 Consecutive Seasons Headless Simulation", () => {
  it("simulates 10 full seasons across dual calendars (annual + european) with realistic economy and passing sanity checks", () => {
    let save = buildMultiRegionWorld();
    const braRegion = save.world.regions.find((r) => r.countryCode === "BRA");
    const ingRegion = save.world.regions.find((r) => r.countryCode === "ING");
    expect(braRegion).toBeDefined();
    expect(ingRegion).toBeDefined();

    // Schedule a loan with mandatory buy trigger and a stadium event in Season 1
    const samplePlayer = save.world.players.find((p) => p.nationalityCode === "BRA");
    const braDiv2 = save.world.leagues.find(
      (l) => l.regionId === braRegion?.id && l.competitionType === "league" && l.division === 2,
    );
    const targetClub = save.world.clubs.find(
      (c) => c.regionId === braRegion?.id && c.leagueId === braDiv2?.id && c.id !== samplePlayer?.clubId,
    );
    if (samplePlayer && targetClub) {
      const loanRes = negotiateTransfer(save, {
        playerId: samplePlayer.id,
        toClubId: targetClub.id,
        contractType: "loan",
        fee: 500_000,
        mandatoryBuyTrigger: { minAppearances: 6, triggerFee: 3_000_000 },
      });
      expect(loanRes.ok).toBe(true);
      save = loanRes.save;

      const evRes = scheduleStadiumEvent(save, {
        clubId: targetClub.id,
        eventName: "Festival de Verão",
        eventType: "festival",
        eventDate: "2026-03-10",
      });
      expect(evRes.ok).toBe(true);
      save = evRes.save;
    }

    for (let y = 0; y < 10; y++) {
      const year = 2026 + y;

      // Simulate month by month through December to trigger monthly economy, European end (May), and Annual end (Dec)
      for (let month = 1; month <= 12; month++) {
        const endOfMonth = `${year}-${String(month).padStart(2, "0")}-28`;
        save = simulateMatchday(save, endOfMonth).save;

        if (month === 6 && ingRegion) {
          const eurTransition = advanceRegionSeason(save, ingRegion.id, year, false);
          expect(eurTransition.sanity.ok, eurTransition.sanity.errors.join("; ")).toBe(true);
          save = eurTransition.save;
        }
      }

      if (braRegion) {
        const annTransition = advanceRegionSeason(save, braRegion.id, year + 1, true);
        expect(annTransition.sanity.ok, annTransition.sanity.errors.join("; ")).toBe(true);
        save = annTransition.save;
      }

      // Sanity check every region every season
      for (const region of save.world.regions) {
        const check = runSeasonSanityCheck(save.world, region.id);
        expect(check.ok, check.errors.join("; ")).toBe(true);
      }
    }

    // Verify rich simulation history accumulated across 10 seasons
    const triggeredContracts = save.world.contracts.filter((c) => c.status === "triggered");
    expect(triggeredContracts.length).toBeGreaterThanOrEqual(1);
    expect(save.world.awards.some((a) => a.awardType === "ballon_dor")).toBe(true);
    expect(save.world.awards.some((a) => a.awardType === "totw")).toBe(true);
    expect(save.world.matchLogs.length).toBeGreaterThan(1000);
    expect(save.world.stadiumEvents.every((e) => e.processed)).toBe(true);
    expect(save.world.playerHistory.length).toBeGreaterThan(1000);
    // Ensure Brazil (tropical) never had snow
    const braFixtures = save.world.fixtures.filter((f) => {
      const l = save.world.leagues.find((lg) => lg.id === f.leagueId);
      return l?.regionId === braRegion?.id && f.weather !== null;
    });
    expect(braFixtures.some((f) => f.weather?.type === "snow")).toBe(false);
  }, 30_000);
});
