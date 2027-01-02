import { describe, expect, it } from "vitest";
import type { League } from "@/domain/entities/competition";
import { resolveStandingsZones } from "@/presentation/lib/standings-zones";

function makeLeague(overrides: Partial<League>): League {
  return {
    id: "league-1",
    regionId: "region-1",
    name: "Liga Teste",
    competitionType: "league",
    division: 1,
    clubCount: 20,
    promotedCount: 0,
    relegatedCount: 4,
    doubleRoundRobin: true,
    stateCode: null,
    seasonStartMonth: 1,
    seasonEndMonth: 12,
    ...overrides,
  };
}

describe("resolveStandingsZones", () => {
  it("highlights top 8 and bottom 2 for Paulistão A1", () => {
    const league = makeLeague({
      name: "Paulistão A1",
      competitionType: "state_cup",
      division: 1,
      tier: 1,
      clubCount: 16,
      promotedCount: 0,
      relegatedCount: 2,
      qualifyCount: 8,
      stateCode: "SP",
    });

    const zones = resolveStandingsZones(league, 16);
    expect(zones.qualifyLimit).toBe(8);
    expect(zones.relegateFrom).toBe(15);

    for (let pos = 1; pos <= 8; pos++) {
      expect(zones.getRowZone(pos), `pos ${pos}`).toBe("qualify");
    }
    for (let pos = 9; pos <= 14; pos++) {
      expect(zones.getRowZone(pos), `pos ${pos}`).toBe("none");
    }
    expect(zones.getRowZone(15)).toBe("relegate");
    expect(zones.getRowZone(16)).toBe("relegate");

    expect(zones.legend.some((item) => item.kind === "qualify" && item.label.includes("G-8"))).toBe(true);
    expect(zones.legend.some((item) => item.kind === "relegate" && item.label.includes("Z-2"))).toBe(true);
  });

  it("defaults legacy Paulistão A1 save without qualifyCount to top 8", () => {
    const league = makeLeague({
      name: "Paulistão A1",
      competitionType: "state_cup",
      division: 1,
      tier: 1,
      clubCount: 16,
      promotedCount: 0,
      relegatedCount: 2,
      qualifyCount: undefined,
      stateCode: "SP",
    });

    const zones = resolveStandingsZones(league, 16);
    expect(zones.qualifyLimit).toBe(8);
    expect(zones.getRowZone(8)).toBe("qualify");
    expect(zones.getRowZone(9)).toBe("none");
  });

  it("highlights top 4 and bottom 4 for Brasileirão Série A", () => {
    const league = makeLeague({
      name: "Brasileirão Série A",
      competitionType: "league",
      division: 1,
      clubCount: 20,
      promotedCount: 0,
      relegatedCount: 4,
    });

    const zones = resolveStandingsZones(league, 20);
    expect(zones.qualifyLimit).toBe(4);
    expect(zones.relegateFrom).toBe(17);

    for (let pos = 1; pos <= 4; pos++) {
      expect(zones.getRowZone(pos)).toBe("qualify");
    }
    for (let pos = 5; pos <= 16; pos++) {
      expect(zones.getRowZone(pos)).toBe("none");
    }
    for (let pos = 17; pos <= 20; pos++) {
      expect(zones.getRowZone(pos)).toBe("relegate");
    }
  });

  it("highlights top 4 promoted and bottom 4 relegated for Brasileirão Série B", () => {
    const league = makeLeague({
      name: "Brasileirão Série B",
      competitionType: "league",
      division: 2,
      clubCount: 20,
      promotedCount: 4,
      relegatedCount: 4,
    });

    const zones = resolveStandingsZones(league, 20);
    expect(zones.qualifyLimit).toBe(4);
    expect(zones.relegateFrom).toBe(17);

    for (let pos = 1; pos <= 4; pos++) {
      expect(zones.getRowZone(pos)).toBe("qualify");
    }
    for (let pos = 17; pos <= 20; pos++) {
      expect(zones.getRowZone(pos)).toBe("relegate");
    }
    expect(zones.legend.some((item) => item.kind === "qualify" && item.label.includes("G-4"))).toBe(true);
  });
});
