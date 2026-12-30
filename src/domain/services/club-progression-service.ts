import type { GameSave } from "@/domain/entities/save";
import { sortStandings } from "@/domain/services/calendar-scheduler";
import { clamp } from "@/domain/services/seeded-rng";

export interface StadiumTierInfo {
  readonly level: 1 | 2 | 3 | 4 | 5;
  readonly label: string;
  readonly minCapacity: number;
  readonly nextThreshold: number | null;
  readonly expansionSeats: number;
  readonly expansionCost: number;
}

export interface SponsorTierInfo {
  readonly level: 1 | 2 | 3 | 4 | 5;
  readonly label: string;
  readonly minAppeal: number;
  readonly nextAppeal: number | null;
}

export type FormResult = "W" | "D" | "L";
export type MomentumStatus = "hot" | "rising" | "stable" | "cold";

export interface ClubMomentumProfile {
  readonly formScore: number; // 0..100
  readonly formResults: readonly FormResult[];
  readonly commercialAppeal: number; // 1..100
  readonly status: MomentumStatus;
  readonly statusLabel: string;
  readonly offerMultiplier: number; // ~0.82 .. 1.25
  readonly sponsorTier: SponsorTierInfo;
  readonly stadiumTier: StadiumTierInfo;
  readonly reasons: readonly string[];
}

export function getStadiumTier(capacity: number): StadiumTierInfo {
  if (capacity < 12_000) {
    return {
      level: 1,
      label: "Estádio Tradicional",
      minCapacity: 1_000,
      nextThreshold: 12_000,
      expansionSeats: 4_000,
      expansionCost: 2_200_000,
    };
  }
  if (capacity < 25_000) {
    return {
      level: 2,
      label: "Estádio Regional",
      minCapacity: 12_000,
      nextThreshold: 25_000,
      expansionSeats: 6_000,
      expansionCost: 6_500_000,
    };
  }
  if (capacity < 40_000) {
    return {
      level: 3,
      label: "Estádio Nacional",
      minCapacity: 25_000,
      nextThreshold: 40_000,
      expansionSeats: 7_500,
      expansionCost: 14_000_000,
    };
  }
  if (capacity < 55_000) {
    return {
      level: 4,
      label: "Arena Moderna",
      minCapacity: 40_000,
      nextThreshold: 55_000,
      expansionSeats: 10_000,
      expansionCost: 26_000_000,
    };
  }
  return {
    level: 5,
    label: "Mega Arena Global",
    minCapacity: 55_000,
    nextThreshold: null,
    expansionSeats: 10_000,
    expansionCost: 38_000_000,
  };
}

export function getSponsorTier(commercialAppeal: number): SponsorTierInfo {
  if (commercialAppeal < 30) {
    return { level: 1, label: "Comércio Local", minAppeal: 1, nextAppeal: 30 };
  }
  if (commercialAppeal < 50) {
    return { level: 2, label: "Empresas Regionais", minAppeal: 30, nextAppeal: 50 };
  }
  if (commercialAppeal < 70) {
    return { level: 3, label: "Marcas Nacionais", minAppeal: 50, nextAppeal: 70 };
  }
  if (commercialAppeal < 85) {
    return { level: 4, label: "Multinacionais", minAppeal: 70, nextAppeal: 85 };
  }
  return { level: 5, label: "Gigantes Globais", minAppeal: 85, nextAppeal: null };
}

export function evaluateClubMomentum(
  save: GameSave,
  clubId: string,
): ClubMomentumProfile {
  const club = save.world.clubs.find((c) => c.id === clubId);
  if (!club) {
    return {
      formScore: 50,
      formResults: [],
      commercialAppeal: 40,
      status: "stable",
      statusLabel: "Estável",
      offerMultiplier: 1.0,
      sponsorTier: getSponsorTier(40),
      stadiumTier: getStadiumTier(15_000),
      reasons: [],
    };
  }

  const stadiumTier = getStadiumTier(club.stadiumCapacity);
  const reasons: string[] = [];

  // 1. Recent form (last 6 official played matches)
  const recent = save.world.fixtures
    .filter(
      (f) =>
        f.status === "played" &&
        (f.homeClubId === club.id || f.awayClubId === club.id),
    )
    .sort((a, b) => b.matchDate.localeCompare(a.matchDate))
    .slice(0, 6);

  const formResults: FormResult[] = recent.map((f) => {
    const isHome = f.homeClubId === club.id;
    const gf = isHome ? (f.homeGoals ?? 0) : (f.awayGoals ?? 0);
    const ga = isHome ? (f.awayGoals ?? 0) : (f.homeGoals ?? 0);
    if (gf > ga) return "W";
    if (gf === ga) return "D";
    return "L";
  });

  const wins = formResults.filter((r) => r === "W").length;
  const draws = formResults.filter((r) => r === "D").length;
  const losses = formResults.filter((r) => r === "L").length;
  const formScore =
    formResults.length === 0
      ? 50
      : Math.round(((wins * 3 + draws) / (formResults.length * 3)) * 100);

  // 2. Division tier & competitive exposure
  const natLeague = club.leagueId
    ? save.world.leagues.find((l) => l.id === club.leagueId)
    : null;
  let divBonus = -8; // Sem Divisão Nacional
  if (natLeague) {
    divBonus =
      natLeague.division === 1
        ? 14
        : natLeague.division === 2
          ? 6
          : natLeague.division === 3
            ? 0
            : -4;
    reasons.push(`Visibilidade: ${natLeague.name}`);
  } else {
    reasons.push("Sem Divisão Nacional (alcance regional)");
  }

  // 3. League position bonus/penalty
  const mainLeagueId = club.leagueId ?? club.stateLeagueId ?? null;
  const activeSeason = mainLeagueId
    ? save.world.seasons.find((s) => s.leagueId === mainLeagueId && s.status === "active")
    : undefined;
  let positionBonus = 0;
  if (activeSeason) {
    const sorted = sortStandings(activeSeason.standings);
    const pos = sorted.findIndex((r) => r.clubId === club.id) + 1;
    const played = sorted.find((r) => r.clubId === club.id)?.played ?? 0;
    if (played > 0 && pos > 0) {
      if (pos === 1) {
        positionBonus = 8;
        reasons.push("Líder do campeonato (+apelo)");
      } else if (pos <= 4) {
        positionBonus = 4;
        reasons.push("Briga no G-4 (+apelo)");
      } else if (pos >= sorted.length - 3 && sorted.length >= 8) {
        positionBonus = -6;
        reasons.push("Zona de pressão na tabela (-apelo)");
      }
    }
  }

  // 4. Continental competition & trophy history
  const inContinental = save.world.fixtures.some(
    (f) =>
      (f.homeClubId === club.id || f.awayClubId === club.id) &&
      save.world.leagues.find((l) => l.id === f.leagueId)?.competitionType === "continental_cup",
  );
  const trophies = save.world.seasons.filter(
    (s) => s.status === "completed" && s.championClubId === club.id,
  ).length;
  const continentalBonus = inContinental ? 7 : 0;
  const trophyBonus = Math.min(8, trophies * 2);
  if (inContinental) reasons.push("Em competição continental (+alcance)");
  if (trophies > 0) reasons.push(`${trophies} título(s) na carreira`);

  // 5. Stadium size contribution
  const stadiumBonus = (stadiumTier.level - 2) * 4;

  // 6. Recent form momentum contribution
  const formBonus =
    formResults.length >= 3
      ? Math.round((formScore - 50) * 0.24)
      : 0;

  let status: MomentumStatus = "stable";
  let statusLabel = "Estável";
  let offerMultiplier = 1.0;

  if (formResults.length >= 3 && formScore >= 72) {
    status = "hot";
    statusLabel = "Em Alta";
    offerMultiplier = 1.24;
    reasons.unshift(`Boa fase (${wins}V ${draws}E ${losses}D)`);
  } else if ((formResults.length >= 2 && formScore >= 56) || positionBonus >= 4) {
    status = "rising";
    statusLabel = "Em Ascensão";
    offerMultiplier = 1.1;
  } else if (formResults.length >= 3 && formScore <= 30) {
    status = "cold";
    statusLabel = "Em Baixa";
    offerMultiplier = 0.82;
    reasons.unshift(`Má fase (${wins}V ${draws}E ${losses}D)`);
  }

  const commercialAppeal = clamp(
    Math.round(
      club.reputation * 0.72 +
        divBonus +
        positionBonus +
        continentalBonus +
        trophyBonus +
        stadiumBonus +
        formBonus,
    ),
    1,
    100,
  );

  return {
    formScore,
    formResults,
    commercialAppeal,
    status,
    statusLabel,
    offerMultiplier,
    sponsorTier: getSponsorTier(commercialAppeal),
    stadiumTier,
    reasons: reasons.slice(0, 4),
  };
}

