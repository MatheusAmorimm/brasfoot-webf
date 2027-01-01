import type { GameSave } from "@/domain/entities/save";

export interface ManagerRankingEntry {
  readonly name: string;
  readonly clubName: string;
  readonly isUser: boolean;
  readonly points: number;
  readonly titles: number;
  readonly matchesWon: number;
  readonly matchesDrawn: number;
  readonly matchesLost: number;
}

export interface ManagerRankingSummary {
  readonly managerName: string;
  readonly clubName: string;
  readonly points: number;
  readonly titles: number;
  readonly matchesWon: number;
  readonly matchesDrawn: number;
  readonly matchesLost: number;
  readonly rankingPosition: number;
  readonly topManagers: readonly ManagerRankingEntry[];
}

export interface ClubPointsRankingEntry {
  readonly clubId: string;
  readonly clubName: string;
  readonly assetKey?: string;
  readonly points: number;
  readonly played: number;
  readonly won: number;
  readonly goalDifference: number;
  readonly goalsFor: number;
}

export interface ClubTitleRankingEntry {
  readonly clubId: string;
  readonly clubName: string;
  readonly assetKey?: string;
  readonly points: number;
  readonly titles: number;
}

export interface BrasfootRankingsSummary {
  readonly managerRanking: ManagerRankingSummary;
  readonly clubRankings: {
    readonly byPoints: readonly ClubPointsRankingEntry[];
    readonly byTitles: readonly ClubTitleRankingEntry[];
  };
}

function getManagerTitleBonus(
  competitionType: string,
  division: number,
  placement: "champion" | "runner_up",
): number {
  if (competitionType === "continental_cup") return placement === "champion" ? 30 : 15;
  if (competitionType === "national_cup") return placement === "champion" ? 20 : 7;
  if (competitionType === "state_cup") return placement === "champion" ? 15 : 3;
  if (competitionType === "league") {
    if (division === 1) return placement === "champion" ? 25 : 10;
    if (division === 2) return placement === "champion" ? 5 : 3;
    return placement === "champion" ? 2 : 1;
  }
  return placement === "champion" ? 5 : 2;
}

function getClubTitleBonus(
  competitionType: string,
  division: number,
  placement: "champion" | "runner_up",
): number {
  if (competitionType === "continental_cup") return placement === "champion" ? 20 : 15;
  if (competitionType === "national_cup") return placement === "champion" ? 10 : 7;
  if (competitionType === "state_cup") return placement === "champion" ? 5 : 3;
  if (competitionType === "league") {
    if (division === 1) return placement === "champion" ? 12 : 10;
    if (division === 2) return placement === "champion" ? 5 : 3;
    return placement === "champion" ? 2 : 1;
  }
  return placement === "champion" ? 3 : 1;
}

/**
 * Computes exact Brasfoot Manual (p. 7–8) manager & club rankings:
 * - Manager Ranking: match points (1–5 scaled by division/venue) + title bonuses.
 * - Club Rankings: overall points table + weighted title ranking.
 */
export function calculateBrasfootRankings(save: GameSave): BrasfootRankingsSummary {
  const clubById = new Map(save.world.clubs.map((c) => [c.id, c]));
  const leagueById = new Map(save.world.leagues.map((l) => [l.id, l]));

  const clubPointsMap = new Map<
    string,
    { points: number; played: number; won: number; gf: number; ga: number }
  >();
  const clubTitlesMap = new Map<string, { points: number; titles: number }>();
  const managerStatsMap = new Map<
    string,
    { points: number; titles: number; won: number; drawn: number; lost: number }
  >();

  const ensureClubPts = (clubId: string) => {
    let row = clubPointsMap.get(clubId);
    if (!row) {
      row = { points: 0, played: 0, won: 0, gf: 0, ga: 0 };
      clubPointsMap.set(clubId, row);
    }
    return row;
  };
  const ensureClubTitles = (clubId: string) => {
    let row = clubTitlesMap.get(clubId);
    if (!row) {
      row = { points: 0, titles: 0 };
      clubTitlesMap.set(clubId, row);
    }
    return row;
  };
  const ensureManager = (clubId: string) => {
    let row = managerStatsMap.get(clubId);
    if (!row) {
      row = { points: 0, titles: 0, won: 0, drawn: 0, lost: 0 };
      managerStatsMap.set(clubId, row);
    }
    return row;
  };

  for (const fx of save.world.fixtures) {
    if (fx.status !== "played" || fx.homeGoals === null || fx.awayGoals === null) continue;
    const league = leagueById.get(fx.leagueId);
    const isDiv1 = league?.competitionType === "league" && league.division === 1;
    const isCup = league?.competitionType === "national_cup" || league?.competitionType === "continental_cup";
    const winPtsHome = isDiv1 || isCup ? 4 : 3;
    const winPtsAway = isDiv1 || isCup ? 5 : 4;

    const hClub = ensureClubPts(fx.homeClubId);
    const aClub = ensureClubPts(fx.awayClubId);
    hClub.played += 1;
    aClub.played += 1;
    hClub.gf += fx.homeGoals;
    hClub.ga += fx.awayGoals;
    aClub.gf += fx.awayGoals;
    aClub.ga += fx.homeGoals;

    const hMgr = ensureManager(fx.homeClubId);
    const aMgr = ensureManager(fx.awayClubId);

    if (fx.homeGoals > fx.awayGoals) {
      hClub.points += 3;
      hClub.won += 1;
      hMgr.points += winPtsHome;
      hMgr.won += 1;
      aMgr.lost += 1;
    } else if (fx.awayGoals > fx.homeGoals) {
      aClub.points += 3;
      aClub.won += 1;
      aMgr.points += winPtsAway;
      aMgr.won += 1;
      hMgr.lost += 1;
    } else {
      hClub.points += 1;
      aClub.points += 1;
      hMgr.points += 1;
      aMgr.points += 2;
      hMgr.drawn += 1;
      aMgr.drawn += 1;
    }
  }

  for (const season of save.world.seasons) {
    if (season.status !== "completed" || !season.championClubId) continue;
    const league = leagueById.get(season.leagueId);
    if (!league) continue;

    const champId = season.championClubId;
    const cTitle = ensureClubTitles(champId);
    cTitle.titles += 1;
    cTitle.points += getClubTitleBonus(league.competitionType, league.division, "champion");

    const mChamp = ensureManager(champId);
    mChamp.titles += 1;
    mChamp.points += getManagerTitleBonus(league.competitionType, league.division, "champion");

    if (season.standings.length >= 2) {
      const sorted = [...season.standings].sort((a, b) => b.points - a.points);
      const runnerUpId = sorted.find((r) => r.clubId !== champId)?.clubId;
      if (runnerUpId) {
        ensureClubTitles(runnerUpId).points += getClubTitleBonus(
          league.competitionType,
          league.division,
          "runner_up",
        );
        ensureManager(runnerUpId).points += getManagerTitleBonus(
          league.competitionType,
          league.division,
          "runner_up",
        );
      }
    }
  }

  const allManagers: Array<ManagerRankingEntry & { clubId: string }> = save.world.clubs.map((c) => {
    const stats = managerStatsMap.get(c.id) ?? {
      points: 0,
      titles: 0,
      won: 0,
      drawn: 0,
      lost: 0,
    };
    const isUser = c.id === save.userClubId;
    return {
      clubId: c.id,
      name: isUser && save.managerName ? save.managerName : c.coachName,
      clubName: c.name,
      isUser,
      points: stats.points,
      titles: stats.titles,
      matchesWon: stats.won,
      matchesDrawn: stats.drawn,
      matchesLost: stats.lost,
    };
  });

  allManagers.sort((a, b) => b.points - a.points || b.titles - a.titles || b.matchesWon - a.matchesWon);
  const userIdx = allManagers.findIndex((m) => m.isUser);
  const userEntry = userIdx >= 0 ? allManagers[userIdx] : undefined;
  const userClub = save.world.clubs.find((c) => c.id === save.userClubId);

  const byPoints: ClubPointsRankingEntry[] = [...clubPointsMap.entries()]
    .map(([clubId, st]) => {
      const c = clubById.get(clubId);
      return {
        clubId,
        clubName: c?.name ?? "Clube",
        assetKey: c?.assetKey,
        points: st.points,
        played: st.played,
        won: st.won,
        goalDifference: st.gf - st.ga,
        goalsFor: st.gf,
      };
    })
    .sort((a, b) => b.points - a.points || b.goalDifference - a.goalDifference || b.goalsFor - a.goalsFor)
    .slice(0, 20);

  const byTitles: ClubTitleRankingEntry[] = [...clubTitlesMap.entries()]
    .map(([clubId, st]) => {
      const c = clubById.get(clubId);
      return {
        clubId,
        clubName: c?.name ?? "Clube",
        assetKey: c?.assetKey,
        points: st.points,
        titles: st.titles,
      };
    })
    .sort((a, b) => b.points - a.points || b.titles - a.titles)
    .slice(0, 20);

  return {
    managerRanking: {
      managerName: userEntry?.name ?? save.managerName ?? userClub?.coachName ?? "Treinador",
      clubName: userEntry?.clubName ?? userClub?.name ?? "Clube",
      points: userEntry?.points ?? 0,
      titles: userEntry?.titles ?? 0,
      matchesWon: userEntry?.matchesWon ?? 0,
      matchesDrawn: userEntry?.matchesDrawn ?? 0,
      matchesLost: userEntry?.matchesLost ?? 0,
      rankingPosition: userIdx >= 0 ? userIdx + 1 : 0,
      topManagers: allManagers.slice(0, 15).map(({ clubId: _cid, ...rest }) => {
        void _cid;
        return rest;
      }),
    },
    clubRankings: { byPoints, byTitles },
  };
}

