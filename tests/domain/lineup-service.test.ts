import { describe, expect, it } from "vitest";
import { executeGameCommand } from "@/application/use-cases/execute-game-command.use-case";
import type { Club } from "@/domain/entities/club";
import { createEmptySeasonStats, type Player } from "@/domain/entities/player";
import type { GameSave } from "@/domain/entities/save";
import {
  evaluatePositionFit,
  FORMATION_SLOTS,
  resolveSquadLineup,
} from "@/domain/services/lineup-service";
import type { Position, TacticalFormation } from "@/domain/types/enums";

function makePlayer(
  id: string,
  name: string,
  pos: Position,
  overall: number,
  overrides: Partial<Player> = {},
): Player {
  return {
    id,
    clubId: "club-1",
    name,
    age: 25,
    nationalityCode: "BRA",
    primaryPosition: pos,
    secondaryPositions: [],
    preferredFoot: "right",
    attributes:
      pos === "GOL"
        ? { kind: "goalkeeper", diving: overall, handling: overall, kicking: overall, reflexes: overall, speed: 55, positioning: overall }
        : { kind: "outfield", pace: overall, shooting: overall, passing: overall, dribbling: overall, defending: overall, physical: overall },
    overall,
    potential: overall + 3,
    playStyles: [],
    marketValue: 1_000_000,
    wage: 30_000,
    contractEndDate: "2028-12-31",
    releaseClauseDomestic: null,
    releaseClauseInternational: null,
    morale: 80,
    stamina: 95,
    injuredUntil: null,
    suspendedMatches: 0,
    isYouth: false,
    isStarter: false,
    seasonsAtClub: 1,
    seasonStats: createEmptySeasonStats(),
    loanFromClubId: null,
    ...overrides,
  };
}

function makeClub(
  formation: TacticalFormation,
  starterIds: readonly string[] = [],
  slotOrdered?: boolean,
): Club {
  return {
    id: "club-1",
    regionId: "r1",
    leagueId: "l1",
    stateCode: "SP",
    slug: "juventus-sp",
    assetKey: "juventussp_bra",
    name: "Juventus-SP",
    primaryColor: "#6d28d9",
    secondaryColor: "#ffffff",
    stadiumName: "Rua Javari",
    stadiumCapacity: 4000,
    stadiumNamingRights: null,
    pitchCondition: 95,
    coachName: "Técnico",
    reputation: 65,
    youthLevel: 60,
    cohesion: 70,
    finances: {
      balance: 2_000_000,
      totalDebt: 0,
      monthlyWageBill: 250_000,
      missedPayments: 0,
      transferbanUntil: null,
      ffpPointsDeducted: 0,
    },
    tactics: {
      formation,
      mentality: "balanced",
      starterIds,
      captainId: starterIds[0] ?? null,
      slotOrdered,
    },
  };
}

function makeSquad(): Player[] {
  return [
    makePlayer("p-gk1", "Marcos", "GOL", 78),
    makePlayer("p-gk2", "Rafael", "GOL", 70),
    makePlayer("p-le", "Roberto", "LE", 74),
    makePlayer("p-zag1", "Lúcio", "ZAG", 79),
    makePlayer("p-zag2", "Juan", "ZAG", 77),
    makePlayer("p-ld", "Cafu", "LD", 76),
    makePlayer("p-vol", "Casemiro", "VOL", 80),
    makePlayer("p-mc", "Paquetá", "MC", 75),
    makePlayer("p-mei", "Kaká", "MEI", 82),
    makePlayer("p-pe", "Vini", "PE", 84),
    makePlayer("p-pd", "Rodrygo", "PD", 81),
    makePlayer("p-ata", "Ronaldo", "ATA", 86),
    makePlayer("p-ata2", "Richarlison", "ATA", 73, { injuredUntil: "2026-03-10" }),
    makePlayer("p-zag3", "Militão", "ZAG", 74),
  ];
}

function makeSave(club: Club, players: Player[]): GameSave {
  return {
    id: "save-1",
    name: "Teste",
    gameMode: "classic",
    currentDate: "2026-02-01",
    userClubId: club.id,
    boardConfidence: 70,
    activeCountryCodes: ["BRA"],
    rngState: 42,
    snapshotVersion: 1,
    world: {
      regions: [],
      leagues: [],
      seasons: [],
      clubs: [club],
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

describe("FIFA/PES Tactical Lineup Service", () => {
  it("defines 11 well-spaced unique slots with GK at slot 0 for all 9 formations", () => {
    const formations = Object.keys(FORMATION_SLOTS) as TacticalFormation[];
    expect(formations).toHaveLength(9);

    for (const f of formations) {
      const slots = FORMATION_SLOTS[f];
      expect(slots).toHaveLength(11);
      expect(slots[0]?.sector).toBe("GK");
      expect(slots[0]?.roleLabel).toBe("GOL");
      expect(slots[0]?.defaultNumber).toBe(1);

      const numbers = new Set(slots.map((s) => s.defaultNumber));
      expect(numbers.size).toBe(11);

      for (const s of slots) {
        expect(s.xPercent).toBeGreaterThanOrEqual(10);
        expect(s.xPercent).toBeLessThanOrEqual(90);
        expect(s.yPercent).toBeGreaterThanOrEqual(12);
        expect(s.yPercent).toBeLessThanOrEqual(90);
      }
    }
  });

  it("maps unordered starters to natural positions, assigns unique shirt numbers (#12 backup GK), and computes ratings", () => {
    const squad = makeSquad();
    // Deliberately scrambled order
    const scrambled = [
      "p-ata",
      "p-pd",
      "p-pe",
      "p-mei",
      "p-mc",
      "p-vol",
      "p-ld",
      "p-zag2",
      "p-zag1",
      "p-le",
      "p-gk1",
    ];
    const club = makeClub("4-3-3", scrambled, false);
    const lineup = resolveSquadLineup(club, squad);

    expect(lineup.slots[0]?.playerId).toBe("p-gk1");
    expect(lineup.slots[1]?.playerId).toBe("p-le");
    expect(lineup.slots[4]?.playerId).toBe("p-ld");
    expect(lineup.slots[8]?.playerId).toBe("p-pe");
    expect(lineup.slots[9]?.playerId).toBe("p-ata");
    expect(lineup.slots[10]?.playerId).toBe("p-pd");

    for (const rs of lineup.slots) {
      expect(rs.fit).toBe("natural");
    }

    // Unique shirt numbers across entire squad; backup GK gets #12
    const allNums = Object.values(lineup.shirtNumbersByPlayerId);
    expect(allNums).toHaveLength(squad.length);
    expect(new Set(allNums).size).toBe(squad.length);
    expect(lineup.shirtNumbersByPlayerId["p-gk1"]).toBe(1);
    expect(lineup.shirtNumbersByPlayerId["p-gk2"]).toBe(12);

    // Sector averages
    expect(lineup.ratings.overall).toBe(
      Math.round((78 + 74 + 79 + 77 + 76 + 80 + 75 + 82 + 84 + 86 + 81) / 11),
    );
    expect(lineup.ratings.attack).toBe(Math.round((84 + 86 + 81) / 3));
    expect(lineup.ratings.midfield).toBe(Math.round((80 + 75 + 82) / 3));
    expect(lineup.ratings.defense).toBe(Math.round((78 + 74 + 79 + 77 + 76) / 5));
  });

  it("preserves exact custom slot order when slotOrdered is true and flags out-of-position fit", () => {
    const squad = makeSquad();
    const customOrder = [
      "p-gk1",
      "p-ata", // Striker intentionally dragged to LB
      "p-zag1",
      "p-zag2",
      "p-ld",
      "p-vol",
      "p-mc",
      "p-mei",
      "p-pe",
      "p-le", // LB dragged to ST
      "p-pd",
    ];
    const club = makeClub("4-3-3", customOrder, true);
    const lineup = resolveSquadLineup(club, squad);

    expect(lineup.slots[1]?.playerId).toBe("p-ata");
    expect(lineup.slots[1]?.fit).toBe("out_of_position");
    expect(lineup.slots[9]?.playerId).toBe("p-le");
    expect(lineup.slots[9]?.fit).toBe("out_of_position");

    const gk = squad[0]!;
    expect(evaluatePositionFit(gk, FORMATION_SLOTS["4-3-3"][9]!)).toBe("out_of_position");
  });

  it("handles auto_pick_lineup, formation rearrangement, and manual swaps via executeGameCommand", () => {
    const squad = makeSquad();
    const injuredGk = makePlayer("p-gk1", "Marcos", "GOL", 78, { injuredUntil: "2026-04-01" });
    const modifiedSquad = [injuredGk, ...squad.slice(1)];
    const club = makeClub("4-4-2", [], false);
    const save = makeSave(club, modifiedSquad);

    // Auto pick skips injured GK in favor of healthy backup GK
    const autoRes = executeGameCommand(save, { type: "auto_pick_lineup", formation: "4-3-3" });
    expect(autoRes.ok).toBe(true);
    const autoClub = autoRes.save.world.clubs[0]!;
    expect(autoClub.tactics.formation).toBe("4-3-3");
    expect(autoClub.tactics.slotOrdered).toBe(true);
    expect(autoClub.tactics.starterIds[0]).toBe("p-gk2");

    // Manual swap on same formation preserves exact order
    const swapped = [...autoClub.tactics.starterIds];
    const tmp = swapped[8]!;
    swapped[8] = swapped[10]!;
    swapped[10] = tmp;

    const swapRes = executeGameCommand(autoRes.save, {
      type: "update_tactics",
      formation: "4-3-3",
      mentality: "attacking",
      starterIds: swapped,
    });
    expect(swapRes.ok).toBe(true);
    const swappedClub = swapRes.save.world.clubs[0]!;
    expect(swappedClub.tactics.starterIds[8]).toBe(autoClub.tactics.starterIds[10]);
    expect(swappedClub.tactics.slotOrdered).toBe(true);

    // Switching formation with same starter set rearranges slots cleanly
    const formRes = executeGameCommand(swapRes.save, {
      type: "update_tactics",
      formation: "3-5-2",
      mentality: "attacking",
      starterIds: swappedClub.tactics.starterIds,
    });
    expect(formRes.ok).toBe(true);
    const formedClub = formRes.save.world.clubs[0]!;
    expect(formedClub.tactics.formation).toBe("3-5-2");
    expect(formedClub.tactics.slotOrdered).toBe(true);
    expect(formedClub.tactics.starterIds[0]).toBe("p-gk2");
    expect(formRes.view.squadLineup?.formation).toBe("3-5-2");
  });
});

