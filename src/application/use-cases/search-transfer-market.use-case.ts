import type {
  MarketPlayerListingDto,
  MarketSearchFiltersDto,
  MarketSearchResponseDto,
} from "@/application/dtos/game-view.dto";
import type { GameSave } from "@/domain/entities/save";
import {
  formatScoutedRange,
  getScoutedRange,
  isPlayerKnown,
} from "@/domain/services/scouting-service";
import { evaluateMarketPlayer } from "@/domain/services/transfer-market-service";

export function searchTransferMarket(
  save: GameSave,
  filters: MarketSearchFiltersDto = {},
): MarketSearchResponseDto {
  const buyerClub = save.world.clubs.find((c) => c.id === save.userClubId);
  if (!buyerClub) {
    return { totalMatches: 0, countries: [], listings: [] };
  }

  const clubById = new Map(save.world.clubs.map((c) => [c.id, c]));
  const scoutedSet = new Set(save.world.scoutedPlayerIds ?? []);
  const isRealistic = save.gameMode === "realistic";

  const query = (filters.query ?? "").trim().toLowerCase();
  const posFilter = filters.position ?? "ALL";
  const listingFilter = filters.listingStatus ?? "all";
  const willingnessFilter = filters.willingness ?? "all";
  const natFilter = (filters.nationality ?? "ALL").toUpperCase();
  const ageBracket = filters.ageBracket ?? "all";
  const minOvr = filters.minOvr ?? 40;
  const maxPrice = filters.maxPrice ?? 500_000_000;
  const sortBy = filters.sortBy ?? "ovr";
  const limit = Math.min(80, Math.max(10, filters.limit ?? 50));

  const countrySet = new Set<string>();
  const matched: MarketPlayerListingDto[] = [];

  for (const p of save.world.players) {
    if (p.clubId === save.userClubId || p.isYouth) continue;
    countrySet.add(p.nationalityCode.toUpperCase());

    if (posFilter !== "ALL" && p.primaryPosition !== posFilter) continue;
    if (natFilter !== "ALL" && p.nationalityCode.toUpperCase() !== natFilter) continue;
    if (p.overall < minOvr) continue;
    if (p.marketValue > maxPrice) continue;

    if (ageBracket === "u21" && p.age > 21) continue;
    if (ageBracket === "prime" && (p.age < 22 || p.age > 28)) continue;
    if (ageBracket === "veteran" && p.age < 29) continue;

    const sellerClub = p.clubId ? clubById.get(p.clubId) ?? null : null;
    const clubName = sellerClub?.name ?? "Agente Livre";

    if (query) {
      const hitName = p.name.toLowerCase().includes(query);
      const hitClub = clubName.toLowerCase().includes(query);
      if (!hitName && !hitClub) continue;
    }

    const evalInfo = evaluateMarketPlayer(p, sellerClub, buyerClub, save.currentDate);

    if (listingFilter === "expiring") {
      if (evalInfo.listingStatus === "free_agent" || evalInfo.contractMonthsRemaining > 12) continue;
    } else if (listingFilter !== "all" && evalInfo.listingStatus !== listingFilter) {
      continue;
    }

    if (willingnessFilter === "interested" && evalInfo.willingnessScore < 55) {
      continue;
    }

    const known = !isRealistic || isPlayerKnown(p, buyerClub.id, scoutedSet);
    const ovrLabel = known
      ? String(p.overall)
      : formatScoutedRange(getScoutedRange(p.overall, p.id, false));
    const potLabel = known
      ? String(p.potential)
      : formatScoutedRange(getScoutedRange(p.potential, `${p.id}:pot`, false));

    matched.push({
      playerId: p.id,
      clubId: p.clubId,
      clubName,
      clubAssetKey: sellerClub?.assetKey,
      clubPrimaryColor: sellerClub?.primaryColor ?? "#475569",
      clubSecondaryColor: sellerClub?.secondaryColor ?? "#e2e8f0",
      name: p.name,
      age: p.age,
      nationalityCode: p.nationalityCode,
      primaryPosition: p.primaryPosition,
      overall: p.overall,
      potential: p.potential,
      known,
      ovrLabel,
      potLabel,
      marketValue: p.marketValue,
      wage: p.wage,
      morale: p.morale,
      contractEndDate: p.contractEndDate,
      contractMonthsRemaining: evalInfo.contractMonthsRemaining,
      listingStatus: evalInfo.listingStatus,
      willingnessScore: evalInfo.willingnessScore,
      willingnessLevel: evalInfo.willingnessLevel,
      willingnessReasons: evalInfo.willingnessReasons,
      askingFeeMin: evalInfo.askingFeeMin,
      askingFeeFair: evalInfo.askingFeeFair,
      loanFeeFair: evalInfo.loanFeeFair,
      demandedWage: evalInfo.demandedWage,
      demandedSigningBonus: evalInfo.demandedSigningBonus,
    });
  }

  matched.sort((a, b) => {
    switch (sortBy) {
      case "potential":
        return b.potential - a.potential || b.overall - a.overall;
      case "price_asc":
        return a.askingFeeFair - b.askingFeeFair || b.overall - a.overall;
      case "age_asc":
        return a.age - b.age || b.overall - a.overall;
      case "willingness":
        return b.willingnessScore - a.willingnessScore || b.overall - a.overall;
      case "ovr":
      default:
        return b.overall - a.overall || b.potential - a.potential;
    }
  });

  return {
    totalMatches: matched.length,
    countries: [...countrySet].sort(),
    listings: matched.slice(0, limit),
  };
}
