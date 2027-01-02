import type { League } from "@/domain/entities/competition";

export type StandingsZoneKind = "qualify" | "relegate" | "none";

export interface StandingsZoneLegendItem {
  readonly kind: "qualify" | "relegate";
  readonly label: string;
}

export interface StandingsZonesResult {
  readonly qualifyLimit: number;
  readonly relegateFrom: number;
  readonly legend: readonly StandingsZoneLegendItem[];
  readonly getRowZone: (position: number) => StandingsZoneKind;
}

export function resolveStandingsZones(
  league: League | undefined,
  totalRows: number,
): StandingsZonesResult {
  if (!league || totalRows <= 0) {
    return {
      qualifyLimit: 0,
      relegateFrom: totalRows + 1,
      legend: [],
      getRowZone: () => "none",
    };
  }

  let qualifyLimit = 0;
  let qualifyLabel: string | null = null;

  if (league.competitionType === "state_cup") {
    const effectiveQualify =
      league.qualifyCount && league.qualifyCount > 0
        ? league.qualifyCount
        : league.stateCode === "SP"
          ? 8
          : 4;
    qualifyLimit = Math.min(effectiveQualify, totalRows);
    const tier = league.tier ?? league.division;
    qualifyLabel =
      tier > 1 && league.promotedCount > 0
        ? `G-${qualifyLimit}: Fase Eliminatória (${league.promotedCount} acessos)`
        : `G-${qualifyLimit}: Classificados às Eliminatórias`;
  } else if (league.competitionType === "league") {
    if (league.division === 1) {
      qualifyLimit = Math.min(4, totalRows);
      qualifyLabel = "G-4: Zona Continental";
    } else if (league.promotedCount > 0) {
      qualifyLimit = Math.min(league.promotedCount, totalRows);
      qualifyLabel = `G-${qualifyLimit}: Zona de Acesso`;
    }
  }

  const hasRelegation = league.relegatedCount > 0;
  const relegateFrom = hasRelegation
    ? Math.max(1, totalRows - league.relegatedCount + 1)
    : totalRows + 1;

  const legend: StandingsZoneLegendItem[] = [];
  if (qualifyLimit > 0 && qualifyLabel) {
    legend.push({ kind: "qualify", label: qualifyLabel });
  }
  if (hasRelegation) {
    legend.push({
      kind: "relegate",
      label: `Z-${league.relegatedCount}: Rebaixamento`,
    });
  }

  return {
    qualifyLimit,
    relegateFrom,
    legend,
    getRowZone: (position: number): StandingsZoneKind => {
      if (position >= relegateFrom) return "relegate";
      if (qualifyLimit > 0 && position <= qualifyLimit) return "qualify";
      return "none";
    },
  };
}

