"use client";

import { useState } from "react";
import {
  ArrowRight,
  Calendar,
  Landmark,
  Mail,
  Newspaper,
  Play,
  Shield,
  Trophy,
} from "lucide-react";
import type { Player } from "@/domain/entities/player";
import type { GameSave } from "@/domain/entities/save";
import { ClubBadge } from "@/presentation/components/club-badge";
import { ManagerHubPanel } from "@/presentation/components/game/manager-hub-panel";
import { PlayerProfileModal } from "@/presentation/components/game/player-profile-modal";
import { formatDatePtBr, formatMoney } from "@/presentation/lib/format";
import { resolveStandingsZones } from "@/presentation/lib/standings-zones";
import { useGameStore } from "@/presentation/stores/game-store";

interface LeagueOverviewTabProps {
  readonly save: GameSave;
  readonly onPlayNextMatch: () => void;
}

export function LeagueOverviewTab({ save, onPlayNextMatch }: LeagueOverviewTabProps) {
  const [profilePlayer, setProfilePlayer] = useState<Player | null>(null);
  const [selectedLeagueId, setSelectedLeagueId] = useState<string | null>(null);
  const gameView = useGameStore((s) => s.gameView);
  const setActiveTab = useGameStore((s) => s.setActiveTab);

  const userClub = save.world.clubs.find((c) => c.id === save.userClubId);
  const nationalLeague = userClub?.leagueId
    ? save.world.leagues.find((l) => l.id === userClub.leagueId)
    : undefined;
  const stateLeague = userClub?.stateLeagueId
    ? save.world.leagues.find((l) => l.id === userClub.stateLeagueId)
    : undefined;
  const hasDualLeagues = Boolean(nationalLeague && stateLeague);
  const isStateOnly = userClub?.leagueId === null;
  const clubById = new Map(save.world.clubs.map((c) => [c.id, c]));

  const nextFixture = save.world.fixtures
    .filter(
      (f) =>
        f.status === "scheduled" &&
        (f.homeClubId === save.userClubId || f.awayClubId === save.userClubId),
    )
    .sort((a, b) => a.matchDate.localeCompare(b.matchDate))[0];

  const defaultLeagueId = hasDualLeagues
    ? nextFixture &&
      (nextFixture.leagueId === nationalLeague?.id || nextFixture.leagueId === stateLeague?.id)
      ? nextFixture.leagueId
      : (nationalLeague?.id ?? null)
    : (nationalLeague?.id ?? stateLeague?.id ?? null);
  const effectiveLeagueId =
    selectedLeagueId &&
    (selectedLeagueId === nationalLeague?.id || selectedLeagueId === stateLeague?.id)
      ? selectedLeagueId
      : defaultLeagueId;
  const displayedLeague = save.world.leagues.find((l) => l.id === effectiveLeagueId);
  const activeSeason = save.world.seasons.find(
    (s) => s.leagueId === displayedLeague?.id && s.status === "active",
  );
  const isDisplayedState = displayedLeague?.competitionType === "state_cup";
  const standings = activeSeason
    ? (gameView?.sortedStandingsBySeasonId[activeSeason.id] ?? activeSeason.standings)
    : [];
  const zones = resolveStandingsZones(displayedLeague, standings.length);
  const nextHome = nextFixture ? clubById.get(nextFixture.homeClubId) : undefined;
  const nextAway = nextFixture ? clubById.get(nextFixture.awayClubId) : undefined;
  const nextComp = nextFixture
    ? save.world.leagues.find((l) => l.id === nextFixture.leagueId)
    : undefined;

  const recentForm = save.world.fixtures
    .filter(
      (f) =>
        f.status === "played" &&
        (f.homeClubId === save.userClubId || f.awayClubId === save.userClubId),
    )
    .sort((a, b) => b.matchDate.localeCompare(a.matchDate))
    .slice(0, 5)
    .map((f) => {
      const isHome = f.homeClubId === save.userClubId;
      const gf = isHome ? (f.homeGoals ?? 0) : (f.awayGoals ?? 0);
      const ga = isHome ? (f.awayGoals ?? 0) : (f.homeGoals ?? 0);
      if (gf > ga) return "V";
      if (gf === ga) return "E";
      return "D";
    });

  const starterSet = new Set(userClub?.tactics.starterIds ?? []);
  const starters = save.world.players.filter(
    (p) => p.clubId === save.userClubId && !p.isYouth && starterSet.has(p.id),
  );
  const avgOverall =
    starters.length > 0
      ? Math.round(starters.reduce((sum, p) => sum + p.overall, 0) / starters.length)
      : 0;

  const leagueClubIds = new Set(
    save.world.clubs
      .filter((c) =>
        isDisplayedState ? c.stateLeagueId === displayedLeague?.id : c.leagueId === displayedLeague?.id,
      )
      .map((c) => c.id),
  );
  const topScorers = save.world.players
    .filter((p) => p.clubId !== null && leagueClubIds.has(p.clubId) && p.seasonStats.goals > 0)
    .sort((a, b) => b.seasonStats.goals - a.seasonStats.goals)
    .slice(0, 6);

  const recentEmails = [...(save.world.inbox ?? [])].reverse().slice(0, 3);
  const unreadInbox = gameView?.unreadInboxCount ?? (save.world.inbox ?? []).filter((m) => !m.read).length;
  const activeSponsorsCount = save.world.sponsorships.filter(
    (sp) => sp.clubId === save.userClubId && sp.active,
  ).length;
  const creditProfile = gameView?.finances?.creditProfile ?? null;
  const recentNews = [...save.world.news].reverse().slice(0, 4);

  return (
    <div className="space-y-5">
      {/* Managerial Dashboard First: Press Interviews & Actionable Tasks */}
      <ManagerHubPanel save={save} onPlayNextMatch={onPlayNextMatch} />

      {/* PES/FIFA Matchday Hero Banner */}
      <section className="relative overflow-hidden rounded-3xl border border-white/10 bg-[var(--bg-surface)] shadow-2xl">
        <div
          className="pointer-events-none absolute inset-0 bg-cover bg-center opacity-35"
          style={{ backgroundImage: "url('/assets/backgrounds/hero-stadium.jpg')" }}
        />
        <div className="pointer-events-none absolute inset-0 bg-gradient-to-r from-slate-950/95 via-slate-950/80 to-slate-950/60" />

        <div className="relative z-10 grid gap-6 p-6 md:grid-cols-12 md:items-center md:p-7">
          {/* Next Match Clash */}
          <div className="space-y-3 md:col-span-7">
            <div className="flex flex-wrap items-center gap-2 text-[10px] font-bold uppercase tracking-widest">
              <span className="inline-flex items-center gap-1 rounded-full border border-emerald-400/30 bg-emerald-500/20 px-2.5 py-0.5 text-emerald-300">
                <Calendar className="h-3 w-3" />
                {nextFixture
                  ? `${nextComp?.name ?? "Competição"} · Rodada ${nextFixture.round}`
                  : "Fim de temporada"}
              </span>
              {nextFixture && (
                <span className="text-slate-300">{formatDatePtBr(nextFixture.matchDate)}</span>
              )}
            </div>

            {nextFixture && nextHome && nextAway ? (
              <div className="flex flex-wrap items-center gap-5">
                <div className="flex items-center gap-3">
                  <ClubBadge
                    assetKey={nextHome.assetKey}
                    name={nextHome.name}
                    primaryColor={nextHome.primaryColor}
                    secondaryColor={nextHome.secondaryColor}
                    size={56}
                  />
                  <div>
                    <p className="text-lg font-black leading-tight text-white md:text-xl">
                      {nextHome.name}
                    </p>
                    <p className="text-[11px] text-slate-300">Mandante</p>
                  </div>
                </div>
                <span className="text-2xl font-black text-emerald-400">×</span>
                <div className="flex items-center gap-3">
                  <ClubBadge
                    assetKey={nextAway.assetKey}
                    name={nextAway.name}
                    primaryColor={nextAway.primaryColor}
                    secondaryColor={nextAway.secondaryColor}
                    size={56}
                  />
                  <div>
                    <p className="text-lg font-black leading-tight text-white md:text-xl">
                      {nextAway.name}
                    </p>
                    <p className="text-[11px] text-slate-300">Visitante</p>
                  </div>
                </div>
              </div>
            ) : (
              <h2 className="text-2xl font-black text-white">
                Todos os jogos concluídos! Avance para a próxima temporada.
              </h2>
            )}

            {nextHome && (
              <p className="text-xs text-slate-300">
                Estádio: <strong className="text-white">{nextHome.stadiumNamingRights ?? nextHome.stadiumName}</strong>
              </p>
            )}
          </div>

          {/* Squad Power + Form + CTA */}
          <div className="flex flex-col items-start gap-3 md:col-span-5 md:items-end">
            <div className="flex flex-wrap items-center gap-2.5 text-white">
              {avgOverall > 0 && (
                <div className="rounded-xl border border-white/15 bg-white/10 px-3.5 py-2 text-center backdrop-blur">
                  <p className="text-[9px] font-bold uppercase tracking-wider text-slate-300">OVR</p>
                  <p className="text-xl font-black leading-tight text-amber-300">{avgOverall}</p>
                </div>
              )}
              <div className="rounded-xl border border-white/15 bg-white/10 px-3.5 py-2 text-center backdrop-blur">
                <p className="text-[9px] font-bold uppercase tracking-wider text-slate-300">Química</p>
                <p className="text-xl font-black leading-tight text-emerald-300">
                  {gameView?.chemistry ?? 0}
                </p>
              </div>
              {recentForm.length > 0 && (
                <div className="rounded-xl border border-white/15 bg-white/10 px-3 py-2 backdrop-blur">
                  <p className="text-[9px] font-bold uppercase tracking-wider text-slate-300">
                    Forma
                  </p>
                  <div className="mt-1 flex items-center gap-1">
                    {recentForm.map((r, i) => (
                      <span
                        key={i}
                        className={`flex h-5 w-5 items-center justify-center rounded text-[10px] font-black ${
                          r === "V"
                            ? "bg-emerald-500/30 text-emerald-300"
                            : r === "E"
                              ? "bg-amber-500/30 text-amber-200"
                              : "bg-rose-500/30 text-rose-300"
                        }`}
                      >
                        {r}
                      </span>
                    ))}
                  </div>
                </div>
              )}
            </div>

            <button
              type="button"
              onClick={onPlayNextMatch}
              className="inline-flex items-center gap-2 rounded-2xl bg-[var(--accent-primary)] px-6 py-3 text-sm font-black text-slate-950 shadow-xl transition hover:opacity-90"
            >
              <Play className="h-4 w-4 fill-current" />
              {nextFixture ? "Ir para o Jogo" : "Avançar Temporada"}
            </button>
          </div>
        </div>
      </section>

      {/* 3 Dynamic PES/FIFA Career Widgets */}
      <section className="grid gap-4 md:grid-cols-3">
        {/* Widget 1: Caixa de Entrada */}
        <div className="flex flex-col justify-between rounded-2xl border border-[var(--border-subtle)] bg-[var(--bg-surface)] p-4 shadow">
          <div>
            <div className="mb-3 flex items-center justify-between">
              <span className="inline-flex items-center gap-1.5 text-xs font-bold uppercase tracking-wider text-[var(--text-secondary)]">
                <Mail className="h-3.5 w-3.5 text-[var(--accent-primary)]" />
                Caixa de Entrada
              </span>
              {unreadInbox > 0 && (
                <span className="rounded-full bg-[var(--accent-primary)] px-2 py-0.5 text-[10px] font-black text-slate-950">
                  {unreadInbox} nova(s)
                </span>
              )}
            </div>

            {recentEmails.length === 0 ? (
              <p className="py-4 text-xs text-[var(--text-secondary)]">
                Nenhum e-mail recebido ainda.
              </p>
            ) : (
              <ul className="space-y-2 text-xs">
                {recentEmails.map((m) => (
                  <li key={m.id}>
                    <button
                      type="button"
                      onClick={() => setActiveTab("inbox")}
                      className="w-full rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-elevated)]/50 p-2.5 text-left transition hover:border-[var(--accent-primary)]/60"
                    >
                      <div className="flex items-center justify-between gap-2">
                        <span className="inline-flex items-center gap-1.5 truncate text-[10px] font-bold text-[var(--text-secondary)]">
                          {!m.read && (
                            <span className="h-1.5 w-1.5 shrink-0 rounded-full bg-[var(--accent-primary)]" />
                          )}
                          {m.senderName}
                        </span>
                        <span className="shrink-0 text-[9px] text-[var(--text-secondary)]">
                          {formatDatePtBr(m.date)}
                        </span>
                      </div>
                      <p className={`mt-0.5 truncate text-[11px] ${m.read ? "font-medium" : "font-bold"}`}>
                        {m.subject}
                      </p>
                    </button>
                  </li>
                ))}
              </ul>
            )}
          </div>
          <button
            type="button"
            onClick={() => setActiveTab("inbox")}
            className="mt-3 inline-flex items-center justify-between text-[11px] font-bold text-[var(--accent-primary)] hover:underline"
          >
            Abrir Caixa de Entrada
            <ArrowRight className="h-3.5 w-3.5" />
          </button>
        </div>

        {/* Widget 2: Pulso do Clube */}
        <div className="flex flex-col justify-between rounded-2xl border border-[var(--border-subtle)] bg-[var(--bg-surface)] p-4 shadow">
          <div className="space-y-3">
            <div className="flex items-center justify-between">
              <span className="inline-flex items-center gap-1.5 text-xs font-bold uppercase tracking-wider text-[var(--text-secondary)]">
                <Shield className="h-3.5 w-3.5 text-[var(--accent-secondary)]" />
                Pulso do Clube
              </span>
              <span className="text-[11px] font-bold text-[var(--accent-primary)]">
                {formatMoney(userClub?.finances.balance ?? 0)}
              </span>
            </div>

            <div className="space-y-1">
              <div className="flex justify-between text-[11px]">
                <span className="text-[var(--text-secondary)]">Confiança da Diretoria</span>
                <strong>{save.boardConfidence}%</strong>
              </div>
              <div className="h-2 w-full overflow-hidden rounded-full bg-[var(--bg-elevated)]">
                <div
                  className={`h-full transition-all ${
                    save.boardConfidence >= 65
                      ? "bg-emerald-400"
                      : save.boardConfidence >= 40
                        ? "bg-amber-400"
                        : "bg-rose-400"
                  }`}
                  style={{ width: `${save.boardConfidence}%` }}
                />
              </div>
            </div>

            {save.gameMode === "realistic" && (
              <div className="grid grid-cols-2 gap-2 text-[11px]">
                <div className="rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-elevated)]/60 p-2.5">
                  <p className="text-[10px] text-[var(--text-secondary)]">Patrocínios</p>
                  <p className="mt-0.5 font-black">
                    {activeSponsorsCount}/5 <span className="text-[10px] font-normal">ativos</span>
                  </p>
                </div>
                <div className="rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-elevated)]/60 p-2.5">
                  <p className="inline-flex items-center gap-1 text-[10px] text-[var(--text-secondary)]">
                    <Landmark className="h-3 w-3" />
                    Crédito
                  </p>
                  <p className="mt-0.5 truncate font-black text-[var(--accent-secondary)]">
                    {creditProfile ? `${creditProfile.score} · Nv.${creditProfile.tier.level}` : "—"}
                  </p>
                </div>
              </div>
            )}
          </div>

          <button
            type="button"
            onClick={() => setActiveTab(save.gameMode === "realistic" ? "finances" : "club_youth")}
            className="mt-3 inline-flex items-center justify-between text-[11px] font-bold text-[var(--accent-secondary)] hover:underline"
          >
            {save.gameMode === "realistic" ? "Ver Finanças & Estádio" : "Ver Diretoria & Base"}
            <ArrowRight className="h-3.5 w-3.5" />
          </button>
        </div>

        {/* Widget 3: Artilharia da Divisão */}
        <div className="rounded-2xl border border-[var(--border-subtle)] bg-[var(--bg-surface)] p-4 shadow">
          <h3 className="mb-3 inline-flex items-center gap-1.5 text-xs font-bold uppercase tracking-wider text-[var(--text-secondary)]">
            <Trophy className="h-3.5 w-3.5 text-amber-400" />
            Artilharia da Divisão
          </h3>
          {topScorers.length === 0 ? (
            <p className="py-4 text-xs text-[var(--text-secondary)]">
              Nenhum gol marcado nesta temporada ainda.
            </p>
          ) : (
            <ul className="space-y-1.5 text-xs">
              {topScorers.map((p, i) => (
                <li key={p.id} className="flex items-center justify-between gap-2">
                  <span className="truncate">
                    <span className="mr-1.5 text-[var(--text-secondary)]">{i + 1}.</span>
                    <button
                      type="button"
                      onClick={() => setProfilePlayer(p)}
                      className="font-bold hover:text-[var(--accent-primary)] hover:underline"
                    >
                      {p.name}
                    </button>{" "}
                    <span className="text-[10px] text-[var(--text-secondary)]">
                      ({clubById.get(p.clubId ?? "")?.name ?? ""})
                    </span>
                  </span>
                  <span className="shrink-0 font-black text-[var(--accent-primary)]">
                    {p.seasonStats.goals}
                  </span>
                </li>
              ))}
            </ul>
          )}
        </div>
      </section>

      {/* Standings + Press Headlines */}
      <div className="grid gap-5 lg:grid-cols-3">
        <div className="rounded-2xl border border-[var(--border-subtle)] bg-[var(--bg-surface)] p-5 shadow lg:col-span-2">
          <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
            <div>
              <h2 className="text-base font-bold">
                {displayedLeague?.name ?? "Competição"} {activeSeason ? `· ${activeSeason.label}` : ""}
              </h2>
              <p className="text-xs text-[var(--text-secondary)]">
                {isStateOnly
                  ? [
                      displayedLeague?.ruleLabel,
                      "Sem Divisão Nacional · Busque vaga na Série D pelo Estadual",
                    ]
                      .filter(Boolean)
                      .join(" · ")
                  : displayedLeague?.ruleLabel || "Classificação atual da sua divisão"}
              </p>
            </div>
            <div className="flex items-center gap-2">
              {hasDualLeagues && nationalLeague && stateLeague && (
                <div className="inline-flex rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-elevated)] p-0.5 text-[10px] font-bold">
                  <button
                    type="button"
                    onClick={() => setSelectedLeagueId(nationalLeague.id)}
                    className={`rounded-md px-2 py-1 transition ${
                      effectiveLeagueId === nationalLeague.id
                        ? "bg-[var(--accent-primary)] text-[var(--accent-contrast)]"
                        : "text-[var(--text-secondary)] hover:text-[var(--text-primary)]"
                    }`}
                  >
                    {nationalLeague.name}
                  </button>
                  <button
                    type="button"
                    onClick={() => setSelectedLeagueId(stateLeague.id)}
                    className={`rounded-md px-2 py-1 transition ${
                      effectiveLeagueId === stateLeague.id
                        ? "bg-[var(--accent-primary)] text-[var(--accent-contrast)]"
                        : "text-[var(--text-secondary)] hover:text-[var(--text-primary)]"
                    }`}
                  >
                    {stateLeague.name}
                  </button>
                </div>
              )}
              <Trophy className="h-5 w-5 text-[var(--accent-primary)]" />
            </div>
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
                  const zone = zones.getRowZone(pos);
                  const markerClass =
                    zone === "relegate"
                      ? "border-l-[3px] border-l-rose-500"
                      : zone === "qualify"
                        ? "border-l-[3px] border-l-emerald-500"
                        : "border-l-[3px] border-l-transparent";
                  const posClass =
                    zone === "relegate"
                      ? "font-bold text-rose-400"
                      : zone === "qualify"
                        ? "font-bold text-emerald-400"
                        : "text-[var(--text-secondary)]";

                  return (
                    <tr
                      key={row.clubId}
                      className={`${markerClass} ${
                        isUser
                          ? "bg-[var(--accent-primary)]/12 font-semibold"
                          : "hover:bg-[var(--bg-elevated)]/50"
                      }`}
                    >
                      <td className={`py-2 pl-2 pr-2 ${posClass}`}>{pos}</td>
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
                      <td className="py-2 pr-1 text-right font-bold">
                        {row.points - row.pointDeduction}
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
          {zones.legend.length > 0 && (
            <div className="mt-3 flex flex-wrap items-center gap-x-4 gap-y-1.5 border-t border-[var(--border-subtle)]/60 pt-2.5 text-[11px] text-[var(--text-secondary)]">
              {zones.legend.map((item) => (
                <span key={item.label} className="inline-flex items-center gap-1.5">
                  <span
                    className={`h-2.5 w-2.5 rounded-full ${
                      item.kind === "qualify" ? "bg-emerald-500" : "bg-rose-500"
                    }`}
                  />
                  {item.label}
                </span>
              ))}
            </div>
          )}
        </div>

        <div className="rounded-2xl border border-[var(--border-subtle)] bg-[var(--bg-surface)] p-5 shadow">
          <div className="mb-3 flex items-center justify-between">
            <h3 className="inline-flex items-center gap-1.5 text-xs font-bold uppercase tracking-wider text-[var(--text-secondary)]">
              <Newspaper className="h-3.5 w-3.5" />
              Imprensa
            </h3>
            <button
              type="button"
              onClick={() => setActiveTab("awards")}
              className="text-[10px] font-bold text-[var(--accent-secondary)] hover:underline"
            >
              Ver tudo
            </button>
          </div>
          <ul className="space-y-2.5 text-xs">
            {recentNews.map((n) => (
              <li
                key={n.id}
                className="border-b border-[var(--border-subtle)]/50 pb-2.5 last:border-none last:pb-0"
              >
                <p className="font-semibold">{n.title}</p>
                <p className="mt-0.5 text-[11px] text-[var(--text-secondary)]">{n.body}</p>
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
