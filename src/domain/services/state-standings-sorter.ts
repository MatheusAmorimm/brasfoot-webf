import type { StandingRow } from "@/domain/entities/competition";
import type { Fixture } from "@/domain/entities/fixture";
import type { TiebreakerCriterion } from "@/domain/entities/state-championship-rules";

export function applyMatchToStandingsWithCards(
  standings: readonly StandingRow[],
  homeClubId: string,
  awayClubId: string,
  homeGoals: number,
  awayGoals: number,
  homeYellows = 0,
  homeReds = 0,
  awayYellows = 0,
  awayReds = 0,
): StandingRow[] {
  return standings.map((row) => {
    if (row.clubId === homeClubId) {
      const won = homeGoals > awayGoals ? 1 : 0;
      const drawn = homeGoals === awayGoals ? 1 : 0;
      const lost = homeGoals < awayGoals ? 1 : 0;
      return {
        ...row,
        played: row.played + 1,
        won: row.won + won,
        drawn: row.drawn + drawn,
        lost: row.lost + lost,
        goalsFor: row.goalsFor + homeGoals,
        goalsAgainst: row.goalsAgainst + awayGoals,
        points: row.points + won * 3 + drawn,
        yellowCards: (row.yellowCards ?? 0) + homeYellows,
        redCards: (row.redCards ?? 0) + homeReds,
      };
    }
    if (row.clubId === awayClubId) {
      const won = awayGoals > homeGoals ? 1 : 0;
      const drawn = awayGoals === homeGoals ? 1 : 0;
      const lost = awayGoals < homeGoals ? 1 : 0;
      return {
        ...row,
        played: row.played + 1,
        won: row.won + won,
        drawn: row.drawn + drawn,
        lost: row.lost + lost,
        goalsFor: row.goalsFor + awayGoals,
        goalsAgainst: row.goalsAgainst + homeGoals,
        points: row.points + won * 3 + drawn,
        yellowCards: (row.yellowCards ?? 0) + awayYellows,
        redCards: (row.redCards ?? 0) + awayReds,
      };
    }
    return row;
  });
}

function compareHeadToHead(
  aClubId: string,
  bClubId: string,
  playedFixtures: readonly Fixture[],
): number {
  if (playedFixtures.length === 0) return 0;
  let ptsA = 0;
  let ptsB = 0;
  let gfA = 0;
  let gfB = 0;
  let matches = 0;

  for (const fx of playedFixtures) {
    if (fx.status !== "played") continue;
    const isAB = fx.homeClubId === aClubId && fx.awayClubId === bClubId;
    const isBA = fx.homeClubId === bClubId && fx.awayClubId === aClubId;
    if (!isAB && !isBA) continue;
    matches += 1;
    const gA = isAB ? (fx.homeGoals ?? 0) : (fx.awayGoals ?? 0);
    const gB = isAB ? (fx.awayGoals ?? 0) : (fx.homeGoals ?? 0);
    gfA += gA;
    gfB += gB;
    if (gA > gB) ptsA += 3;
    else if (gB > gA) ptsB += 3;
    else {
      ptsA += 1;
      ptsB += 1;
    }
  }

  if (matches === 0) return 0;
  if (ptsB !== ptsA) return ptsB - ptsA;
  const gdA = gfA - gfB;
  const gdB = gfB - gfA;
  if (gdB !== gdA) return gdB - gdA;
  return gfB - gfA;
}

/**
 * Sorts standings strictly following the federation's exact tiebreaker order.
 */
export function sortStateStandings(
  standings: readonly StandingRow[],
  criteria: readonly TiebreakerCriterion[],
  playedFixtures: readonly Fixture[] = [],
): StandingRow[] {
  const effectiveCriteria: readonly TiebreakerCriterion[] =
    criteria.length > 0 ? criteria : ["points", "wins", "goal_diff", "goals_for", "draw"];

  return [...standings].sort((a, b) => {
    for (const c of effectiveCriteria) {
      let diff = 0;
      switch (c) {
        case "points":
          diff = b.points - b.pointDeduction - (a.points - a.pointDeduction);
          break;
        case "wins":
          diff = b.won - a.won;
          break;
        case "goal_diff":
          diff = b.goalsFor - b.goalsAgainst - (a.goalsFor - a.goalsAgainst);
          break;
        case "goals_for":
          diff = b.goalsFor - a.goalsFor;
          break;
        case "goals_against_asc":
          diff = a.goalsAgainst - b.goalsAgainst;
          break;
        case "head_to_head":
          diff = compareHeadToHead(a.clubId, b.clubId, playedFixtures);
          break;
        case "red_cards_asc":
          diff = (a.redCards ?? 0) - (b.redCards ?? 0);
          break;
        case "yellow_cards_asc":
          diff = (a.yellowCards ?? 0) - (b.yellowCards ?? 0);
          break;
        case "draw":
          diff = a.clubId.localeCompare(b.clubId);
          break;
      }
      if (diff !== 0) return diff;
    }
    return a.clubId.localeCompare(b.clubId);
  });
}

