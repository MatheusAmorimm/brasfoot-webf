import type { NewsHeadline } from "@/domain/entities/award";
import type { Club } from "@/domain/entities/club";
import type { League, Season } from "@/domain/entities/competition";
import type { Fixture, MatchEvent } from "@/domain/entities/fixture";
import type { Player } from "@/domain/entities/player";
import { sortStandings } from "@/domain/services/calendar-scheduler";
import { addDays, clamp, type SeededRng } from "@/domain/services/seeded-rng";
import { advanceStateChampionshipSeason } from "@/domain/services/state-championship-engine";

const KNOCKOUT_ORDER: readonly string[] = [
  "round_of_32",
  "round_of_16",
  "quarter",
  "semi",
  "final",
];

export const KNOCKOUT_STAGE_LABELS_PT: Readonly<Record<string, string>> = {
  repescagem: "Repescagem",
  round_of_32: "16 avos",
  round_of_16: "Oitavas de Final",
  quarter: "Quartas de Final",
  semi: "Semifinal",
  final: "FINAL",
  third_place: "Disputa de 3º Lugar",
  fifth_place: "Disputa de 5º Lugar",
  relegation_playoff: "Playoff de Permanência",
  turn1_playoff: "Playoff — 1º Turno",
  turn1_semi: "Semifinal — 1º Turno",
  turn1_final: "Final — 1º Turno",
  turn2_playoff: "Playoff — 2º Turno",
  turn2_semi: "Semifinal — 2º Turno",
  turn2_final: "Final — 2º Turno",
  overall_final: "Final Geral",
  secondary_semi: "Semifinal (Taça Paralela)",
  secondary_final: "Final (Taça Paralela)",
};

export function isKnockoutStage(stage: string): boolean {
  return (
    stage !== "regular" &&
    !stage.startsWith("group_") &&
    !stage.startsWith("turn1_group") &&
    !stage.startsWith("turn2_group") &&
    !stage.startsWith("phase2_group") &&
    stage !== "relegation_quad"
  );
}

export function getFixtureWinnerClubId(fixture: Fixture): string | null {
  if (fixture.status !== "played") return null;
  const hg = fixture.homeGoals ?? 0;
  const ag = fixture.awayGoals ?? 0;
  if (hg > ag) return fixture.homeClubId;
  if (ag > hg) return fixture.awayClubId;
  const ph = fixture.penaltyHomeGoals ?? 0;
  const pa = fixture.penaltyAwayGoals ?? 0;
  if (ph > pa) return fixture.homeClubId;
  if (pa > ph) return fixture.awayClubId;
  return fixture.homeClubId;
}

export function getNextKnockoutStage(winnerCount: number): string | null {
  if (winnerCount < 2) return null;
  if (winnerCount === 2) return "final";
  if (winnerCount <= 4) return "semi";
  if (winnerCount <= 8) return "quarter";
  if (winnerCount <= 16) return "round_of_16";
  return "round_of_32";
}

export interface PenaltyShootoutResult {
  readonly homePenalties: number;
  readonly awayPenalties: number;
  readonly winnerClubId: string;
  readonly event: MatchEvent;
}

export function resolvePenaltyShootout(
  homeClub: Club,
  awayClub: Club,
  homeSquad: readonly Player[],
  awaySquad: readonly Player[],
  rng: SeededRng,
): PenaltyShootoutResult {
  const gkSaveBonus = (squad: readonly Player[]): number =>
    squad.some((p) => p.primaryPosition === "GOL" && p.playStyles.includes("penalty_saver"))
      ? 0.08
      : 0;
  const shooterSkill = (squad: readonly Player[]): number => {
    const best = [...squad].sort((a, b) => b.overall - a.overall).slice(0, 5);
    if (best.length === 0) return 0.72;
    const avg = best.reduce((s, p) => s + p.overall, 0) / best.length;
    return clamp(0.62 + (avg - 60) * 0.0045, 0.58, 0.86);
  };

  const homeChance = clamp(shooterSkill(homeSquad) - gkSaveBonus(awaySquad), 0.5, 0.88);
  const awayChance = clamp(shooterSkill(awaySquad) - gkSaveBonus(homeSquad), 0.5, 0.88);

  let homePenalties = 0;
  let awayPenalties = 0;

  // First 5 alternating kicks
  for (let i = 0; i < 5; i++) {
    if (rng.chance(homeChance)) homePenalties += 1;
    if (rng.chance(awayChance)) awayPenalties += 1;
  }

  // Sudden death
  let rounds = 0;
  while (homePenalties === awayPenalties && rounds < 12) {
    rounds += 1;
    const h = rng.chance(homeChance);
    const a = rng.chance(awayChance);
    if (h) homePenalties += 1;
    if (a) awayPenalties += 1;
  }
  if (homePenalties === awayPenalties) {
    if (rng.chance(0.52)) homePenalties += 1;
    else awayPenalties += 1;
  }

  const winner = homePenalties > awayPenalties ? homeClub : awayClub;
  return {
    homePenalties,
    awayPenalties,
    winnerClubId: winner.id,
    event: {
      minute: 90,
      type: "penalty_shootout",
      clubId: winner.id,
      playerId: null,
      secondaryPlayerId: null,
      description: `Pênaltis! ${homeClub.name} ${homePenalties} x ${awayPenalties} ${awayClub.name} — ${winner.name} avança!`,
    },
  };
}

export interface AdvanceBracketsResult {
  readonly fixtures: readonly Fixture[];
  readonly seasons: readonly Season[];
  readonly clubs: readonly Club[];
  readonly news: readonly NewsHeadline[];
}

function getCupPrize(competitionType: League["competitionType"], clubRep: number): number {
  const base =
    competitionType === "continental_cup"
      ? 18_000_000
      : competitionType === "national_cup"
        ? 8_000_000
        : 2_500_000;
  return Math.round(base * (0.7 + clubRep / 120));
}

export function advanceCupBrackets(
  leagues: readonly League[],
  seasons: readonly Season[],
  fixtures: readonly Fixture[],
  clubs: readonly Club[],
  upToDate: string,
  rng: SeededRng,
): AdvanceBracketsResult {
  const leagueById = new Map(leagues.map((l) => [l.id, l]));
  const clubMap = new Map(clubs.map((c) => [c.id, c]));
  const nextFixtures: Fixture[] = [...fixtures];
  const nextSeasons: Season[] = [];
  const news: NewsHeadline[] = [];

  // Index existing fixtures by seasonId
  const fixturesBySeason = new Map<string, Fixture[]>();
  for (const f of fixtures) {
    const arr = fixturesBySeason.get(f.seasonId) ?? [];
    arr.push(f);
    fixturesBySeason.set(f.seasonId, arr);
  }

  for (const season of seasons) {
    if (season.status !== "active") {
      nextSeasons.push(season);
      continue;
    }
    const league = leagueById.get(season.leagueId);
    if (!league) {
      nextSeasons.push(season);
      continue;
    }
    const sFixtures = fixturesBySeason.get(season.id) ?? [];
    if (sFixtures.length === 0) {
      nextSeasons.push(season);
      continue;
    }

    const hasKnockout = sFixtures.some((f) => isKnockoutStage(f.stage));

    // 0. Individualized 2026 Brazilian State Championship engine
    if (league.competitionType === "state_cup" && season.stateTournament) {
      const stateAdv = advanceStateChampionshipSeason(
        league,
        season,
        sFixtures,
        [...clubMap.values()],
        upToDate,
        rng,
      );
      nextSeasons.push(stateAdv.season);
      nextFixtures.push(...stateAdv.newFixtures);
      for (const c of stateAdv.updatedClubs) clubMap.set(c.id, c);
      news.push(...stateAdv.news);
      continue;
    }

    // 1. Transition structured state leagues from regular/group phase to playoffs
    if (league.competitionType === "state_cup" && !hasKnockout) {
      const allRegularPlayed = sFixtures.every((f) => f.status === "played");
      if (allRegularPlayed) {
        const sorted = sortStandings(season.standings);
        const qualifyCount =
          (league.qualifyCount ?? 0) >= 8
            ? 8
            : (league.qualifyCount ?? 0) >= 4
              ? 4
              : Math.min(4, sorted.length);
        const qualified = sorted.slice(0, qualifyCount % 2 === 0 ? qualifyCount : qualifyCount - 1);
        const stage = getNextKnockoutStage(qualified.length);
        if (stage && qualified.length >= 2) {
          const lastDate = sFixtures.reduce((max, f) => (f.matchDate > max ? f.matchDate : max), upToDate);
          const nextDate = addDays(lastDate > upToDate ? lastDate : upToDate, 5);
          for (let i = 0; i < qualified.length / 2; i++) {
            const h = qualified[i];
            const a = qualified[qualified.length - 1 - i];
            if (!h || !a) continue;
            nextFixtures.push({
              id: rng.uuid(),
              leagueId: league.id,
              seasonId: season.id,
              round: 1,
              stage,
              matchDate: nextDate,
              homeClubId: h.clubId,
              awayClubId: a.clubId,
              homeGoals: null,
              awayGoals: null,
              weather: null,
              status: "scheduled",
            });
          }
          if ((league.tier ?? 1) === 1) {
            for (const row of qualified) {
              const club = clubMap.get(row.clubId);
              if (club && club.leagueId === null) {
                news.push({
                  id: rng.uuid(),
                  publishedDate: upToDate,
                  category: "season_transition",
                  title: `Vaga na Série D encaminhada! ${club.name} chega às eliminatórias do ${league.name}!`,
                  body: `Ao avançar para o mata-mata da elite estadual, o ${club.name} garante prioridade para disputar a Série D na próxima temporada.`,
                  relatedClubId: club.id,
                });
              }
            }
          }
        }
      }
      nextSeasons.push(season);
      continue;
    }

    // 2. Advance knockout cup stages (round_of_32 -> ... -> semi -> final -> champion!)
    if (hasKnockout) {
      const presentStages = KNOCKOUT_ORDER.filter((st) =>
        sFixtures.some((f) => f.stage === st),
      );
      const latestStage = presentStages[presentStages.length - 1];
      if (!latestStage) {
        nextSeasons.push(season);
        continue;
      }

      const stageMatches = sFixtures.filter((f) => f.stage === latestStage);
      if (stageMatches.some((f) => f.status !== "played")) {
        nextSeasons.push(season);
        continue;
      }

      if (latestStage === "final") {
        const finalMatch = stageMatches[0];
        const champId = finalMatch ? getFixtureWinnerClubId(finalMatch) : null;
        const runnerUpId =
          finalMatch && champId
            ? finalMatch.homeClubId === champId
              ? finalMatch.awayClubId
              : finalMatch.homeClubId
            : null;
        const champ = champId ? clubMap.get(champId) : undefined;
        const runner = runnerUpId ? clubMap.get(runnerUpId) : undefined;

        if (champ) {
          const prize = getCupPrize(league.competitionType, champ.reputation);
          clubMap.set(champ.id, {
            ...champ,
            reputation: clamp(champ.reputation + 2, 15, 99),
            finances: { ...champ.finances, balance: champ.finances.balance + prize },
          });
          news.push({
            id: rng.uuid(),
            publishedDate: finalMatch?.matchDate ?? upToDate,
            category: "award",
            title: `CAMPEÃO! ${champ.name} conquista ${league.name}!`,
            body: `${champ.name} levanta a taça e fatura premiação de ${prize.toLocaleString("pt-BR")}.`,
            relatedClubId: champ.id,
          });
        }
        if (runner) {
          const runnerPrize = Math.round(getCupPrize(league.competitionType, runner.reputation) * 0.45);
          clubMap.set(runner.id, {
            ...runner,
            finances: { ...runner.finances, balance: runner.finances.balance + runnerPrize },
          });
        }

        nextSeasons.push({
          ...season,
          status: "completed",
          championClubId: champId,
        });
        continue;
      }

      // Generate next knockout round
      const winners = stageMatches
        .map(getFixtureWinnerClubId)
        .filter((id): id is string => id !== null);
      const nextStage = getNextKnockoutStage(winners.length);
      if (nextStage && winners.length >= 2) {
        const lastDate = stageMatches.reduce((max, f) => (f.matchDate > max ? f.matchDate : max), upToDate);
        const nextDate = addDays(lastDate > upToDate ? lastDate : upToDate, 10);
        const roundNum = (stageMatches[0]?.round ?? 1) + 1;
        for (let i = 0; i < Math.floor(winners.length / 2); i++) {
          const hId = winners[i * 2];
          const aId = winners[i * 2 + 1];
          if (!hId || !aId) continue;
          nextFixtures.push({
            id: rng.uuid(),
            leagueId: league.id,
            seasonId: season.id,
            round: roundNum,
            stage: nextStage,
            matchDate: nextDate,
            homeClubId: hId,
            awayClubId: aId,
            homeGoals: null,
            awayGoals: null,
            weather: null,
            status: "scheduled",
          });
        }
      }
    }

    nextSeasons.push(season);
  }

  return {
    fixtures: nextFixtures,
    seasons: nextSeasons,
    clubs: [...clubMap.values()],
    news,
  };
}

