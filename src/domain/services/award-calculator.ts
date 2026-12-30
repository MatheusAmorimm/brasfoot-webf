import type { AwardRecord } from "@/domain/entities/award";
import type { Club } from "@/domain/entities/club";
import type { League, Season } from "@/domain/entities/competition";
import type { Player } from "@/domain/entities/player";
import type { SeededRng } from "@/domain/services/seeded-rng";

function avgRating(p: Player): number {
  return p.seasonStats.ratingCount > 0 ? p.seasonStats.ratingSum / p.seasonStats.ratingCount : 0;
}

export function calculateTotw(
  leagueId: string,
  periodLabel: string,
  awardedDate: string,
  players: readonly Player[],
  roundRatings: Readonly<Record<string, number>>,
  rng: SeededRng,
): AwardRecord | null {
  const scored = players
    .filter((p) => roundRatings[p.id] !== undefined)
    .sort((a, b) => (roundRatings[b.id] ?? 0) - (roundRatings[a.id] ?? 0))
    .slice(0, 11);

  if (scored.length === 0) return null;
  const best = scored[0];
  if (!best) return null;

  return {
    id: rng.uuid(),
    seasonId: null,
    leagueId,
    awardType: "totw",
    periodLabel,
    awardedDate,
    winnerPlayerId: best.id,
    winnerClubId: best.clubId,
    winnerName: best.name,
    lineUpPlayerIds: scored.map((p) => p.id),
    metricValue: roundRatings[best.id],
  };
}

export function calculatePotm(
  leagueId: string,
  periodLabel: string,
  awardedDate: string,
  clubIdsInLeague: ReadonlySet<string>,
  players: readonly Player[],
  rng: SeededRng,
): AwardRecord[] {
  const pool = players.filter(
    (p) =>
      p.clubId !== null &&
      clubIdsInLeague.has(p.clubId) &&
      p.seasonStats.ratingCount > 0,
  );
  if (pool.length === 0) return [];

  const score = (p: Player): number =>
    avgRating(p) * 10 + p.seasonStats.goals * 1.4 + p.seasonStats.assists * 1.0;

  const ranked = [...pool].sort((a, b) => score(b) - score(a));
  const best = ranked[0];
  if (!best) return [];

  const teamOfMonth = ranked.slice(0, 11);
  return [
    {
      id: rng.uuid(),
      seasonId: null,
      leagueId,
      awardType: "potm",
      periodLabel,
      awardedDate,
      winnerPlayerId: best.id,
      winnerClubId: best.clubId,
      winnerName: best.name,
      metricValue: Number(avgRating(best).toFixed(2)),
    },
    {
      id: rng.uuid(),
      seasonId: null,
      leagueId,
      awardType: "team_of_month",
      periodLabel,
      awardedDate,
      winnerPlayerId: best.id,
      winnerClubId: best.clubId,
      winnerName: `Time do Mês (${periodLabel})`,
      lineUpPlayerIds: teamOfMonth.map((p) => p.id),
    },
  ];
}

export function calculateLeagueSeasonAwards(
  league: League,
  season: Season,
  clubs: readonly Club[],
  players: readonly Player[],
  awardedDate: string,
  rng: SeededRng,
): AwardRecord[] {
  const leagueClubIds = new Set(clubs.filter((c) => c.leagueId === league.id).map((c) => c.id));
  const pool = players.filter((p) => p.clubId !== null && leagueClubIds.has(p.clubId) && p.seasonStats.appearances > 0);
  if (pool.length === 0) return [];

  const awards: AwardRecord[] = [];
  const pushPlayerAward = (
    awardType: AwardRecord["awardType"],
    winner: Player | undefined,
    metricValue: number,
  ): void => {
    if (!winner) return;
    awards.push({
      id: rng.uuid(),
      seasonId: season.id,
      leagueId: league.id,
      awardType,
      periodLabel: season.label,
      awardedDate,
      winnerPlayerId: winner.id,
      winnerClubId: winner.clubId,
      winnerName: winner.name,
      metricValue: Number(metricValue.toFixed(2)),
    });
  };

  const mvp = [...pool].sort((a, b) => avgRating(b) - avgRating(a))[0];
  pushPlayerAward("league_mvp", mvp, mvp ? avgRating(mvp) : 0);

  const topScorer = [...pool].sort((a, b) => b.seasonStats.goals - a.seasonStats.goals)[0];
  pushPlayerAward("top_scorer", topScorer, topScorer?.seasonStats.goals ?? 0);

  const topAssister = [...pool].sort((a, b) => b.seasonStats.assists - a.seasonStats.assists)[0];
  pushPlayerAward("top_assister", topAssister, topAssister?.seasonStats.assists ?? 0);

  const goldenGlove = [...pool]
    .filter((p) => p.primaryPosition === "GOL")
    .sort((a, b) => b.seasonStats.cleanSheets - a.seasonStats.cleanSheets)[0];
  pushPlayerAward("golden_glove", goldenGlove, goldenGlove?.seasonStats.cleanSheets ?? 0);

  const breakthrough = [...pool]
    .filter((p) => p.age <= 21)
    .sort((a, b) => avgRating(b) - avgRating(a))[0];
  pushPlayerAward("breakthrough_u21", breakthrough, breakthrough ? avgRating(breakthrough) : 0);

  const tots = [...pool].sort((a, b) => avgRating(b) - avgRating(a)).slice(0, 11);
  if (tots[0]) {
    awards.push({
      id: rng.uuid(),
      seasonId: season.id,
      leagueId: league.id,
      awardType: "tots",
      periodLabel: season.label,
      awardedDate,
      winnerPlayerId: tots[0].id,
      winnerClubId: tots[0].clubId,
      winnerName: `Time da Temporada — ${league.name}`,
      lineUpPlayerIds: tots.map((p) => p.id),
    });
  }

  return awards;
}

export function calculateGlobalAwards(
  periodLabel: string,
  awardedDate: string,
  clubs: readonly Club[],
  players: readonly Player[],
  rng: SeededRng,
): AwardRecord[] {
  const pool = players.filter((p) => p.clubId !== null && p.seasonStats.appearances > 0);
  if (pool.length === 0) return [];

  const scorePlayer = (p: Player): number =>
    avgRating(p) * 10 + p.seasonStats.goals * 1.6 + p.seasonStats.assists * 1.0 + p.overall * 0.25;

  const ballonDorWinner = [...pool].sort((a, b) => scorePlayer(b) - scorePlayer(a))[0];
  const goldenShoeWinner = [...pool].sort((a, b) => b.seasonStats.goals - a.seasonStats.goals)[0];
  const puskasWinner = [...pool].sort((a, b) => b.seasonStats.bestGoalScore - a.seasonStats.bestGoalScore)[0];
  const bestClub = [...clubs].sort((a, b) => b.reputation - a.reputation)[0];

  const awards: AwardRecord[] = [];
  if (ballonDorWinner) {
    awards.push({
      id: rng.uuid(),
      seasonId: null,
      leagueId: null,
      awardType: "ballon_dor",
      periodLabel,
      awardedDate,
      winnerPlayerId: ballonDorWinner.id,
      winnerClubId: ballonDorWinner.clubId,
      winnerName: ballonDorWinner.name,
      metricValue: Number(scorePlayer(ballonDorWinner).toFixed(2)),
    });
    awards.push({
      id: rng.uuid(),
      seasonId: null,
      leagueId: null,
      awardType: "fifa_the_best",
      periodLabel,
      awardedDate,
      winnerPlayerId: ballonDorWinner.id,
      winnerClubId: ballonDorWinner.clubId,
      winnerName: ballonDorWinner.name,
      metricValue: Number(scorePlayer(ballonDorWinner).toFixed(2)),
    });
  }
  if (goldenShoeWinner) {
    awards.push({
      id: rng.uuid(),
      seasonId: null,
      leagueId: null,
      awardType: "golden_shoe",
      periodLabel,
      awardedDate,
      winnerPlayerId: goldenShoeWinner.id,
      winnerClubId: goldenShoeWinner.clubId,
      winnerName: goldenShoeWinner.name,
      metricValue: goldenShoeWinner.seasonStats.goals,
    });
  }
  if (puskasWinner) {
    awards.push({
      id: rng.uuid(),
      seasonId: null,
      leagueId: null,
      awardType: "puskas",
      periodLabel,
      awardedDate,
      winnerPlayerId: puskasWinner.id,
      winnerClubId: puskasWinner.clubId,
      winnerName: puskasWinner.name,
      metricValue: puskasWinner.seasonStats.bestGoalScore,
    });
  }
  if (bestClub) {
    awards.push({
      id: rng.uuid(),
      seasonId: null,
      leagueId: null,
      awardType: "best_coach",
      periodLabel,
      awardedDate,
      winnerPlayerId: null,
      winnerClubId: bestClub.id,
      winnerName: bestClub.coachName,
    });
  }
  return awards;
}

