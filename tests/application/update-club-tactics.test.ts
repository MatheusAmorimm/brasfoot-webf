import { describe, expect, it } from "vitest";
import { updateClubTactics } from "@/application/use-cases/update-club-tactics.use-case";
import type { Club } from "@/domain/entities/club";
import { createEmptySeasonStats, type Player } from "@/domain/entities/player";

function makeSquad(clubId: string): Player[] {
  const positions: Player["primaryPosition"][] = [
    "GOL",
    "LD",
    "ZAG",
    "ZAG",
    "LE",
    "VOL",
    "MC",
    "MEI",
    "PD",
    "PE",
    "ATA",
    "ATA",
    "ZAG",
    "GOL",
  ];
  return positions.map((pos, idx) => ({
    id: `${clubId}-p-${idx + 1}`,
    clubId,
    name: `Jogador ${idx + 1}`,
    age: 24,
    nationalityCode: "BRA",
    primaryPosition: pos,
    secondaryPositions: [],
    preferredFoot: "right",
    attributes:
      pos === "GOL"
        ? {
            kind: "goalkeeper",
            diving: 74,
            handling: 74,
            kicking: 70,
            reflexes: 75,
            speed: 50,
            positioning: 73,
          }
        : {
            kind: "outfield",
            pace: 76,
            shooting: idx === 10 ? 85 : 70,
            passing: idx === 7 ? 84 : 72,
            dribbling: 74,
            defending: 66,
            physical: 72,
          },
    overall: idx >= 11 ? 65 : 75,
    potential: 80,
    playStyles: idx === 7 ? ["dead_ball"] : idx === 2 ? ["leader"] : [],
    marketValue: 1_000_000,
    wage: 25_000,
    contractEndDate: "2028-12-31",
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
  }));
}

function makeClub(starterIds: readonly string[]): Club {
  return {
    id: "club-1",
    regionId: "r-1",
    leagueId: null,
    stateLeagueId: "s-1",
    stateCode: "SP",
    slug: "juventus-sp",
    name: "Juventus-SP",
    primaryColor: "#7b1e3a",
    secondaryColor: "#ffffff",
    stadiumName: "Rua Javari",
    stadiumCapacity: 5000,
    stadiumNamingRights: null,
    pitchCondition: 90,
    coachName: "Professor",
    reputation: 55,
    youthLevel: 50,
    cohesion: 70,
    finances: {
      balance: 2_000_000,
      totalDebt: 0,
      monthlyWageBill: 300_000,
      missedPayments: 0,
      transferbanUntil: null,
      ffpPointsDeducted: 0,
    },
    tactics: {
      formation: "4-3-3",
      mentality: "balanced",
      starterIds,
      captainId: starterIds[0] ?? null,
    },
  };
}

describe("updateClubTactics lightweight use case", () => {
  it("handles update_tactics, update_roles, and auto_pick_lineup cleanly", () => {
    const squad = makeSquad("club-1");
    const initialStarters = squad.slice(0, 11).map((p) => p.id);
    const club = makeClub(initialStarters);

    const tacticsRes = updateClubTactics({
      club,
      squad,
      currentDate: "2026-02-01",
      command: {
        type: "update_tactics",
        formation: "4-4-2",
        mentality: "attacking",
        markingStyle: "very_heavy",
        attackFocus: "wings",
        starterIds: initialStarters,
      },
    });

    expect(tacticsRes.ok).toBe(true);
    expect(tacticsRes.tactics.formation).toBe("4-4-2");
    expect(tacticsRes.tactics.mentality).toBe("attacking");
    expect(tacticsRes.tactics.markingStyle).toBe("very_heavy");
    expect(tacticsRes.tactics.attackFocus).toBe("wings");
    expect(tacticsRes.tactics.starterIds).toHaveLength(11);
    expect(tacticsRes.squadLineup.formation).toBe("4-4-2");
    expect(tacticsRes.chemistry).toBeGreaterThan(0);

    const rolesRes = updateClubTactics({
      club: { ...club, tactics: tacticsRes.tactics },
      squad,
      currentDate: "2026-02-01",
      command: {
        type: "update_roles",
        captainId: squad[2]!.id,
        freeKickTakerId: squad[7]!.id,
        cornerTakerId: squad[7]!.id,
      },
    });

    expect(rolesRes.tactics.captainId).toBe(squad[2]!.id);
    expect(rolesRes.tactics.freeKickTakerId).toBe(squad[7]!.id);
    expect(rolesRes.tactics.cornerTakerId).toBe(squad[7]!.id);
    expect(rolesRes.squadLineup.roles.captainId).toBe(squad[2]!.id);

    const autoRes = updateClubTactics({
      club: { ...club, tactics: rolesRes.tactics },
      squad,
      currentDate: "2026-02-01",
      command: {
        type: "auto_pick_lineup",
        formation: "3-5-2",
      },
    });

    expect(autoRes.tactics.formation).toBe("3-5-2");
    expect(autoRes.tactics.starterIds).toHaveLength(11);
    expect(autoRes.squadLineup.formation).toBe("3-5-2");
    expect(autoRes.squadLineup.slots).toHaveLength(11);
  });

  it("manages 3 squad layers: Titulares, Banco de reservas (max 12), and Não relacionados", () => {
    const positions: Player["primaryPosition"][] = [
      "GOL", "LD", "ZAG", "ZAG", "LE", "VOL", "MC", "MEI", "PD", "PE", "ATA",
      "GOL", "ZAG", "LD", "LE", "VOL", "MC", "MEI", "PD", "PE", "ATA", "SA", "ATA",
      "ZAG", "MC",
    ];
    const squad: Player[] = positions.map((pos, idx) => ({
      id: `club-3l-p-${idx + 1}`,
      clubId: "club-1",
      name: `Atleta ${idx + 1}`,
      age: 23,
      nationalityCode: "BRA",
      primaryPosition: pos,
      secondaryPositions: [],
      preferredFoot: "right",
      attributes:
        pos === "GOL"
          ? { kind: "goalkeeper", diving: 70, handling: 70, kicking: 68, reflexes: 72, speed: 50, positioning: 70 }
          : { kind: "outfield", pace: 72, shooting: 70, passing: 70, dribbling: 70, defending: 65, physical: 70 },
      overall: 80 - idx,
      potential: 84,
      playStyles: [],
      marketValue: 900_000,
      wage: 20_000,
      contractEndDate: "2028-12-31",
      releaseClauseDomestic: null,
      releaseClauseInternational: null,
      morale: 80,
      stamina: 100,
      injuredUntil: null,
      suspendedMatches: 0,
      isYouth: false,
      isStarter: idx < 11,
      seasonsAtClub: 1,
      seasonStats: createEmptySeasonStats(),
      loanFromClubId: null,
    }));

    const starters = squad.slice(0, 11).map((p) => p.id);
    const club = makeClub(starters);

    // 1. auto_pick_lineup fills 11 starters and 12 bench players with zero overlap
    const autoRes = updateClubTactics({
      club,
      squad,
      currentDate: "2027-01-01",
      command: { type: "auto_pick_lineup", formation: "4-3-3" },
    });
    expect(autoRes.squadLineup.orderedStarterIds).toHaveLength(11);
    expect(autoRes.squadLineup.orderedBenchIds).toHaveLength(12);
    const autoStarterSet = new Set(autoRes.squadLineup.orderedStarterIds);
    expect(autoRes.squadLineup.orderedBenchIds!.every((id) => !autoStarterSet.has(id))).toBe(true);

    const benchIds = [...autoRes.squadLineup.orderedBenchIds!];
    const unlistedIds = squad
      .filter((p) => !autoStarterSet.has(p.id) && !benchIds.includes(p.id))
      .map((p) => p.id);
    expect(unlistedIds).toHaveLength(2);

    // 2. Move one player from Banco → Não relacionados (drops to 11)
    const droppedId = benchIds[0]!;
    const dropRes = updateClubTactics({
      club: { ...club, tactics: autoRes.tactics },
      squad,
      currentDate: "2027-01-01",
      command: { type: "update_bench", benchIds: benchIds.filter((id) => id !== droppedId) },
    });
    expect(dropRes.squadLineup.orderedBenchIds).toHaveLength(11);
    expect(dropRes.squadLineup.orderedBenchIds).not.toContain(droppedId);

    // 3. Enforce max-12 cap even if extra unlisted IDs are submitted
    const capRes = updateClubTactics({
      club: { ...club, tactics: dropRes.tactics },
      squad,
      currentDate: "2027-01-01",
      command: { type: "update_bench", benchIds: [...benchIds, ...unlistedIds] },
    });
    expect(capRes.squadLineup.orderedBenchIds).toHaveLength(12);

    // 4. Swap Titular ↔ Banco keeps displaced starter in the bench
    const starterToSwapOut = capRes.squadLineup.orderedStarterIds[10]!;
    const benchToSwapIn = capRes.squadLineup.orderedBenchIds![1]!;
    const nextStartersFromBench = capRes.squadLineup.orderedStarterIds.map((id) =>
      id === starterToSwapOut ? benchToSwapIn : id,
    );
    const swapBenchRes = updateClubTactics({
      club: { ...club, tactics: capRes.tactics },
      squad,
      currentDate: "2027-01-01",
      command: {
        type: "update_tactics",
        formation: "4-3-3",
        mentality: "balanced",
        starterIds: nextStartersFromBench,
      },
    });
    expect(swapBenchRes.squadLineup.orderedStarterIds).toContain(benchToSwapIn);
    expect(swapBenchRes.squadLineup.orderedBenchIds).toContain(starterToSwapOut);
    expect(swapBenchRes.squadLineup.orderedBenchIds).not.toContain(benchToSwapIn);

    // 5. Swap Titular ↔ Não relacionado leaves the 12 bench players untouched
    const benchBeforeUnlisted = [...swapBenchRes.squadLineup.orderedBenchIds!];
    const starterToUnlist = swapBenchRes.squadLineup.orderedStarterIds[9]!;
    const unlistedToStart = unlistedIds[0]!;
    const nextStartersFromUnlisted = swapBenchRes.squadLineup.orderedStarterIds.map((id) =>
      id === starterToUnlist ? unlistedToStart : id,
    );
    const swapUnlistedRes = updateClubTactics({
      club: { ...club, tactics: swapBenchRes.tactics },
      squad,
      currentDate: "2027-01-01",
      command: {
        type: "update_tactics",
        formation: "4-3-3",
        mentality: "balanced",
        starterIds: nextStartersFromUnlisted,
        benchIds: benchBeforeUnlisted,
      },
    });
    expect(swapUnlistedRes.squadLineup.orderedStarterIds).toContain(unlistedToStart);
    expect(swapUnlistedRes.squadLineup.orderedBenchIds).toEqual(benchBeforeUnlisted);
    expect(swapUnlistedRes.squadLineup.orderedBenchIds).not.toContain(starterToUnlist);
  });

  it("allows moving starters to every unoccupied ghost zone of 4-3-3 and preserves customSlots + benchIds across chained edits", () => {
    const positions: Player["primaryPosition"][] = [
      "GOL", "LD", "ZAG", "ZAG", "LE", "VOL", "MC", "MEI", "PD", "PE", "ATA",
      "GOL", "ZAG", "LD", "LE", "VOL", "MC", "MEI", "PD", "PE", "ATA", "SA", "ATA",
      "ZAG", "MC",
    ];
    const squad: Player[] = positions.map((pos, idx) => ({
      id: `club-gz-p-${idx + 1}`,
      clubId: "club-1",
      name: `Atleta ${idx + 1}`,
      age: 24,
      nationalityCode: "BRA",
      primaryPosition: pos,
      secondaryPositions: [],
      preferredFoot: "right",
      attributes:
        pos === "GOL"
          ? { kind: "goalkeeper", diving: 72, handling: 72, kicking: 70, reflexes: 74, speed: 50, positioning: 72 }
          : { kind: "outfield", pace: 74, shooting: 72, passing: 72, dribbling: 72, defending: 66, physical: 72 },
      overall: 80 - idx,
      potential: 84,
      playStyles: [],
      marketValue: 900_000,
      wage: 20_000,
      contractEndDate: "2028-12-31",
      releaseClauseDomestic: null,
      releaseClauseInternational: null,
      morale: 80,
      stamina: 100,
      injuredUntil: null,
      suspendedMatches: 0,
      isYouth: false,
      isStarter: idx < 11,
      seasonsAtClub: 1,
      seasonStats: createEmptySeasonStats(),
      loanFromClubId: null,
    }));

    const club = makeClub(squad.slice(0, 11).map((p) => p.id));
    const autoRes = updateClubTactics({
      club,
      squad,
      currentDate: "2027-01-01",
      command: { type: "auto_pick_lineup", formation: "4-3-3" },
    });

    // Previously rejected visually unoccupied ghost zones on 4-3-3 must now succeed cleanly
    for (const [slotIndex, zoneId] of [
      [10, "pd"],
      [9, "pe"],
      [8, "ata_l"],
      [7, "mei_c"],
      [5, "sa_c"],
    ] as const) {
      const moved = updateClubTactics({
        club: { ...club, tactics: autoRes.tactics },
        squad,
        currentDate: "2027-01-01",
        command: { type: "move_slot_zone", slotIndex, zoneId },
      });
      expect(moved.tactics.customSlots, `slot ${slotIndex} -> ${zoneId}`).toBeDefined();
      expect(moved.tactics.customSlots?.find((s) => s.index === slotIndex)?.zoneId).toBe(zoneId);
    }

    // Occupied zone (slot 9 ATA already sits at (50,17), distance 4 from ca (50,13)) stays blocked for slot 8
    const blocked = updateClubTactics({
      club: { ...club, tactics: autoRes.tactics },
      squad,
      currentDate: "2027-01-01",
      command: { type: "move_slot_zone", slotIndex: 8, zoneId: "ca" },
    });
    expect(blocked.tactics.customSlots).toBeUndefined();

    // Chained edit: move_slot_zone -> update_tactics (starter swap) -> update_bench
    const step1 = updateClubTactics({
      club: { ...club, tactics: autoRes.tactics },
      squad,
      currentDate: "2027-01-01",
      command: { type: "move_slot_zone", slotIndex: 9, zoneId: "pe" },
    });
    expect(step1.tactics.customSlots?.find((s) => s.index === 9)?.zoneId).toBe("pe");

    const starterOut = step1.squadLineup.orderedStarterIds[9]!;
    const benchIn = step1.squadLineup.orderedBenchIds![0]!;
    const swappedStarters = step1.squadLineup.orderedStarterIds.map((id) =>
      id === starterOut ? benchIn : id,
    );
    const step2 = updateClubTactics({
      club: { ...club, tactics: step1.tactics },
      squad,
      currentDate: "2027-01-01",
      command: {
        type: "update_tactics",
        formation: step1.tactics.formation,
        mentality: "balanced",
        starterIds: swappedStarters,
      },
    });
    expect(step2.tactics.customSlots?.find((s) => s.index === 9)?.zoneId).toBe("pe");
    expect(step2.squadLineup.orderedStarterIds[9]).toBe(benchIn);
    expect(step2.squadLineup.orderedBenchIds).toContain(starterOut);

    const step3 = updateClubTactics({
      club: { ...club, tactics: step2.tactics },
      squad,
      currentDate: "2027-01-01",
      command: {
        type: "update_bench",
        benchIds: step2.squadLineup.orderedBenchIds!.slice(0, 11),
      },
    });
    expect(step3.tactics.customSlots?.find((s) => s.index === 9)?.zoneId).toBe("pe");
    expect(step3.squadLineup.orderedStarterIds[9]).toBe(benchIn);
    expect(step3.squadLineup.orderedBenchIds).toHaveLength(11);
  });
});

