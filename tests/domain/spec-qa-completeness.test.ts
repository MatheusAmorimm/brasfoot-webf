import { describe, expect, it } from "vitest";
import {
  exerciseLoanBuyOption,
  renewPlayerContractRealistic,
} from "@/application/use-cases/manage-contract.use-case";
import { negotiateTransfer } from "@/application/use-cases/negotiate-transfer.use-case";
import { simulateMatchday } from "@/application/use-cases/simulate-matchday.use-case";
import type { Club } from "@/domain/entities/club";
import type { Region } from "@/domain/entities/competition";
import type { Sponsorship, TransferContract } from "@/domain/entities/economy";
import { createEmptySeasonStats, type Player } from "@/domain/entities/player";
import type { GameSave } from "@/domain/entities/save";
import {
  evaluateTransferPerformanceBonuses,
  paySponsorshipPerformanceBonuses,
  processMatchContractClauses,
} from "@/domain/services/economy-service";
import { simulateMatch } from "@/domain/services/match-simulator";
import {
  createInitialInternationalTournaments,
  simulateDueInternationalFixtures,
} from "@/domain/services/national-team-service";
import { transitionRegionSeason } from "@/domain/services/season-transition-service";
import { createSeededRng } from "@/domain/services/seeded-rng";

const rng = createSeededRng(42);
const u = () => rng.uuid();

function makeClub(id: string, regionId: string, leagueId: string, name: string, balance = 10_000_000): Club {
  return {
    id,
    regionId,
    leagueId,
    stateLeagueId: null,
    stateCode: "SP",
    slug: name.toLowerCase(),
    assetKey: name.toLowerCase(),
    name,
    primaryColor: "#111",
    secondaryColor: "#fff",
    stadiumName: `${name} Arena`,
    stadiumCapacity: 25_000,
    stadiumNamingRights: null,
    pitchCondition: 90,
    coachName: "Coach",
    reputation: 72,
    youthLevel: 70,
    cohesion: 70,
    finances: {
      balance,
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
  };
}

function makePlayer(
  id: string,
  clubId: string,
  name: string,
  nationalityCode = "BRA",
  overrides: Partial<Player> = {},
): Player {
  return {
    id,
    clubId,
    name,
    age: 23,
    nationalityCode,
    primaryPosition: "ATA",
    secondaryPositions: [],
    preferredFoot: "right",
    attributes: {
      kind: "outfield",
      pace: 78,
      shooting: 80,
      passing: 72,
      dribbling: 76,
      defending: 40,
      physical: 74,
    },
    overall: 77,
    potential: 84,
    playStyles: [],
    marketValue: 4_000_000,
    wage: 80_000,
    contractEndDate: "2027-12-31",
    releaseClauseDomestic: 8_000_000,
    releaseClauseInternational: 12_000_000,
    morale: 70,
    stamina: 100,
    injuredUntil: null,
    suspendedMatches: 0,
    isYouth: false,
    isStarter: true,
    seasonsAtClub: 1,
    seasonStats: createEmptySeasonStats(),
    loanFromClubId: null,
    ...overrides,
  };
}

function makeBaseSave(): GameSave {
  const rId = u();
  const lId = u();
  const sId = u();
  const c1 = makeClub(u(), rId, lId, "Clube A", 15_000_000);
  const c2 = makeClub(u(), rId, lId, "Clube B", 15_000_000);
  const c3 = makeClub(u(), rId, lId, "Clube C", 15_000_000);
  const c4 = makeClub(u(), rId, lId, "Clube D", 15_000_000);
  const clubs = [c1, c2, c3, c4];
  const players: Player[] = [];
  for (const c of clubs) {
    players.push(
      makePlayer(u(), c.id, `GK ${c.name}`, "BRA", {
        primaryPosition: "GOL",
        attributes: {
          kind: "goalkeeper",
          diving: 76,
          handling: 75,
          kicking: 70,
          reflexes: 78,
          speed: 50,
          positioning: 76,
        },
      }),
    );
    for (let i = 0; i < 10; i++) {
      players.push(
        makePlayer(u(), c.id, `P${i} ${c.name}`, "BRA", {
          primaryPosition: i < 4 ? "ZAG" : i < 7 ? "MC" : "ATA",
          playStyles: i === 7 ? ["engine"] : i === 8 ? ["clinical_finisher", "finesse_shot"] : [],
        }),
      );
    }
  }
  const region: Region = {
    id: rId,
    countryCode: "BRA",
    name: "Brasil",
    confederation: "CONMEBOL",
    calendarType: "annual",
    climateZone: "tropical",
    hemisphere: "south",
  };
  return {
    id: u(),
    name: "QA Save",
    gameMode: "realistic",
    currentDate: "2026-02-01",
    userClubId: c1.id,
    boardConfidence: 70,
    activeCountryCodes: ["BRA"],
    rngState: 999,
    snapshotVersion: 1,
    world: {
      regions: [region],
      leagues: [
        {
          id: lId,
          regionId: rId,
          name: "Liga Teste",
          competitionType: "league",
          division: 1,
          clubCount: 4,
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
          homeClubId: c1.id,
          awayClubId: c2.id,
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

describe("SPEC.md QA Completeness", () => {
  it("pays goal/assist bonuses and triggers auto-renewal by appearances", () => {
    const save = makeBaseSave();
    const club = save.world.clubs[0]!;
    const p = {
      ...save.world.players[1]!,
      goalBonus: 50_000,
      assistBonus: 25_000,
      autoRenewMinAppearances: 10,
      seasonStats: { ...createEmptySeasonStats(), appearances: 10 },
    };
    const res = processMatchContractClauses(
      "2026-05-10",
      [club],
      [p],
      new Map([[p.id, 1]]),
      new Map([[p.id, 2]]),
      new Map([[p.id, 1]]),
      createSeededRng(1),
    );
    expect(res.clubs[0]!.finances.balance).toBe(club.finances.balance - 125_000);
    expect(res.players[0]!.contractEndDate).toBe("2029-12-31");
    expect(res.players[0]!.autoRenewTriggeredSeason).toBe(2026);
    expect(res.news.length).toBe(1);
  });

  it("evaluates and pays permanent transfer performanceBonus once", () => {
    const save = makeBaseSave();
    const buyer = save.world.clubs[0]!;
    const seller = save.world.clubs[1]!;
    const p = {
      ...save.world.players[1]!,
      clubId: buyer.id,
      seasonStats: { ...createEmptySeasonStats(), goals: 10 },
    };
    const contract: TransferContract = {
      id: u(),
      playerId: p.id,
      fromClubId: seller.id,
      toClubId: buyer.id,
      contractType: "permanent",
      totalFee: 3_000_000,
      remainingInstallments: 0,
      installmentAmount: 0,
      sellOnPercentage: 0,
      wageSplitPercentage: 100,
      buyOptionFee: null,
      mandatoryBuyTrigger: null,
      performanceBonus: { minGoals: 10, bonusFee: 500_000, paid: false },
      status: "completed",
      createdDate: "2026-01-15",
    };

    const first = evaluateTransferPerformanceBonuses(
      "2026-06-01",
      [contract],
      [buyer, seller],
      [p],
      createSeededRng(2),
    );
    expect(first.contracts[0]!.performanceBonus?.paid).toBe(true);
    expect(first.clubs.find((c) => c.id === buyer.id)!.finances.balance).toBe(buyer.finances.balance - 500_000);
    expect(first.clubs.find((c) => c.id === seller.id)!.finances.balance).toBe(seller.finances.balance + 500_000);

    // Calling again must not double-pay
    const second = evaluateTransferPerformanceBonuses(
      "2026-06-08",
      first.contracts,
      first.clubs,
      [p],
      createSeededRng(3),
    );
    expect(second.clubs.find((c) => c.id === buyer.id)!.finances.balance).toBe(buyer.finances.balance - 500_000);
  });

  it("distributes sell-on percentage to former club on resale", () => {
    const save = makeBaseSave();
    const clubA = save.world.clubs[0]!;
    const clubB = save.world.clubs[1]!;
    const clubC = save.world.clubs[2]!;
    const player = save.world.players.find((p) => p.clubId === clubA.id)!;

    // A sells to B with 20% sell-on
    const step1 = negotiateTransfer(save, {
      playerId: player.id,
      toClubId: clubB.id,
      contractType: "permanent",
      fee: 2_000_000,
      sellOnPercentage: 20,
    });
    expect(step1.ok).toBe(true);
    const aAfterFirst = step1.save.world.clubs.find((c) => c.id === clubA.id)!.finances.balance;

    // B resells to C for 5M -> A receives 20% (1M), B receives 80% (4M)
    const step2 = negotiateTransfer(step1.save, {
      playerId: player.id,
      toClubId: clubC.id,
      contractType: "permanent",
      fee: 5_000_000,
    });
    expect(step2.ok).toBe(true);
    const aAfterResale = step2.save.world.clubs.find((c) => c.id === clubA.id)!.finances.balance;
    expect(aAfterResale - aAfterFirst).toBe(1_000_000);
  });

  it("exercises loan buy option and handles realistic contract renewal", () => {
    const save = makeBaseSave();
    const clubA = save.world.clubs[0]!;
    const clubB = save.world.clubs[1]!;
    const player = save.world.players.find((p) => p.clubId === clubB.id)!;

    const loaned = negotiateTransfer(save, {
      playerId: player.id,
      toClubId: clubA.id,
      contractType: "loan",
      fee: 200_000,
      buyOptionFee: 2_000_000,
    });
    expect(loaned.ok).toBe(true);
    const contractId = loaned.contract!.id;

    const bought = exerciseLoanBuyOption(loaned.save, contractId);
    expect(bought.ok).toBe(true);
    const boughtPlayer = bought.save.world.players.find((p) => p.id === player.id)!;
    expect(boughtPlayer.clubId).toBe(clubA.id);
    expect(boughtPlayer.loanFromClubId).toBeNull();

    const rejected = renewPlayerContractRealistic(bought.save, {
      playerId: player.id,
      years: 3,
      wage: 10_000,
      goalBonus: 0,
      assistBonus: 0,
      autoRenewMinAppearances: null,
      releaseClauseDomestic: null,
      releaseClauseInternational: null,
    });
    expect(rejected.ok).toBe(false);

    const accepted = renewPlayerContractRealistic(bought.save, {
      playerId: player.id,
      years: 3,
      wage: 95_000,
      goalBonus: 15_000,
      assistBonus: 8_000,
      autoRenewMinAppearances: 22,
      releaseClauseDomestic: 9_000_000,
      releaseClauseInternational: 15_000_000,
    });
    expect(accepted.ok).toBe(true);
    const renewed = accepted.save.world.players.find((p) => p.id === player.id)!;
    expect(renewed.goalBonus).toBe(15_000);
    expect(renewed.autoRenewMinAppearances).toBe(22);
  });

  it("returns unbought loaned player to parent club on season transition", () => {
    const save = makeBaseSave();
    const clubA = save.world.clubs[0]!;
    const clubB = save.world.clubs[1]!;
    const targetPlayer = {
      ...save.world.players.find((p) => p.clubId === clubA.id)!,
      age: 22,
      loanFromClubId: clubB.id,
    };
    const worldWithLoan = {
      ...save.world,
      players: save.world.players.map((p) => (p.id === targetPlayer.id ? targetPlayer : p)),
      contracts: [
        {
          id: u(),
          playerId: targetPlayer.id,
          fromClubId: clubB.id,
          toClubId: clubA.id,
          contractType: "loan" as const,
          totalFee: 100_000,
          remainingInstallments: 0,
          installmentAmount: 0,
          sellOnPercentage: 0,
          wageSplitPercentage: 100,
          buyOptionFee: 3_000_000,
          mandatoryBuyTrigger: null,
          status: "active" as const,
          createdDate: "2026-01-10",
        },
      ],
    };

    const res = transitionRegionSeason(
      worldWithLoan,
      save.world.regions[0]!,
      2027,
      "2026-12-20",
      createSeededRng(77),
    );
    expect(res.sanity.ok).toBe(true);
    const returned = res.world.players.find((p) => p.id === targetPlayer.id)!;
    expect(returned.clubId).toBe(clubB.id);
    expect(returned.loanFromClubId).toBeNull();
    expect(res.world.contracts[0]!.status).toBe("completed");
  });

  it("pays sponsorship performance bonuses and boosts TOTW morale", () => {
    const save = makeBaseSave();
    const club = save.world.clubs[0]!;
    const sp: Sponsorship = {
      id: u(),
      clubId: club.id,
      slot: "master",
      sponsorName: "Banco Ouro",
      annualValue: 4_000_000,
      performanceBonus: 1_000_000,
      startDate: "2026-01-01",
      endDate: "2027-12-31",
      active: true,
    };
    const bonusRes = paySponsorshipPerformanceBonuses(
      "2026-12-01",
      [sp],
      [club],
      club.id,
      "título nacional",
      1,
      createSeededRng(9),
    );
    expect(bonusRes.clubs[0]!.finances.balance).toBe(club.finances.balance + 1_000_000);

    const sim = simulateMatchday(save, "2026-02-05");
    const totw = sim.save.world.awards.find((a) => a.awardType === "totw");
    expect(totw).toBeDefined();
    const boosted = sim.save.world.players.find((p) => p.id === totw!.lineUpPlayerIds![0])!;
    expect(boosted.morale).toBeGreaterThan(70);
  });

  it("creates and completes international national-team tournaments", () => {
    const regions: Region[] = [
      { id: u(), countryCode: "BRA", name: "Brasil", confederation: "CONMEBOL", calendarType: "annual", climateZone: "tropical", hemisphere: "south" },
      { id: u(), countryCode: "ARG", name: "Argentina", confederation: "CONMEBOL", calendarType: "annual", climateZone: "subtropical", hemisphere: "south" },
      { id: u(), countryCode: "URU", name: "Uruguai", confederation: "CONMEBOL", calendarType: "annual", climateZone: "subtropical", hemisphere: "south" },
      { id: u(), countryCode: "COL", name: "Colômbia", confederation: "CONMEBOL", calendarType: "annual", climateZone: "tropical", hemisphere: "north" },
      { id: u(), countryCode: "ING", name: "Inglaterra", confederation: "UEFA", calendarType: "european", climateZone: "temperate_atlantic", hemisphere: "north" },
      { id: u(), countryCode: "ESP", name: "Espanha", confederation: "UEFA", calendarType: "european", climateZone: "mediterranean", hemisphere: "north" },
      { id: u(), countryCode: "ITA", name: "Itália", confederation: "UEFA", calendarType: "european", climateZone: "mediterranean", hemisphere: "north" },
      { id: u(), countryCode: "ALE", name: "Alemanha", confederation: "UEFA", calendarType: "european", climateZone: "temperate_continental", hemisphere: "north" },
    ];
    const players: Player[] = [];
    for (const r of regions) {
      for (let i = 0; i < 6; i++) {
        players.push(makePlayer(u(), u(), `${r.countryCode}-${i}`, r.countryCode));
      }
    }
    const created = createInitialInternationalTournaments(regions, players, 2026, createSeededRng(10));
    expect(created.length).toBeGreaterThanOrEqual(3); // Copa América, Eurocopa, Copa do Mundo

    let current = created;
    for (let step = 0; step < 5; step++) {
      const sim = simulateDueInternationalFixtures(current, players, "2026-12-31", createSeededRng(20 + step));
      current = sim.tournaments;
    }
    for (const t of current) {
      expect(t.status).toBe("completed");
      expect(t.championCountryCode).not.toBeNull();
    }
  });

  it("applies engine stamina reduction in simulateMatch", () => {
    const save = makeBaseSave();
    const home = save.world.clubs[0]!;
    const away = save.world.clubs[1]!;
    const homeSquad = save.world.players.filter((p) => p.clubId === home.id);
    const awaySquad = save.world.players.filter((p) => p.clubId === away.id);
    const enginePlayer = homeSquad.find((p) => p.playStyles.includes("engine"))!;
    const regularPlayer = homeSquad.find((p) => p.primaryPosition !== "GOL" && p.playStyles.length === 0)!;

    let engineLoss = 0;
    let regularLoss = 0;
    for (let seed = 1; seed <= 12; seed++) {
      const out = simulateMatch({
        fixture: save.world.fixtures[0]!,
        homeClub: home,
        awayClub: away,
        homeSquad,
        awaySquad,
        climateZone: "tropical",
        hemisphere: "south",
        rng: createSeededRng(seed),
      });
      engineLoss += out.playerDeltas.find((d) => d.playerId === enginePlayer.id)?.staminaLoss ?? 0;
      regularLoss += out.playerDeltas.find((d) => d.playerId === regularPlayer.id)?.staminaLoss ?? 0;
    }
    expect(engineLoss).toBeLessThan(regularLoss);
  });
});

