import { describe, expect, it } from "vitest";
import { negotiateTransfer } from "@/application/use-cases/negotiate-transfer.use-case";
import { searchTransferMarket } from "@/application/use-cases/search-transfer-market.use-case";
import type { Club } from "@/domain/entities/club";
import { createEmptySeasonStats, type Player } from "@/domain/entities/player";
import type { GameSave } from "@/domain/entities/save";
import {
  determineListingStatus,
  evaluateMarketPlayer,
} from "@/domain/services/transfer-market-service";

function makeClub(id: string, name: string, reputation: number, balance: number): Club {
  return {
    id,
    regionId: "r1",
    leagueId: "l1",
    stateCode: "SP",
    slug: name.toLowerCase(),
    name,
    primaryColor: "#16a34a",
    secondaryColor: "#ffffff",
    stadiumName: "Estádio",
    stadiumCapacity: 25_000,
    stadiumNamingRights: null,
    pitchCondition: 90,
    coachName: "Técnico",
    reputation,
    youthLevel: 70,
    cohesion: 70,
    finances: {
      balance,
      totalDebt: 0,
      monthlyWageBill: 500_000,
      missedPayments: 0,
      transferbanUntil: null,
      ffpPointsDeducted: 0,
    },
    tactics: { formation: "4-3-3", mentality: "balanced", starterIds: [], captainId: null },
  };
}

function makePlayer(
  id: string,
  clubId: string | null,
  name: string,
  overrides: Partial<Player> = {},
): Player {
  return {
    id,
    clubId,
    name,
    age: 24,
    nationalityCode: "BRA",
    primaryPosition: "ATA",
    secondaryPositions: [],
    preferredFoot: "right",
    attributes: {
      kind: "outfield",
      pace: 80,
      shooting: 80,
      passing: 74,
      dribbling: 79,
      defending: 40,
      physical: 75,
    },
    overall: 78,
    potential: 82,
    playStyles: [],
    marketValue: 10_000_000,
    wage: 100_000,
    contractEndDate: "2028-12-31",
    releaseClauseDomestic: 20_000_000,
    releaseClauseInternational: 30_000_000,
    morale: 75,
    stamina: 95,
    injuredUntil: null,
    suspendedMatches: 0,
    isYouth: false,
    isStarter: true,
    seasonsAtClub: 2,
    seasonStats: createEmptySeasonStats(),
    loanFromClubId: null,
    ...overrides,
  };
}

function makeSave(clubs: Club[], players: Player[], userClubId: string): GameSave {
  return {
    id: "save-mkt",
    name: "Mercado",
    gameMode: "realistic",
    currentDate: "2026-02-01",
    userClubId,
    boardConfidence: 75,
    activeCountryCodes: ["BRA"],
    rngState: 777,
    snapshotVersion: 1,
    world: {
      regions: [],
      leagues: [],
      seasons: [],
      clubs,
      players,
      playerHistory: [],
      contracts: [],
      sponsorships: [],
      loans: [],
      stadiumEvents: [],
      fixtures: [],
      matchLogs: [],
      awards: [],
      news: [],
    },
  };
}

describe("FIFA/PES Transfer Market & 2-Stage Negotiation", () => {
  it("classifies free_agent, loan_listed, transfer_listed, and not_listed accurately", () => {
    const seller = makeClub("seller", "Vendedor", 72, 10_000_000);
    const free = makePlayer("p1", null, "Livre");
    const loanKid = makePlayer("p2", seller.id, "Joia", {
      age: 19,
      overall: 68,
      potential: 82,
      isStarter: false,
    });
    const unhappy = makePlayer("p3", seller.id, "Insatisfeito", { morale: 45 });
    const untouchable = makePlayer("p4", seller.id, "Craque", {
      age: 25,
      morale: 88,
      isStarter: true,
      contractEndDate: "2029-12-31",
    });

    expect(determineListingStatus(free, null, "2026-02-01")).toBe("free_agent");
    expect(determineListingStatus(loanKid, seller, "2026-02-01")).toBe("loan_listed");
    expect(determineListingStatus(unhappy, seller, "2026-02-01")).toBe("transfer_listed");
    expect(determineListingStatus(untouchable, seller, "2026-02-01")).toBe("not_listed");
  });

  it("scores higher willingness when buyer is bigger or player is listed/unhappy", () => {
    const bigClub = makeClub("big", "Gigante", 90, 100_000_000);
    const smallClub = makeClub("small", "Pequeno", 55, 5_000_000);
    const midClub = makeClub("mid", "Médio", 65, 20_000_000);
    const star = makePlayer("p-star", midClub.id, "Estrela", {
      morale: 85,
      isStarter: true,
      seasonsAtClub: 4,
    });

    const toBig = evaluateMarketPlayer(star, midClub, bigClub, "2026-02-01");
    const toSmall = evaluateMarketPlayer(star, midClub, smallClub, "2026-02-01");
    expect(toBig.willingnessScore).toBeGreaterThan(toSmall.willingnessScore);
    expect(toBig.demandedWage).toBeGreaterThan(0);
    expect(toBig.demandedSigningBonus).toBeGreaterThan(0);
  });

  it("enforces club fee counter-offer, player wage/luvas counter-offer, and exact luvas accounting", () => {
    const buyer = makeClub("buyer", "Comprador", 82, 50_000_000);
    const seller = makeClub("seller", "Vendedor", 70, 5_000_000);
    const target = makePlayer("p-t", seller.id, "Craque", {
      morale: 52, // transfer_listed
      marketValue: 10_000_000,
      wage: 100_000,
    });
    const evalInfo = evaluateMarketPlayer(target, seller, buyer, "2026-02-01");
    const save = makeSave([buyer, seller], [target], buyer.id);

    // 1. Lowball club offer rejected with club counter-offer
    const lowClub = negotiateTransfer(save, {
      playerId: target.id,
      toClubId: buyer.id,
      contractType: "permanent",
      fee: 1_000_000,
      offeredWage: evalInfo.demandedWage,
      signingBonus: evalInfo.demandedSigningBonus,
      contractYears: 3,
      squadRole: "starter",
      enforceNegotiation: true,
    });
    expect(lowClub.ok).toBe(false);
    expect(lowClub.counterOffer?.stage).toBe("club");
    expect((lowClub.counterOffer?.suggestedFee ?? 0)).toBeGreaterThan(1_000_000);

    // 2. Fair club fee + low wage/luvas rejected with player counter-offer
    const lowPlayer = negotiateTransfer(save, {
      playerId: target.id,
      toClubId: buyer.id,
      contractType: "permanent",
      fee: evalInfo.askingFeeFair,
      offeredWage: 20_000,
      signingBonus: 0,
      contractYears: 3,
      squadRole: "rotation",
      enforceNegotiation: true,
    });
    expect(lowPlayer.ok).toBe(false);
    expect(lowPlayer.counterOffer?.stage).toBe("player");
    expect((lowPlayer.counterOffer?.suggestedWage ?? 0)).toBeGreaterThan(20_000);
    expect((lowPlayer.counterOffer?.suggestedSigningBonus ?? 0)).toBeGreaterThan(0);

    // 3. Fair fee + fair wage + luvas accepted and accounted properly
    const accepted = negotiateTransfer(save, {
      playerId: target.id,
      toClubId: buyer.id,
      contractType: "permanent",
      fee: evalInfo.askingFeeFair,
      offeredWage: evalInfo.demandedWage,
      signingBonus: evalInfo.demandedSigningBonus,
      contractYears: 4,
      squadRole: "key",
      enforceNegotiation: true,
    });
    expect(accepted.ok).toBe(true);
    const buyerAfter = accepted.save.world.clubs.find((c) => c.id === buyer.id)!;
    const sellerAfter = accepted.save.world.clubs.find((c) => c.id === seller.id)!;
    const playerAfter = accepted.save.world.players.find((p) => p.id === target.id)!;

    // Buyer pays fee + luvas; seller receives ONLY fee (luvas go to player/agent)
    expect(buyerAfter.finances.balance).toBe(
      50_000_000 - evalInfo.askingFeeFair - evalInfo.demandedSigningBonus,
    );
    expect(sellerAfter.finances.balance).toBe(5_000_000 + evalInfo.askingFeeFair);
    expect(playerAfter.clubId).toBe(buyer.id);
    expect(playerAfter.wage).toBe(evalInfo.demandedWage);
    expect(playerAfter.contractEndDate).toBe("2030-12-31");
  });

  it("filters searchTransferMarket by listingStatus, willingness, ageBracket, and query", () => {
    const buyer = makeClub("buyer", "Meu Clube", 85, 80_000_000);
    const seller = makeClub("seller", "Outro FC", 68, 10_000_000);
    const save = makeSave(
      [buyer, seller],
      [
        makePlayer("p-free", null, "Agente Livre", { age: 29, nationalityCode: "ARG" }),
        makePlayer("p-loan", seller.id, "Promessa Base", {
          age: 19,
          overall: 68,
          potential: 84,
          isStarter: false,
        }),
        makePlayer("p-sale", seller.id, "Veterano Venda", {
          age: 30,
          morale: 40,
          overall: 76,
        }),
      ],
      buyer.id,
    );

    expect(searchTransferMarket(save, { listingStatus: "free_agent" }).listings.map((l) => l.playerId)).toEqual(["p-free"]);
    expect(searchTransferMarket(save, { listingStatus: "loan_listed" }).listings.map((l) => l.playerId)).toEqual(["p-loan"]);
    expect(searchTransferMarket(save, { ageBracket: "u21" }).listings.map((l) => l.playerId)).toEqual(["p-loan"]);
    expect(searchTransferMarket(save, { query: "Outro FC", willingness: "interested" }).totalMatches).toBe(2);
  });
});
