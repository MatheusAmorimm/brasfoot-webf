"use client";

import { useState } from "react";
import { Newspaper, Trophy, Calendar } from "lucide-react";
import type { Player } from "@/domain/entities/player";
import type { GameSave } from "@/domain/entities/save";
import { ClubBadge } from "@/presentation/components/club-badge";
import { PlayerProfileModal } from "@/presentation/components/game/player-profile-modal";
import { formatDatePtBr } from "@/presentation/lib/format";
import { useGameStore } from "@/presentation/stores/game-store";

interface LeagueOverviewTabProps {
  readonly save: GameSave;
  readonly onPlayNextMatch: () => void;
}

export function LeagueOverviewTab({ save, onPlayNextMatch }: LeagueOverviewTabProps) {
  const [profilePlayer, setProfilePlayer] = useState<Player | null>(null);
  const gameView = useGameStore((s) => s.gameView);
  const userClub = save.world.clubs.find((c) => c.id === save.userClubId);
  const activeLeagueId = userClub?.leagueId ?? userClub?.stateLeagueId ?? null;
  const userLeague = save.world.leagues.find((l) => l.id === activeLeagueId);
  const activeSeason = save.world.seasons.find(
    (s) => s.leagueId === userLeague?.id && s.status === "active",
  );
  const isStateOnly = userClub?.leagueId === null;
  const clubById = new Map(save.world.clubs.map((c) => [c.id, c]));
  const standings = activeSeason
    ? (gameView?.sortedStandingsBySeasonId[activeSeason.id] ?? activeSeason.standings)
    : [];

  const nextFixture = save.world.fixtures
    .filter(
      (f) =>
        f.status === "scheduled" &&
        (f.homeClubId === save.userClubId || f.awayClubId === save.userClubId),
    )
    .sort((a, b) => a.matchDate.localeCompare(b.matchDate))[0];
  const nextHome = nextFixture ? clubById.get(nextFixture.homeClubId) : undefined;
  const nextAway = nextFixture ? clubById.get(nextFixture.awayClubId) : undefined;
  const nextComp = nextFixture
    ? save.world.leagues.find((l) => l.id === nextFixture.leagueId)
    : undefined;

  const leagueClubIds = new Set(
    save.world.clubs
      .filter((c) => (isStateOnly ? c.stateLeagueId === userLeague?.id : c.leagueId === userLeague?.id))
      .map((c) => c.id),
  );
  const topScorers = save.world.players
    .filter((p) => p.clubId !== null && leagueClubIds.has(p.clubId) && p.seasonStats.goals > 0)
    .sort((a, b) => b.seasonStats.goals - a.seasonStats.goals)
    .slice(0, 8);

  const recentNews = [...save.world.news].reverse().slice(0, 6);

  return (
    <div className="grid gap-5 lg:grid-cols-3">
      {/* Standings table */}
      <div className="lg:col-span-2 rounded-2xl border border-[var(--border-subtle)] bg-[var(--bg-surface)] p-5 shadow">
        <div className="mb-3 flex items-center justify-between">
          <div>
            <h2 className="text-base font-bold">
              {userLeague?.name ?? "Competição"} {activeSeason ? `· ${activeSeason.label}` : ""}
            </h2>
            <p className="text-xs text-[var(--text-secondary)]">
              {isStateOnly
                ? "Sem Divisão Nacional · Busque vaga na Série D pelo Estadual"
                : userLeague?.ruleLabel || "Classificação atual da sua divisão"}
            </p>
          </div>
          <Trophy className="h-5 w-5 text-[var(--accent-primary)]" />
        </div>

        <div className="overflow-x-auto">
          <table className="w-full text-left text-xs">
            <thead className="border-b border-[var(--border-subtle)] text-[var(--text-secondary)]">
              <tr>
                <th className="py-2 pr-2">#</th>
                <th className="py-2">Clube</th>
                <th className="py-2 text-center">J</th>
                <th className="py-2 text-center">V</th>
                <th className="py-2 text-center">E</th>
                <th className="py-2 text-center">D</th>
                <th className="py-2 text-center">SG</th>
                <th className="py-2 text-right font-bold">PTS</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-[var(--border-subtle)]/50">
              {standings.map((row, idx) => {
                const club = clubById.get(row.clubId);
                const isUser = row.clubId === save.userClubId;
                const pos = idx + 1;
                const isRelZone =
                  userLeague &&
                  userLeague.relegatedCount > 0 &&
                  pos > standings.length - userLeague.relegatedCount;
                const isPromoZone = userLeague && userLeague.promotedCount > 0 && pos <= userLeague.promotedCount;
                const isContZone = userLeague && userLeague.division === 1 && pos <= 4;
                const markerClass = isRelZone
                  ? "border-l-2 border-l-rose-500"
                  : isPromoZone || isContZone
                    ? "border-l-2 border-l-emerald-500"
                    : "border-l-2 border-l-transparent";

                return (
                  <tr
                    key={row.clubId}
                    className={`${markerClass} ${
                      isUser ? "bg-[var(--accent-primary)]/12 font-semibold" : "hover:bg-[var(--bg-elevated)]/50"
                    }`}
                  >
                    <td className="py-2 pl-2 pr-2 text-[var(--text-secondary)]">{pos}</td>
                    <td className="py-2">
                      <div className="flex items-center gap-2">
                        <ClubBadge
                          assetKey={club?.assetKey}
                          name={club?.name ?? "Clube"}
                          primaryColor={club?.primaryColor}
                          secondaryColor={club?.secondaryColor}
                          size={22}
                        />
                        <span className="truncate">{club?.name ?? row.clubId}</span>
                      </div>
                    </td>
                    <td className="py-2 text-center">{row.played}</td>
                    <td className="py-2 text-center">{row.won}</td>
                    <td className="py-2 text-center">{row.drawn}</td>
                    <td className="py-2 text-center">{row.lost}</td>
                    <td className="py-2 text-center">{row.goalsFor - row.goalsAgainst}</td>
                    <td className="py-2 pr-1 text-right font-bold">{row.points - row.pointDeduction}</td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      </div>

      {/* Right column: next match, scorers, press */}
      <div className="space-y-4">
        <div className="rounded-2xl border border-[var(--border-subtle)] bg-[var(--bg-surface)] p-4 shadow">
          <div className="flex items-center justify-between text-xs text-[var(--text-secondary)]">
            <span className="inline-flex items-center gap-1.5 font-semibold">
              <Calendar className="h-3.5 w-3.5 text-[var(--accent-secondary)]" />
              Próxima Partida
            </span>
            <span>{nextFixture ? formatDatePtBr(nextFixture.matchDate) : "Fim de temporada"}</span>
          </div>
          {nextFixture && nextHome && nextAway ? (
            <div className="mt-3 space-y-3">
              <p className="text-center text-[11px] font-medium text-[var(--accent-secondary)]">
                {nextComp?.name ?? "Competição"} · Rodada {nextFixture.round}
              </p>
              <div className="flex items-center justify-between gap-2">
                <div className="flex flex-1 flex-col items-center gap-1 text-center">
                  <ClubBadge
                    assetKey={nextHome.assetKey}
                    name={nextHome.name}
                    primaryColor={nextHome.primaryColor}
                    secondaryColor={nextHome.secondaryColor}
                    size={40}
                  />
                  <span className="text-xs font-bold">{nextHome.name}</span>
                </div>
                <span className="text-lg font-black text-[var(--text-secondary)]">x</span>
                <div className="flex flex-1 flex-col items-center gap-1 text-center">
                  <ClubBadge
                    assetKey={nextAway.assetKey}
                    name={nextAway.name}
                    primaryColor={nextAway.primaryColor}
                    secondaryColor={nextAway.secondaryColor}
                    size={40}
                  />
                  <span className="text-xs font-bold">{nextAway.name}</span>
                </div>
              </div>
              <p className="text-center text-[11px] text-[var(--text-secondary)]">
                {nextHome.stadiumName}
              </p>
              <button
                type="button"
                onClick={onPlayNextMatch}
                className="w-full rounded-xl bg-[var(--accent-primary)] py-2 text-xs font-bold text-slate-950 hover:opacity-90"
              >
                Ir para o Jogo
              </button>
            </div>
          ) : (
            <p className="mt-3 text-center text-xs text-[var(--text-secondary)]">
              Todos os jogos concluídos! Avance para iniciar a próxima temporada.
            </p>
          )}
        </div>

        <div className="rounded-2xl border border-[var(--border-subtle)] bg-[var(--bg-surface)] p-4 shadow">
          <h3 className="mb-2 text-xs font-bold uppercase tracking-wider text-[var(--text-secondary)]">
            Artilharia da Divisão
          </h3>
          {topScorers.length === 0 ? (
            <p className="text-xs text-[var(--text-secondary)]">Nenhum gol marcado ainda.</p>
          ) : (
            <ul className="space-y-1.5 text-xs">
              {topScorers.map((p, i) => (
                <li key={p.id} className="flex items-center justify-between">
                  <span className="truncate">
                    <span className="mr-1.5 text-[var(--text-secondary)]">{i + 1}.</span>
                    <button
                      type="button"
                      onClick={() => setProfilePlayer(p)}
                      className="font-bold hover:text-[var(--accent-primary)] hover:underline"
                    >
                      {p.name}
                    </button>{" "}
                    <span className="text-[var(--text-secondary)]">
                      ({clubById.get(p.clubId ?? "")?.name ?? ""})
                    </span>
                  </span>
                  <span className="font-bold text-[var(--accent-primary)]">{p.seasonStats.goals}</span>
                </li>
              ))}
            </ul>
          )}
        </div>

        <div className="rounded-2xl border border-[var(--border-subtle)] bg-[var(--bg-surface)] p-4 shadow">
          <h3 className="mb-2 inline-flex items-center gap-1.5 text-xs font-bold uppercase tracking-wider text-[var(--text-secondary)]">
            <Newspaper className="h-3.5 w-3.5" />
            Imprensa
          </h3>
          <ul className="space-y-2 text-xs">
            {recentNews.map((n) => (
              <li key={n.id} className="border-b border-[var(--border-subtle)]/50 pb-2 last:border-none last:pb-0">
                <p className="font-semibold">{n.title}</p>
                <p className="text-[11px] text-[var(--text-secondary)]">{n.body}</p>
              </li>
            ))}
          </ul>
        </div>
      </div>

      {profilePlayer && (
        <PlayerProfileModal
          save={save}
          player={profilePlayer}
          onClose={() => setProfilePlayer(null)}
        />
      )}
    </div>
  );
}

