import type { NewsHeadline } from "@/domain/entities/award";
import type { Region } from "@/domain/entities/competition";
import type {
  InternationalConfederation,
  InternationalFixture,
  InternationalGoalScorer,
  InternationalTournament,
  NationalTeamSnapshot,
} from "@/domain/entities/international";
import type { Player } from "@/domain/entities/player";
import { getNextKnockoutStage } from "@/domain/services/knockout-engine";
import { addDays, clamp, type SeededRng } from "@/domain/services/seeded-rng";

function samplePoisson(lambda: number, rng: SeededRng): number {
  const L = Math.exp(-Math.max(0.1, lambda));
  let k = 0;
  let p = 1;
  do {
    k += 1;
    p *= rng.next();
  } while (p > L && k < 10);
  return k - 1;
}

function largestPowerOfTwoAtMost(n: number, max = 16): number {
  const cap = Math.min(n, max);
  if (cap >= 16) return 16;
  if (cap >= 8) return 8;
  if (cap >= 4) return 4;
  return 0;
}

export function buildNationalTeamSquad(
  countryCode: string,
  players: readonly Player[],
): { squadPlayerIds: readonly string[]; averageOverall: number } {
  const eligible = players
    .filter((p) => p.nationalityCode === countryCode)
    .sort((a, b) => b.overall - a.overall);
  const gks = eligible.filter((p) => p.primaryPosition === "GOL").slice(0, 2);
  const outfield = eligible.filter((p) => p.primaryPosition !== "GOL").slice(0, 16);
  const squad = [...gks, ...outfield];
  if (squad.length === 0) return { squadPlayerIds: [], averageOverall: 60 };
  const top11 = squad.slice(0, Math.min(11, squad.length));
  const avg = Math.round(top11.reduce((sum, p) => sum + p.overall, 0) / top11.length);
  return { squadPlayerIds: squad.map((p) => p.id), averageOverall: avg };
}

function shuffleItems<T>(items: readonly T[], rng: SeededRng): T[] {
  const arr = [...items];
  for (let i = arr.length - 1; i > 0; i--) {
    const j = rng.int(0, i);
    const tmp = arr[i]!;
    arr[i] = arr[j]!;
    arr[j] = tmp;
  }
  return arr;
}

function spawnTournament(
  name: string,
  year: number,
  confederation: InternationalConfederation,
  teams: readonly NationalTeamSnapshot[],
  startDate: string,
  rng: SeededRng,
): InternationalTournament | null {
  const size = largestPowerOfTwoAtMost(teams.length, 16);
  if (size < 4) return null;

  const chosen = [...teams]
    .sort((a, b) => b.averageOverall - a.averageOverall)
    .slice(0, size);
  const shuffled = shuffleItems(chosen, rng);
  const stage = getNextKnockoutStage(size);
  if (!stage) return null;

  const tournamentId = rng.uuid();
  const fixtures: InternationalFixture[] = [];
  for (let i = 0; i < shuffled.length / 2; i++) {
    const h = shuffled[i * 2];
    const a = shuffled[i * 2 + 1];
    if (!h || !a) continue;
    fixtures.push({
      id: rng.uuid(),
      tournamentId,
      stage,
      matchDate: addDays(startDate, i % 2),
      homeCountryCode: h.countryCode,
      awayCountryCode: a.countryCode,
      homeGoals: null,
      awayGoals: null,
      penaltyHomeGoals: null,
      penaltyAwayGoals: null,
      status: "scheduled",
      scorers: [],
    });
  }

  return {
    id: tournamentId,
    name,
    year,
    confederation,
    status: "active",
    championCountryCode: null,
    teams: chosen,
    fixtures,
  };
}

export function createInitialInternationalTournaments(
  regions: readonly Region[],
  players: readonly Player[],
  baseYear: number,
  rng: SeededRng,
): readonly InternationalTournament[] {
  const teams: NationalTeamSnapshot[] = [];
  for (const r of regions) {
    const built = buildNationalTeamSquad(r.countryCode, players);
    if (built.squadPlayerIds.length < 4) continue;
    teams.push({
      countryCode: r.countryCode,
      name: r.name,
      confederation: r.confederation,
      averageOverall: built.averageOverall,
      squadPlayerIds: built.squadPlayerIds,
    });
  }

  const tournaments: InternationalTournament[] = [];

  const conmebol = teams.filter((t) => t.confederation === "CONMEBOL");
  const copaAmerica = spawnTournament(
    `Copa América ${baseYear}`,
    baseYear,
    "CONMEBOL",
    conmebol,
    `${baseYear}-06-14`,
    rng,
  );
  if (copaAmerica) tournaments.push(copaAmerica);

  const uefa = teams.filter((t) => t.confederation === "UEFA");
  const euro = spawnTournament(
    `Eurocopa ${baseYear}`,
    baseYear,
    "UEFA",
    uefa,
    `${baseYear}-06-18`,
    rng,
  );
  if (euro) tournaments.push(euro);

  const confSet = new Set(teams.map((t) => t.confederation));
  if (teams.length >= 4 && confSet.size >= 2) {
    const worldCup = spawnTournament(
      `Copa do Mundo ${baseYear}`,
      baseYear,
      "WORLD",
      teams,
      `${baseYear}-07-05`,
      rng,
    );
    if (worldCup) tournaments.push(worldCup);
  }

  return tournaments;
}

function getInternationalWinner(f: InternationalFixture): string {
  const hg = f.homeGoals ?? 0;
  const ag = f.awayGoals ?? 0;
  if (hg > ag) return f.homeCountryCode;
  if (ag > hg) return f.awayCountryCode;
  const ph = f.penaltyHomeGoals ?? 0;
  const pa = f.penaltyAwayGoals ?? 0;
  return ph >= pa ? f.homeCountryCode : f.awayCountryCode;
}

export interface SimulateInternationalResult {
  readonly tournaments: readonly InternationalTournament[];
  readonly news: readonly NewsHeadline[];
}

export function simulateDueInternationalFixtures(
  tournaments: readonly InternationalTournament[],
  players: readonly Player[],
  upToDate: string,
  rng: SeededRng,
): SimulateInternationalResult {
  if (tournaments.length === 0) return { tournaments: [], news: [] };

  const playerById = new Map(players.map((p) => [p.id, p]));
  const news: NewsHeadline[] = [];

  const nextTournaments = tournaments.map((t) => {
    if (t.status === "completed") return t;
    const teamByCode = new Map(t.teams.map((team) => [team.countryCode, team]));

    const updatedFixtures = t.fixtures.map((f) => {
      if (f.status === "played" || f.matchDate > upToDate) return f;
      const home = teamByCode.get(f.homeCountryCode);
      const away = teamByCode.get(f.awayCountryCode);
      const hOvr = home?.averageOverall ?? 65;
      const aOvr = away?.averageOverall ?? 65;
      const diff = (hOvr - aOvr) / 14;
      const homeGoals = samplePoisson(clamp(1.3 + diff, 0.3, 3.8), rng);
      const awayGoals = samplePoisson(clamp(1.25 - diff, 0.3, 3.8), rng);

      let penaltyHomeGoals: number | null = null;
      let penaltyAwayGoals: number | null = null;
      if (homeGoals === awayGoals) {
        let hp = 0;
        let ap = 0;
        for (let i = 0; i < 5; i++) {
          if (rng.chance(0.75)) hp += 1;
          if (rng.chance(0.75)) ap += 1;
        }
        if (hp === ap) {
          if (rng.chance(0.5)) hp += 1;
          else ap += 1;
        }
        penaltyHomeGoals = hp;
        penaltyAwayGoals = ap;
      }

      const pickScorers = (
        code: string,
        count: number,
        team: NationalTeamSnapshot | undefined,
      ): InternationalGoalScorer[] => {
        const pool = (team?.squadPlayerIds ?? [])
          .map((id) => playerById.get(id))
          .filter((p): p is Player => Boolean(p && p.primaryPosition !== "GOL"));
        const res: InternationalGoalScorer[] = [];
        for (let i = 0; i < count; i++) {
          const scorer = pool.length > 0 ? rng.pick(pool) : undefined;
          res.push({
            countryCode: code,
            playerId: scorer?.id ?? null,
            playerName: scorer?.name ?? "Atacante",
            minute: rng.int(4, 90),
          });
        }
        return res;
      };

      const scorers = [
        ...pickScorers(f.homeCountryCode, homeGoals, home),
        ...pickScorers(f.awayCountryCode, awayGoals, away),
      ].sort((a, b) => a.minute - b.minute);

      return {
        ...f,
        homeGoals,
        awayGoals,
        penaltyHomeGoals,
        penaltyAwayGoals,
        status: "played" as const,
        scorers,
      };
    });

    // Advance bracket if current latest stage is fully played
    const stages = ["round_of_16", "quarter", "semi", "final"];
    const present = stages.filter((s) => updatedFixtures.some((f) => f.stage === s));
    const latestStage = present[present.length - 1];
    if (!latestStage) return { ...t, fixtures: updatedFixtures };

    const stageMatches = updatedFixtures.filter((f) => f.stage === latestStage);
    if (stageMatches.some((f) => f.status !== "played")) {
      return { ...t, fixtures: updatedFixtures };
    }

    if (latestStage === "final") {
      const finalMatch = stageMatches[0];
      const champCode = finalMatch ? getInternationalWinner(finalMatch) : null;
      const champTeam = champCode ? teamByCode.get(champCode) : undefined;
      if (champTeam) {
        news.push({
          id: rng.uuid(),
          publishedDate: finalMatch?.matchDate ?? upToDate,
          category: "award",
          title: `CAMPEÃ! ${champTeam.name} conquista a ${t.name}!`,
          body: `A seleção de ${champTeam.name} levantou o troféu internacional de ${t.year}.`,
          relatedClubId: null,
        });
      }
      return {
        ...t,
        status: "completed" as const,
        championCountryCode: champCode,
        fixtures: updatedFixtures,
      };
    }

    const winners = stageMatches.map(getInternationalWinner);
    const nextStage = getNextKnockoutStage(winners.length);
    if (!nextStage || winners.length < 2) {
      return { ...t, fixtures: updatedFixtures };
    }

    const lastDate = stageMatches.reduce(
      (max, f) => (f.matchDate > max ? f.matchDate : max),
      stageMatches[0]?.matchDate ?? upToDate,
    );
    const nextDate = addDays(lastDate, 7);
    const spawned: InternationalFixture[] = [];
    for (let i = 0; i < Math.floor(winners.length / 2); i++) {
      const h = winners[i * 2];
      const a = winners[i * 2 + 1];
      if (!h || !a) continue;
      spawned.push({
        id: rng.uuid(),
        tournamentId: t.id,
        stage: nextStage,
        matchDate: nextDate,
        homeCountryCode: h,
        awayCountryCode: a,
        homeGoals: null,
        awayGoals: null,
        penaltyHomeGoals: null,
        penaltyAwayGoals: null,
        status: "scheduled",
        scorers: [],
      });
    }

    return {
      ...t,
      fixtures: [...updatedFixtures, ...spawned],
    };
  });

  return { tournaments: nextTournaments, news };
}
