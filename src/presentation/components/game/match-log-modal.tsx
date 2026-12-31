"use client";

import { useMemo } from "react";
import { CloudRain, X } from "lucide-react";
import type { Fixture, MatchLog } from "@/domain/entities/fixture";
import type { GameSave } from "@/domain/entities/save";
import { WEATHER_LABELS_PT } from "@/domain/types/enums";
import { ClubBadge } from "@/presentation/components/club-badge";
import { formatDatePtBr, formatMoney } from "@/presentation/lib/format";

interface MatchLogModalProps {
  readonly save: GameSave;
  readonly fixture: Fixture;
  readonly matchLog: MatchLog;
  readonly onClose: () => void;
}

export function MatchLogModal({ save, fixture, matchLog, onClose }: MatchLogModalProps) {
  const clubById = useMemo(
    () => new Map(save.world.clubs.map((c) => [c.id, c])),
    [save.world.clubs],
  );
  const playerById = useMemo(
    () => new Map(save.world.players.map((p) => [p.id, p])),
    [save.world.players],
  );
  const home = clubById.get(fixture.homeClubId);
  const away = clubById.get(fixture.awayClubId);
  const comp = save.world.leagues.find((l) => l.id === fixture.leagueId);

  const ratingsList = useMemo(() => {
    return Object.entries(matchLog.playerRatings)
      .map(([playerId, rating]) => {
        const player = playerById.get(playerId);
        return {
          playerId,
          rating,
          name: player?.name ?? "Jogador",
          pos: player?.primaryPosition ?? "—",
          clubName: player?.clubId ? clubById.get(player.clubId)?.name ?? "—" : "—",
          isHome: player?.clubId === fixture.homeClubId,
        };
      })
      .sort((a, b) => b.rating - a.rating);
  }, [matchLog.playerRatings, playerById, clubById, fixture.homeClubId]);

  const sortedEvents = useMemo(
    () => [...matchLog.events].sort((a, b) => a.minute - b.minute),
    [matchLog.events],
  );

  const shotTotal = Math.max(1, matchLog.homeShots + matchLog.awayShots);
  const xgTotal = Math.max(0.01, matchLog.homeXg + matchLog.awayXg);

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/75 p-4">
      <div className="max-h-[90vh] w-full max-w-2xl space-y-4 overflow-y-auto rounded-2xl border border-[var(--border-subtle)] bg-[var(--bg-surface)] p-6 shadow-2xl">
        <div className="flex items-start justify-between gap-2">
          <div>
            <p className="text-[11px] font-bold uppercase text-[var(--accent-secondary)]">
              Súmula Oficial · {comp?.name ?? "Competição"}
            </p>
            <p className="text-xs text-[var(--text-secondary)]">
              {formatDatePtBr(fixture.matchDate)} · {home?.stadiumName ?? "Estádio"}
            </p>
          </div>
          <button type="button" onClick={onClose} aria-label="Fechar">
            <X className="h-5 w-5 text-[var(--text-secondary)]" />
          </button>
        </div>

        {/* Scoreboard */}
        <div className="flex items-center justify-between gap-3 rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-elevated)]/70 px-5 py-4">
          <div className="flex flex-1 items-center justify-end gap-2 text-right">
            <span className="text-sm font-bold">{home?.name ?? "Mandante"}</span>
            <ClubBadge
              assetKey={home?.assetKey}
              name={home?.name ?? "Casa"}
              primaryColor={home?.primaryColor}
              secondaryColor={home?.secondaryColor}
              size={36}
            />
          </div>
          <div className="text-center">
            <p className="text-2xl font-black text-amber-400">
              {fixture.homeGoals ?? 0} : {fixture.awayGoals ?? 0}
            </p>
            {fixture.penaltyHomeGoals !== null &&
              fixture.penaltyHomeGoals !== undefined &&
              fixture.penaltyAwayGoals !== null &&
              fixture.penaltyAwayGoals !== undefined && (
                <p className="text-[10px] font-bold text-sky-300">
                  Pên.: {fixture.penaltyHomeGoals} x {fixture.penaltyAwayGoals}
                </p>
              )}
          </div>
          <div className="flex flex-1 items-center gap-2">
            <ClubBadge
              assetKey={away?.assetKey}
              name={away?.name ?? "Fora"}
              primaryColor={away?.primaryColor}
              secondaryColor={away?.secondaryColor}
              size={36}
            />
            <span className="text-sm font-bold">{away?.name ?? "Visitante"}</span>
          </div>
        </div>

        {/* Weather & Gate */}
        <div className="flex flex-wrap items-center justify-between gap-2 text-[11px] text-[var(--text-secondary)]">
          <span className="inline-flex items-center gap-1">
            <CloudRain className="h-3.5 w-3.5 text-sky-400" />
            {fixture.weather
              ? `${WEATHER_LABELS_PT[fixture.weather.type]} · ${fixture.weather.temperatureC}°C · Vento ${fixture.weather.windKmh} km/h`
              : "Sem registro climático"}
          </span>
          <span>
            Público: <strong>{matchLog.attendance.toLocaleString("pt-BR")}</strong> · Renda:{" "}
            <strong className="text-[var(--accent-primary)]">{formatMoney(matchLog.gateRevenue)}</strong>
          </span>
        </div>

        {/* Comparative Bars */}
        <div className="space-y-2.5 rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-elevated)]/40 p-3 text-xs">
          <div>
            <div className="mb-1 flex justify-between font-bold">
              <span>{matchLog.homePossession}%</span>
              <span className="font-normal text-[var(--text-secondary)]">Posse de Bola</span>
              <span>{100 - matchLog.homePossession}%</span>
            </div>
            <div className="flex h-2 overflow-hidden rounded-full bg-slate-800">
              <div
                className="bg-[var(--accent-primary)]"
                style={{ width: `${matchLog.homePossession}%` }}
              />
              <div
                className="bg-[var(--accent-secondary)]"
                style={{ width: `${100 - matchLog.homePossession}%` }}
              />
            </div>
          </div>

          <div>
            <div className="mb-1 flex justify-between font-bold">
              <span>{matchLog.homeShots}</span>
              <span className="font-normal text-[var(--text-secondary)]">Finalizações</span>
              <span>{matchLog.awayShots}</span>
            </div>
            <div className="flex h-2 overflow-hidden rounded-full bg-slate-800">
              <div
                className="bg-[var(--accent-primary)]"
                style={{ width: `${(matchLog.homeShots / shotTotal) * 100}%` }}
              />
              <div
                className="bg-[var(--accent-secondary)]"
                style={{ width: `${(matchLog.awayShots / shotTotal) * 100}%` }}
              />
            </div>
          </div>

          <div>
            <div className="mb-1 flex justify-between font-bold">
              <span>{matchLog.homeXg.toFixed(2)}</span>
              <span className="font-normal text-[var(--text-secondary)]">xG Esperado</span>
              <span>{matchLog.awayXg.toFixed(2)}</span>
            </div>
            <div className="flex h-2 overflow-hidden rounded-full bg-slate-800">
              <div
                className="bg-[var(--accent-primary)]"
                style={{ width: `${(matchLog.homeXg / xgTotal) * 100}%` }}
              />
              <div
                className="bg-[var(--accent-secondary)]"
                style={{ width: `${(matchLog.awayXg / xgTotal) * 100}%` }}
              />
            </div>
          </div>
        </div>

        {/* Timeline */}
        <div className="space-y-1.5">
          <h3 className="text-[11px] font-bold uppercase tracking-wider text-[var(--text-secondary)]">
            Linha do Tempo
          </h3>
          {sortedEvents.length === 0 ? (
            <p className="text-xs text-[var(--text-secondary)]">Sem lances registrados.</p>
          ) : (
            <ul className="max-h-48 space-y-1 overflow-y-auto text-xs">
              {sortedEvents.map((e, idx) => (
                <li
                  key={`${e.minute}-${e.type}-${idx}`}
                  className={`rounded-md px-2.5 py-1.5 ${
                    e.type === "goal"
                      ? "bg-emerald-500/20 font-bold text-emerald-200"
                      : e.type === "var_review"
                        ? "bg-fuchsia-500/20 font-bold text-fuchsia-200"
                        : e.type === "var_goal_disallowed"
                          ? "bg-rose-600/25 font-bold text-rose-200"
                          : e.type === "var_penalty_awarded"
                            ? "bg-amber-500/25 font-bold text-amber-200"
                            : e.type === "var_foul_card"
                              ? "bg-orange-500/25 font-semibold text-orange-200"
                              : e.type === "penalty_shootout"
                                ? "bg-sky-500/20 font-bold text-sky-200"
                                : e.type === "red_card"
                                  ? "bg-rose-500/20 text-rose-200"
                                  : e.type === "offside"
                                    ? "bg-orange-500/15 text-orange-200"
                                    : e.type === "substitution"
                                      ? "bg-indigo-500/20 text-indigo-200"
                                      : "bg-[var(--bg-elevated)]/60"
                  }`}
                >
                  <span className="mr-2 font-mono text-[var(--text-secondary)]">{e.minute}&apos;</span>
                  {e.description}
                </li>
              ))}
            </ul>
          )}
        </div>

        {/* Ratings */}
        <div className="space-y-1.5">
          <h3 className="text-[11px] font-bold uppercase tracking-wider text-[var(--text-secondary)]">
            Notas da Partida (1–10)
          </h3>
          <div className="max-h-52 overflow-y-auto rounded-xl border border-[var(--border-subtle)]">
            <table className="w-full text-left text-xs">
              <thead className="sticky top-0 bg-[var(--bg-elevated)] text-[var(--text-secondary)]">
                <tr>
                  <th className="px-3 py-1.5">Pos</th>
                  <th className="px-3 py-1.5">Jogador</th>
                  <th className="px-3 py-1.5">Clube</th>
                  <th className="px-3 py-1.5 text-right">Nota</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[var(--border-subtle)]/50">
                {ratingsList.map((r) => (
                  <tr key={r.playerId}>
                    <td className="px-3 py-1.5 text-[var(--text-secondary)]">{r.pos}</td>
                    <td className="px-3 py-1.5 font-semibold">{r.name}</td>
                    <td className="px-3 py-1.5 text-[var(--text-secondary)]">{r.clubName}</td>
                    <td
                      className={`px-3 py-1.5 text-right font-black ${
                        r.rating >= 7.5
                          ? "text-emerald-400"
                          : r.rating >= 6.0
                            ? "text-amber-300"
                            : "text-rose-400"
                      }`}
                    >
                      {r.rating.toFixed(2)}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      </div>
    </div>
  );
}

