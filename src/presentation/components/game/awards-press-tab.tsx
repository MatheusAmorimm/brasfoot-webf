"use client";

import { useMemo, useState } from "react";
import { Award, CheckCircle2, Lock, Newspaper, Trophy } from "lucide-react";
import type { GameSave } from "@/domain/entities/save";
import { AwardBadgeIcon } from "@/presentation/components/ui/asset-image";
import { CustomSelect } from "@/presentation/components/ui/custom-select";
import { getRefAssetUrl } from "@/presentation/lib/assets-url";
import { formatDatePtBr } from "@/presentation/lib/format";
import { useGameStore } from "@/presentation/stores/game-store";

const AWARD_LABELS_PT: Readonly<Record<string, string>> = {
  ballon_dor: "Bola de Ouro",
  fifa_the_best: "FIFA The Best",
  puskas: "Prêmio Puskás",
  golden_shoe: "Chuteira de Ouro",
  best_coach: "Melhor Técnico",
  league_mvp: "Craque do Campeonato",
  top_scorer: "Artilheiro",
  top_assister: "Garçom",
  golden_glove: "Luva de Ouro",
  breakthrough_u21: "Revelação Sub-21",
  tots: "Time da Temporada (TOTS)",
  totw: "Seleção da Semana (TOTW)",
  potm: "Jogador do Mês (POTM)",
  team_of_month: "Time do Mês",
};

const GLOBAL_TYPES = new Set([
  "ballon_dor",
  "fifa_the_best",
  "puskas",
  "golden_shoe",
  "best_coach",
]);

export function AwardsPressTab({ save }: { readonly save: GameSave }) {
  const unlockedAchievements = useGameStore((s) => s.unlockedAchievements);
  const gameView = useGameStore((s) => s.gameView);
  const rankings = gameView?.brasfootRankings ?? null;
  const [newsFilter, setNewsFilter] = useState("ALL");

  const globalAwards = useMemo(
    () => [...save.world.awards].filter((a) => GLOBAL_TYPES.has(a.awardType)).reverse().slice(0, 20),
    [save.world.awards],
  );
  const leagueAwards = useMemo(
    () => [...save.world.awards].filter((a) => !GLOBAL_TYPES.has(a.awardType)).reverse().slice(0, 24),
    [save.world.awards],
  );
  const filteredNews = useMemo(
    () =>
      [...save.world.news]
        .reverse()
        .filter((n) => newsFilter === "ALL" || n.category === newsFilter)
        .slice(0, 30),
    [save.world.news, newsFilter],
  );

  const unlockedCount = unlockedAchievements.filter((a) => a.unlockedAt !== null).length;

  const clubTrophies = useMemo(() => {
    if (!save.userClubId) return [];
    const leagueById = new Map(save.world.leagues.map((l) => [l.id, l]));
    const regionById = new Map(save.world.regions.map((r) => [r.id, r]));
    return save.world.seasons
      .filter((s) => s.status === "completed" && s.championClubId === save.userClubId)
      .map((s) => {
        const league = leagueById.get(s.leagueId);
        const region = league ? regionById.get(league.regionId) : undefined;
        return {
          seasonId: s.id,
          label: s.label,
          competitionName: league?.name ?? "Competição Oficial",
          countryCode: region?.countryCode ?? "BRA",
        };
      });
  }, [save.world.seasons, save.world.leagues, save.world.regions, save.userClubId]);

  return (
    <div className="space-y-5">
      <div className="relative overflow-hidden rounded-2xl border border-white/10 px-6 py-5 shadow-lg">
        <div
          className="pointer-events-none absolute inset-0 bg-cover bg-center opacity-35"
          style={{ backgroundImage: "url('/assets/backgrounds/trophy-tunnel.jpg')" }}
        />
        <div className="pointer-events-none absolute inset-0 bg-gradient-to-r from-slate-950/90 via-slate-950/60 to-transparent" />
        <div className="relative z-10">
          <p className="text-[11px] font-bold uppercase tracking-widest text-amber-400">Galeria Oficial</p>
          <h2 className="text-xl font-black text-white">Troféus, Prêmios &amp; Imprensa</h2>
        </div>
      </div>

      {/* Club Trophy Room */}
      <section className="space-y-3 rounded-2xl border border-[var(--border-subtle)] bg-[var(--bg-surface)] p-5 shadow">
        <div className="flex items-center justify-between">
          <div className="flex items-center gap-2">
            <Trophy className="h-4 w-4 text-amber-400" />
            <h2 className="text-sm font-bold">Sala de Troféus do Clube ({clubTrophies.length})</h2>
          </div>
        </div>
        {clubTrophies.length === 0 ? (
          <p className="rounded-xl border border-dashed border-[var(--border-subtle)] py-6 text-center text-xs text-[var(--text-secondary)]">
            Sua sala de troféus ainda espera a primeira taça. Bora levantar uma!
          </p>
        ) : (
          <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
            {clubTrophies.map((t) => (
              <div
                key={t.seasonId}
                className="flex flex-col items-center gap-2 rounded-xl border border-amber-500/30 bg-amber-500/10 p-4 text-center text-xs"
              >
                {/* eslint-disable-next-line @next/next/no-img-element */}
                <img
                  src={getRefAssetUrl(`trofeus/tr_copa_${t.countryCode}.png`)}
                  alt={t.competitionName}
                  onError={(e) => {
                    e.currentTarget.src = getRefAssetUrl("trofeus/tr_copa.png");
                  }}
                  className="h-14 w-14 object-contain"
                />
                <p className="font-bold text-amber-200">{t.competitionName}</p>
                <p className="text-[10px] text-[var(--text-secondary)]">Temporada {t.label}</p>
              </div>
            ))}
          </div>
        )}
      </section>

      {/* Rankings Clássicos do Brasfoot (Manual p. 7–8) */}
      {rankings && (
        <section className="grid gap-4 lg:grid-cols-2">
          <div className="space-y-3 rounded-2xl border border-[var(--border-subtle)] bg-[var(--bg-surface)] p-5 shadow">
            <div className="flex items-center justify-between">
              <div>
                <h2 className="text-sm font-bold">Ranking de Técnicos</h2>
                <p className="text-[11px] text-[var(--text-secondary)]">
                  Sua posição: #{rankings.managerRanking.rankingPosition} ·{" "}
                  <strong>{rankings.managerRanking.points} pts</strong> ({rankings.managerRanking.titles} título(s))
                </p>
              </div>
              <span className="rounded-lg bg-[var(--accent-primary)]/15 px-2.5 py-1 text-[10px] font-black text-[var(--accent-primary)]">
                {rankings.managerRanking.matchesWon}V · {rankings.managerRanking.matchesDrawn}E · {rankings.managerRanking.matchesLost}D
              </span>
            </div>
            <div className="max-h-56 overflow-y-auto text-xs">
              <table className="w-full text-left">
                <thead className="border-b border-[var(--border-subtle)] text-[10px] text-[var(--text-secondary)]">
                  <tr>
                    <th className="py-1.5">#</th>
                    <th className="py-1.5">Técnico</th>
                    <th className="py-1.5">Clube</th>
                    <th className="py-1.5 text-center">Títulos</th>
                    <th className="py-1.5 text-right">Pts</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-[var(--border-subtle)]/40">
                  {rankings.managerRanking.topManagers.map((m, idx) => (
                    <tr
                      key={`${m.name}-${m.clubName}-${idx}`}
                      className={m.isUser ? "bg-[var(--accent-primary)]/12 font-bold text-[var(--accent-primary)]" : ""}
                    >
                      <td className="py-1.5 font-mono">{idx + 1}</td>
                      <td className="py-1.5">{m.name}</td>
                      <td className="py-1.5 truncate text-[var(--text-secondary)]">{m.clubName}</td>
                      <td className="py-1.5 text-center">{m.titles}</td>
                      <td className="py-1.5 text-right font-mono font-bold">{m.points}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </div>

          <div className="space-y-3 rounded-2xl border border-[var(--border-subtle)] bg-[var(--bg-surface)] p-5 shadow">
            <div>
              <h2 className="text-sm font-bold">Ranking de Clubes (Pontos &amp; Títulos)</h2>
              <p className="text-[11px] text-[var(--text-secondary)]">
                Pontos acumulados em todas as competições e peso de títulos.
              </p>
            </div>
            <div className="max-h-56 overflow-y-auto text-xs">
              <table className="w-full text-left">
                <thead className="border-b border-[var(--border-subtle)] text-[10px] text-[var(--text-secondary)]">
                  <tr>
                    <th className="py-1.5">#</th>
                    <th className="py-1.5">Clube</th>
                    <th className="py-1.5 text-center">J</th>
                    <th className="py-1.5 text-center">SG</th>
                    <th className="py-1.5 text-right">Pts</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-[var(--border-subtle)]/40">
                  {rankings.clubRankings.byPoints.map((c, idx) => (
                    <tr
                      key={c.clubId}
                      className={c.clubId === save.userClubId ? "bg-[var(--accent-primary)]/12 font-bold text-[var(--accent-primary)]" : ""}
                    >
                      <td className="py-1.5 font-mono">{idx + 1}</td>
                      <td className="py-1.5">{c.clubName}</td>
                      <td className="py-1.5 text-center">{c.played}</td>
                      <td className="py-1.5 text-center">{c.goalDifference}</td>
                      <td className="py-1.5 text-right font-mono font-bold">{c.points}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </div>
        </section>
      )}

      <div className="grid gap-5 lg:grid-cols-2">
        {/* Global Awards */}
        <section className="space-y-3 rounded-2xl border border-[var(--border-subtle)] bg-[var(--bg-surface)] p-5 shadow">
          <div className="flex items-center gap-2">
            <Trophy className="h-4 w-4 text-amber-400" />
            <h2 className="text-sm font-bold">Prêmios Globais (Bola de Ouro &amp; FIFA)</h2>
          </div>
          {globalAwards.length === 0 ? (
            <p className="py-6 text-center text-xs text-[var(--text-secondary)]">
              Os prêmios globais são entregues ao final de cada temporada.
            </p>
          ) : (
            <div className="space-y-2">
              {globalAwards.map((a) => (
                <div
                  key={a.id}
                  className="flex items-center justify-between gap-2 rounded-xl border border-amber-500/25 bg-amber-500/10 p-3 text-xs"
                >
                  <div className="flex items-center gap-2.5">
                    <AwardBadgeIcon awardType={a.awardType} size={30} />
                    <div>
                      <p className="font-bold text-amber-300">{AWARD_LABELS_PT[a.awardType] ?? a.awardType}</p>
                      <p className="text-[var(--text-primary)]">{a.winnerName}</p>
                    </div>
                  </div>
                  <div className="text-right text-[10px] text-[var(--text-secondary)]">
                    <p>{a.periodLabel}</p>
                    {a.metricValue !== undefined && <p className="font-bold text-amber-200">{a.metricValue}</p>}
                  </div>
                </div>
              ))}
            </div>
          )}
        </section>

        {/* League & Periodic Awards */}
        <section className="space-y-3 rounded-2xl border border-[var(--border-subtle)] bg-[var(--bg-surface)] p-5 shadow">
          <div className="flex items-center gap-2">
            <Award className="h-4 w-4 text-[var(--accent-primary)]" />
            <h2 className="text-sm font-bold">Premiações da Liga, TOTW &amp; POTM</h2>
          </div>
          {leagueAwards.length === 0 ? (
            <p className="py-6 text-center text-xs text-[var(--text-secondary)]">
              Jogue rodadas para gerar Seleções da Semana (TOTW) e Jogador do Mês (POTM).
            </p>
          ) : (
            <div className="max-h-72 space-y-1.5 overflow-y-auto pr-1 text-xs">
              {leagueAwards.map((a) => (
                <div
                  key={a.id}
                  className="flex items-center justify-between rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-elevated)]/60 px-3 py-2"
                >
                  <div className="min-w-0">
                    <span className="font-semibold text-[var(--accent-secondary)]">
                      {AWARD_LABELS_PT[a.awardType] ?? a.awardType}:
                    </span>{" "}
                    <span className="font-bold">{a.winnerName}</span>
                  </div>
                  <span className="shrink-0 text-[10px] text-[var(--text-secondary)]">{a.periodLabel}</span>
                </div>
              ))}
            </div>
          )}
        </section>
      </div>

      {/* Achievements */}
      <section className="space-y-3 rounded-2xl border border-[var(--border-subtle)] bg-[var(--bg-surface)] p-5 shadow">
        <div className="flex items-center justify-between">
          <h2 className="text-sm font-bold">
            Conquistas Globais ({unlockedCount}/{unlockedAchievements.length})
          </h2>
          <div className="h-2 w-32 overflow-hidden rounded-full bg-[var(--bg-elevated)]">
            <div
              className="h-full bg-[var(--accent-primary)]"
              style={{
                width: `${
                  unlockedAchievements.length > 0
                    ? Math.round((unlockedCount / unlockedAchievements.length) * 100)
                    : 0
                }%`,
              }}
            />
          </div>
        </div>
        <div className="grid gap-2 sm:grid-cols-2 lg:grid-cols-3">
          {unlockedAchievements.map((a) => {
            const done = a.unlockedAt !== null;
            return (
              <div
                key={a.key}
                className={`flex items-start gap-2.5 rounded-xl border p-3 text-xs ${
                  done
                    ? "border-emerald-500/40 bg-emerald-500/10"
                    : "border-[var(--border-subtle)] bg-[var(--bg-elevated)]/40 opacity-75"
                }`}
              >
                {done ? (
                  <CheckCircle2 className="mt-0.5 h-4 w-4 shrink-0 text-emerald-400" />
                ) : (
                  <Lock className="mt-0.5 h-4 w-4 shrink-0 text-[var(--text-secondary)]" />
                )}
                <div>
                  <p className="font-bold">{a.title}</p>
                  <p className="text-[11px] text-[var(--text-secondary)]">{a.description}</p>
                  {done && a.unlockedAt && (
                    <p className="mt-0.5 text-[10px] text-emerald-400">
                      Desbloqueada em {formatDatePtBr(a.unlockedAt)}
                    </p>
                  )}
                </div>
              </div>
            );
          })}
        </div>
      </section>

      {/* Press Headlines */}
      <section className="space-y-3 rounded-2xl border border-[var(--border-subtle)] bg-[var(--bg-surface)] p-5 shadow">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div className="flex items-center gap-2">
            <Newspaper className="h-4 w-4 text-[var(--accent-secondary)]" />
            <h2 className="text-sm font-bold">Imprensa Dinâmica</h2>
          </div>
          <CustomSelect
            value={newsFilter}
            onChange={setNewsFilter}
            className="w-52"
            options={[
              { value: "ALL", label: "Todas as categorias" },
              { value: "award", label: "Premiações" },
              { value: "transfer", label: "Transferências" },
              { value: "transferban", label: "Transferban / FFP" },
              { value: "extreme_weather", label: "Clima Extremo" },
              { value: "season_transition", label: "Temporada" },
            ]}
          />
        </div>

        <div className="max-h-72 space-y-2 overflow-y-auto pr-1 text-xs">
          {filteredNews.map((n) => (
            <div key={n.id} className="rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-elevated)]/60 p-3">
              <div className="flex items-center justify-between gap-2">
                <strong className="text-[var(--text-primary)]">{n.title}</strong>
                <span className="shrink-0 text-[10px] text-[var(--text-secondary)]">
                  {formatDatePtBr(n.publishedDate)}
                </span>
              </div>
              <p className="mt-1 text-[11px] text-[var(--text-secondary)]">{n.body}</p>
            </div>
          ))}
        </div>
      </section>
    </div>
  );
}

