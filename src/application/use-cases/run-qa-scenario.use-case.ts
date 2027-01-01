import { z } from "zod";
import type { QaScenarioRequest, QaScenarioResponse } from "@/application/dtos/qa-lab.dto";
import {
  runAwardsBoardScenario,
  runCalendarSeasonScenario,
  runEconomyAdversityScenario,
  runSecurityChecksScenario,
  runTacticsAuditScenario,
  runTransferSuiteScenario,
} from "@/application/use-cases/qa-business-scenarios";
import { createQaClub, createQaPlayer, createQaSquad } from "@/application/use-cases/qa-fixtures";
import { generateMatchWeather } from "@/domain/services/climate-engine";
import { resolvePenaltyShootout } from "@/domain/services/knockout-engine";
import { simulateMatch } from "@/domain/services/match-simulator";
import { resolvePenaltyKick } from "@/domain/services/penalty-service";
import { createSeededRng } from "@/domain/services/seeded-rng";

const zoneSchema = z.enum(["top_left", "bottom_left", "center", "top_right", "bottom_right"]);
const formationSchema = z.enum(["5-4-1", "5-3-2", "4-5-1", "4-4-2", "4-3-3", "3-5-2", "3-4-3", "4-2-3-1", "4-1-4-1"]);
const climateSchema = z.enum(["tropical", "subtropical", "temperate_atlantic", "temperate_continental", "mediterranean", "nordic", "arid", "southern_temperate"]);
const positionSchema = z.enum(["GOL", "ZAG", "LD", "LE", "ALA", "VOL", "MC", "MEI", "MD", "ME", "PD", "PE", "SA", "ATA"]);

export const qaScenarioSchema = z.discriminatedUnion("scenario", [
  z.object({
    scenario: z.literal("penalty_shootout"),
    homeKeeperSaver: z.boolean(),
    awayKeeperSaver: z.boolean(),
    seed: z.number().int().optional(),
  }),
  z.object({
    scenario: z.literal("penalty_forced"),
    side: z.enum(["for", "against"]),
    kickerZone: zoneSchema,
    keeperZone: zoneSchema,
    shooterOvr: z.number().min(40).max(99),
    keeperOvr: z.number().min(40).max(99),
    keeperSaver: z.boolean(),
    seed: z.number().int().optional(),
  }),
  z.object({
    scenario: z.literal("match_simulation"),
    homeOvr: z.number().min(45).max(95),
    awayOvr: z.number().min(45).max(95),
    formation: formationSchema,
    mentality: z.enum(["defensive", "balanced", "attacking"]),
    markingStyle: z.enum(["light", "heavy", "very_heavy"]),
    attackFocus: z.enum(["center", "wings"]),
    pitchCondition: z.number().min(20).max(100),
    ticketPriceTier: z.enum(["low", "normal", "high", "final"]),
    climateZone: climateSchema,
    month: z.number().int().min(1).max(12),
    seed: z.number().int().optional(),
  }),
  z.object({
    scenario: z.literal("climate_audit"),
    climateZone: climateSchema,
    hemisphere: z.enum(["north", "south"]),
    month: z.number().int().min(1).max(12),
    sampleSize: z.number().int().min(1).max(500),
    seed: z.number().int().optional(),
  }),
  z.object({
    scenario: z.literal("tactics_audit"),
    position: positionSchema,
    slotPosition: positionSchema,
    formation: formationSchema,
    pace: z.number().min(30).max(99),
    shooting: z.number().min(30).max(99),
    passing: z.number().min(30).max(99),
    dribbling: z.number().min(30).max(99),
    defending: z.number().min(30).max(99),
    physical: z.number().min(30).max(99),
    trainingFocus: z.enum(["primary", "secondary", "assistant"]),
    simulateRetirement: z.boolean(),
  }),
  z.object({
    scenario: z.literal("economy_adversity"),
    missedMonths: z.number().int().min(1).max(4),
    clubTier: z.enum(["small", "medium", "giant"]),
    stadiumCapacity: z.number().int().min(1_000).max(120_000),
    reputation: z.number().int().min(10).max(99),
    initialBalance: z.number().min(-10_000_000).max(500_000_000),
    ticketPriceTier: z.enum(["low", "normal", "high", "final"]),
  }),
  z.object({
    scenario: z.literal("transfer_suite"),
    contractType: z.enum(["permanent", "loan"]),
    offeredFee: z.number().min(0).max(500_000_000),
    installments: z.number().int().min(1).max(24),
    signingBonus: z.number().min(0).max(100_000_000),
    offeredWage: z.number().min(1_000).max(20_000_000),
    squadRole: z.enum(["key", "starter", "rotation", "prospect"]),
    transferListing: z.enum(["none", "sale", "loan"]),
    simulateTransferban: z.boolean(),
    triggerAppearances: z.number().int().min(1).max(40),
  }),
  z.object({
    scenario: z.literal("calendar_season"),
    baseYear: z.number().int().min(2026).max(2035),
    seasonsToSimulate: z.number().int().min(1).max(3),
    testFriendlyConflict: z.boolean(),
  }),
  z.object({
    scenario: z.literal("awards_board"),
    leaguePosition: z.number().int().min(1).max(20),
    clubReputation: z.number().int().min(10).max(99),
    balance: z.number().min(-50_000_000).max(500_000_000),
    missedPayments: z.number().int().min(0).max(10),
    titles: z.object({
      world: z.number().int().min(0).max(20),
      continental: z.number().int().min(0).max(20),
      national: z.number().int().min(0).max(30),
      cup: z.number().int().min(0).max(30),
      state: z.number().int().min(0).max(50),
    }),
  }),
  z.object({
    scenario: z.literal("security_checks"),
    password: z.string().max(128),
    textInput: z.string().max(300),
    honeypotTrap: z.string().max(200),
    elapsedMs: z.number().min(0).max(600_000),
  }),
]);

export function runQaScenario(req: QaScenarioRequest): QaScenarioResponse {
  switch (req.scenario) {
    case "penalty_shootout": {
      const rng = createSeededRng(req.seed ?? 202711);
      const rId = rng.uuid();
      const home = createQaClub({ regionId: rId, leagueId: null, name: "Juventus-SP", slug: "juventus-sp", rng });
      const away = createQaClub({ regionId: rId, leagueId: null, name: "Rival FC", slug: "rival-fc", primaryColor: "#1d4ed8", rng });
      const hSquad = createQaSquad(home.id, 78, "JUV", req.homeKeeperSaver, rng);
      const aSquad = createQaSquad(away.id, 78, "RIV", req.awayKeeperSaver, rng);
      const shootout = resolvePenaltyShootout(home, away, hSquad, aSquad, rng);
      return {
        ok: true,
        scenario: req.scenario,
        summary: `Pênaltis: ${home.name} ${shootout.homePenalties} x ${shootout.awayPenalties} ${away.name}`,
        data: {
          homePenalties: shootout.homePenalties,
          awayPenalties: shootout.awayPenalties,
          event: shootout.event,
        },
      };
    }

    case "penalty_forced": {
      const rng = createSeededRng(req.seed ?? 202712);
      const kicker = createQaPlayer({
        clubId: rng.uuid(),
        name: req.side === "for" ? "Batedor QA" : "Atacante Rival",
        position: "ATA",
        baseOvr: req.shooterOvr,
        playStyles: req.shooterOvr >= 82 ? ["clinical_finisher", "dead_ball"] : [],
        rng,
      });
      const goalkeeper = createQaPlayer({
        clubId: rng.uuid(),
        name: req.side === "for" ? "Goleiro Rival" : "Nosso Goleiro",
        position: "GOL",
        baseOvr: req.keeperOvr,
        playStyles: req.keeperSaver ? ["penalty_saver"] : [],
        rng,
      });
      const res = resolvePenaltyKick({
        kicker,
        goalkeeper,
        clubName: req.side === "for" ? "Juventus-SP" : "Rival FC",
        opponentName: req.side === "for" ? "Rival FC" : "Juventus-SP",
        minute: 78,
        seed: req.seed ?? 202712,
        side: req.side,
        explicitKickerZone: req.kickerZone,
        explicitKeeperZone: req.keeperZone,
      });
      return {
        ok: true,
        scenario: req.scenario,
        summary: res.description,
        data: { ...res },
      };
    }

    case "match_simulation": {
      const rng = createSeededRng(req.seed ?? 202713);
      const rId = rng.uuid();
      const lId = rng.uuid();
      const sId = rng.uuid();
      const homeBase = createQaClub({
        regionId: rId,
        leagueId: lId,
        name: "Juventus-SP",
        slug: "juventus-sp",
        pitchCondition: req.pitchCondition,
        ticketPriceTier: req.ticketPriceTier,
        rng,
      });
      const home = {
        ...homeBase,
        tactics: {
          ...homeBase.tactics,
          formation: req.formation,
          mentality: req.mentality,
          markingStyle: req.markingStyle,
          attackFocus: req.attackFocus,
        },
      };
      const away = createQaClub({
        regionId: rId,
        leagueId: lId,
        name: "Rival FC",
        slug: "rival-fc",
        primaryColor: "#1d4ed8",
        rng,
      });
      const hSquad = createQaSquad(home.id, req.homeOvr, "JUV", false, rng);
      const aSquad = createQaSquad(away.id, req.awayOvr, "RIV", false, rng);
      const matchDate = `2027-${String(req.month).padStart(2, "0")}-15`;
      const out = simulateMatch({
        fixture: {
          id: rng.uuid(),
          leagueId: lId,
          seasonId: sId,
          round: 1,
          stage: "regular",
          matchDate,
          homeClubId: home.id,
          awayClubId: away.id,
          homeGoals: null,
          awayGoals: null,
          weather: null,
          status: "scheduled",
        },
        homeClub: home,
        awayClub: away,
        homeSquad: hSquad,
        awaySquad: aSquad,
        climateZone: req.climateZone,
        hemisphere: "south",
        rng,
      });
      return {
        ok: true,
        scenario: req.scenario,
        summary: `Placar final: ${home.name} ${out.updatedFixture.homeGoals} x ${out.updatedFixture.awayGoals} ${away.name} (${out.weather.type})`,
        data: {
          homeGoals: out.updatedFixture.homeGoals,
          awayGoals: out.updatedFixture.awayGoals,
          weather: out.weather,
          homeXg: out.matchLog.homeXg,
          awayXg: out.matchLog.awayXg,
          homePossession: out.matchLog.homePossession,
          homeShots: out.matchLog.homeShots,
          awayShots: out.matchLog.awayShots,
          attendance: out.matchLog.attendance,
          gateRevenue: out.matchLog.gateRevenue,
          events: out.matchLog.events,
        },
      };
    }

    case "climate_audit": {
      const rng = createSeededRng(req.seed ?? 202714);
      const counts: Record<string, number> = {};
      let tempSum = 0;
      let sampleModifiers: Record<string, number> | null = null;
      for (let i = 0; i < req.sampleSize; i++) {
        const w = generateMatchWeather(req.climateZone, req.hemisphere, req.month, rng);
        counts[w.type] = (counts[w.type] ?? 0) + 1;
        tempSum += w.temperatureC;
        if (i === 0) {
          sampleModifiers = { ...w.modifiers };
        }
      }
      const snowCount = counts["snow"] ?? 0;
      return {
        ok: true,
        scenario: req.scenario,
        summary: `${req.sampleSize} amostras em ${req.climateZone} (mês ${req.month}): Neve=${snowCount}, Temp média=${(tempSum / req.sampleSize).toFixed(1)}°C.`,
        data: {
          counts,
          snowCount,
          avgTemperatureC: Number((tempSum / req.sampleSize).toFixed(1)),
          sampleModifiers,
        },
      };
    }

    case "tactics_audit":
      return runTacticsAuditScenario(req);
    case "economy_adversity":
      return runEconomyAdversityScenario(req);
    case "transfer_suite":
      return runTransferSuiteScenario(req);
    case "calendar_season":
      return runCalendarSeasonScenario(req);
    case "awards_board":
      return runAwardsBoardScenario(req);
    case "security_checks":
      return runSecurityChecksScenario(req);
  }
}

