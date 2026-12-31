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
});

