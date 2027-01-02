"use client";

import { useMemo, useState } from "react";
import { Award, CheckCircle2, Lock, MessageSquareQuote, Mic, Newspaper, Trophy } from "lucide-react";
import type { PressInterviewTone } from "@/domain/entities/press-interview";
import type { GameSave } from "@/domain/entities/save";
import { ClubBadge } from "@/presentation/components/club-badge";
import { AwardBadgeIcon } from "@/presentation/components/ui/asset-image";
import { CustomSelect } from "@/presentation/components/ui/custom-select";
import { getRefAssetUrl } from "@/presentation/lib/assets-url";
import { formatDatePtBr } from "@/presentation/lib/format";
import {
  FALLBACK_PRESS_IMAGE,
  getInterviewImageUrl,
  getNewsImageUrl,
} from "@/presentation/lib/press-media";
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

const NEWS_CATEGORY_LABELS_PT: Readonly<Record<string, string>> = {
  match_result: "Resultado",
  press_interview: "Entrevista",
  award: "Premiação",
  transfer: "Transferência",
  crisis: "Crise",
  transferban: "Transferban / FFP",
  extreme_weather: "Clima Extremo",
  season_transition: "Temporada",
};

const TONE_META_PT: Readonly<
  Record<PressInterviewTone, { readonly label: string; readonly className: string }>
> = {
  ambitious: {
    label: "Ambicioso",
    className: "border-amber-500/40 bg-amber-500/15 text-amber-300",
  },
  protective: {
    label: "Protetor",
    className: "border-emerald-500/40 bg-emerald-500/15 text-emerald-300",
  },
  demanding: {
    label: "Cobrança",
    className: "border-rose-500/40 bg-rose-500/15 text-rose-300",
  },
  humble: {
    label: "Pé no chão",
    className: "border-sky-500/40 bg-sky-500/15 text-sky-300",
  },
  diplomatic: {
    label: "Diplomático",
    className: "border-indigo-500/40 bg-indigo-500/15 text-indigo-300",
  },
};

function deltaBadgeClass(delta: number): string {
  if (delta > 0) return "bg-emerald-500/15 text-emerald-300 border-emerald-500/35";
  if (delta < 0) return "bg-rose-500/15 text-rose-300 border-rose-500/35";
  return "bg-[var(--bg-surface)] text-[var(--text-secondary)] border-[var(--border-subtle)]";
}

function formatDelta(value: number): string {
  return value > 0 ? `+${value}` : String(value);
}

function gaugeBarClass(value: number): string {
  if (value >= 65) return "bg-emerald-400";
  if (value >= 40) return "bg-amber-400";
  return "bg-rose-400";
}

export function AwardsPressTab({ save }: { readonly save: GameSave }) {
  const unlockedAchievements = useGameStore((s) => s.unlockedAchievements);
  const gameView = useGameStore((s) => s.gameView);
  const answerPressInterview = useGameStore((s) => s.answerPressInterview);
  const rankings = gameView?.brasfootRankings ?? null;
  const [newsFilter, setNewsFilter] = useState("ALL");
  const [submittingId, setSubmittingId] = useState<string | null>(null);

  const fanConfidence = gameView?.fanConfidence ?? save.fanConfidence ?? 65;
  const boardConfidence = gameView?.board.confidence ?? save.boardConfidence;
  const avgSquadMorale = gameView?.avgSquadMorale ?? 75;

  const clubById = useMemo(
    () => new Map(save.world.clubs.map((c) => [c.id, c])),
    [save.world.clubs],
  );
  const userClub = save.userClubId ? clubById.get(save.userClubId) : undefined;

  const pendingInterviews = useMemo(
    () =>
      [...(save.world.pressInterviews ?? [])]
        .filter((i) => i.status === "pending")
        .reverse(),
    [save.world.pressInterviews],
  );
  const answeredInterviews = useMemo(
    () =>
      [...(save.world.pressInterviews ?? [])]
        .filter((i) => i.status === "answered")
        .reverse()
        .slice(0, 8),
    [save.world.pressInterviews],
  );

  const handleAnswer = async (interviewId: string, optionId: string) => {
    if (submittingId) return;
    setSubmittingId(interviewId);
    try {
      await answerPressInterview(interviewId, optionId);
    } finally {
      setSubmittingId(null);
    }
  };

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
        <div className="relative z-10 flex flex-wrap items-center justify-between gap-3">
          <div>
            <p className="text-[11px] font-bold uppercase tracking-widest text-amber-400">Galeria Oficial</p>
            <h2 className="text-xl font-black text-white">Troféus, Prêmios &amp; Imprensa</h2>
          </div>
          {pendingInterviews.length > 0 && (
            <span className="inline-flex items-center gap-1.5 rounded-full border border-amber-400/50 bg-amber-500/20 px-3 py-1 text-xs font-bold text-amber-200">
              <Mic className="h-3.5 w-3.5" />
              {pendingInterviews.length} coletiva(s) pendente(s)
            </span>
          )}
        </div>
      </div>

      {/* Coletiva de Imprensa (Entrevistas com o Treinador) */}
      <section className="overflow-hidden rounded-2xl border border-[var(--border-subtle)] bg-[var(--bg-surface)] shadow">
        <div className="relative overflow-hidden border-b border-[var(--border-subtle)] px-5 py-4">
          <div
            className="pointer-events-none absolute inset-0 bg-cover bg-center opacity-40"
            style={{ backgroundImage: "url('/assets/press/press-conference.jpg')" }}
          />
          <div className="pointer-events-none absolute inset-0 bg-gradient-to-r from-slate-950/92 via-slate-950/75 to-slate-950/55" />
          <div className="relative z-10 flex flex-wrap items-center justify-between gap-3">
            <div className="flex items-center gap-3">
              {userClub && (
                <ClubBadge
                  assetKey={userClub.assetKey}
                  name={userClub.name}
                  primaryColor={userClub.primaryColor}
                  secondaryColor={userClub.secondaryColor}
                  size={36}
                />
              )}
              <div>
                <div className="flex items-center gap-2">
                  <Mic className="h-4 w-4 text-[var(--accent-primary)]" />
                  <h2 className="text-sm font-bold text-white">
                    Coletiva de Imprensa — Entrevistas com o Treinador
                  </h2>
                </div>
                <p className="text-[11px] text-slate-300">
                  Suas respostas alteram torcida, diretoria e moral do elenco
                </p>
              </div>
            </div>
          </div>
        </div>

        <div className="space-y-4 p-5">

        {/* Live Climate Gauges */}
        <div className="grid gap-3 sm:grid-cols-3">
          {[
            { label: "Confiança da Torcida", value: fanConfidence },
            { label: "Confiança da Diretoria", value: boardConfidence },
            { label: "Moral Média do Elenco", value: avgSquadMorale },
          ].map((g) => (
            <div
              key={g.label}
              className="space-y-1.5 rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-elevated)]/65 p-3"
            >
              <div className="flex items-center justify-between text-xs">
                <span className="text-[var(--text-secondary)]">{g.label}</span>
                <strong className="font-mono text-[var(--text-primary)]">{g.value}%</strong>
              </div>
              <div className="h-2 w-full overflow-hidden rounded-full bg-[var(--bg-surface)]">
                <div
                  className={`h-full transition-all ${gaugeBarClass(g.value)}`}
                  style={{ width: `${g.value}%` }}
                />
              </div>
            </div>
          ))}
        </div>

        {/* Pending Interviews */}
        {pendingInterviews.length === 0 ? (
          <p className="rounded-xl border border-dashed border-[var(--border-subtle)] py-5 text-center text-xs text-[var(--text-secondary)]">
            Nenhuma coletiva pendente agora. Jogue a próxima rodada para novas perguntas da imprensa.
          </p>
        ) : (
          <div className="space-y-3">
            {pendingInterviews.map((interview) => {
              const busy = submittingId === interview.id;
              return (
                <div
                  key={interview.id}
                  className="overflow-hidden rounded-xl border border-[var(--accent-primary)]/40 bg-[var(--bg-elevated)]/80"
                >
                  <div className="relative h-28 w-full overflow-hidden sm:h-32">
                    {/* eslint-disable-next-line @next/next/no-img-element */}
                    <img
                      src={getInterviewImageUrl(interview.trigger)}
                      alt={interview.contextLabel}
                      onError={(e) => {
                        e.currentTarget.src = FALLBACK_PRESS_IMAGE;
                      }}
                      className="h-full w-full object-cover"
                    />
                    <div className="pointer-events-none absolute inset-0 bg-gradient-to-t from-slate-950/95 via-slate-950/45 to-slate-950/20" />
                    <div className="absolute inset-x-0 bottom-0 flex items-end justify-between gap-2 p-3">
                      <div className="flex flex-wrap items-center gap-2 text-[11px]">
                        <span className="rounded-full border border-[var(--accent-primary)]/55 bg-slate-950/80 px-2.5 py-0.5 text-[10px] font-bold text-[var(--accent-primary)] backdrop-blur-sm">
                          {interview.contextLabel}
                        </span>
                        <span className="font-semibold text-white drop-shadow">
                          {interview.outlet}
                        </span>
                        <span className="text-slate-300 drop-shadow">· {interview.journalist}</span>
                      </div>
                      <div className="flex items-center gap-2">
                        <span className="hidden text-[10px] font-medium text-slate-200 drop-shadow sm:inline">
                          {formatDatePtBr(interview.createdDate)}
                        </span>
                        {userClub && (
                          <ClubBadge
                            assetKey={userClub.assetKey}
                            name={userClub.name}
                            primaryColor={userClub.primaryColor}
                            secondaryColor={userClub.secondaryColor}
                            size={28}
                          />
                        )}
                      </div>
                    </div>
                  </div>

                  <div className="space-y-3 p-4">
                  <p className="flex items-start gap-2 text-sm font-bold leading-snug text-[var(--text-primary)]">
                    <MessageSquareQuote className="mt-0.5 h-4 w-4 shrink-0 text-[var(--accent-secondary)]" />
                    <span>“{interview.question}”</span>
                  </p>

                  <div className="grid gap-2 lg:grid-cols-3">
                    {interview.options.map((opt) => {
                      const tone = TONE_META_PT[opt.tone];
                      return (
                        <button
                          key={opt.id}
                          type="button"
                          disabled={busy}
                          onClick={() => void handleAnswer(interview.id, opt.id)}
                          className="flex flex-col items-start gap-2 rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-surface)] p-3 text-left transition hover:border-[var(--accent-primary)] hover:bg-[var(--bg-surface)]/90 disabled:opacity-50"
                        >
                          <div className="flex w-full items-center justify-between gap-2">
                            <span
                              className={`rounded-full border px-2 py-0.5 text-[10px] font-bold ${tone.className}`}
                            >
                              {tone.label}
                            </span>
                            <span className="text-[10px] font-bold text-[var(--accent-primary)]">
                              {opt.label}
                            </span>
                          </div>
                          <p className="text-[11px] leading-relaxed text-[var(--text-secondary)]">
                            “{opt.quote}”
                          </p>
                        </button>
                      );
                    })}
                  </div>
                  </div>
                </div>
              );
            })}
          </div>
        )}

        {/* Recent Answered Interviews */}
        {answeredInterviews.length > 0 && (
          <div className="space-y-2 border-t border-[var(--border-subtle)] pt-3">
            <h3 className="text-[11px] font-bold uppercase tracking-wider text-[var(--text-secondary)]">
              Últimas coletivas respondidas
            </h3>
            <div className="max-h-52 space-y-2 overflow-y-auto pr-1">
              {answeredInterviews.map((item) => {
                const chosen = item.options.find((o) => o.id === item.chosenOptionId);
                const impact = item.appliedImpact ?? chosen?.impact;
                return (
                  <div
                    key={item.id}
                    className="flex items-center gap-3 rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-elevated)]/45 p-2.5 text-xs"
                  >
                    <div className="relative h-14 w-20 shrink-0 overflow-hidden rounded-lg border border-white/10">
                      {/* eslint-disable-next-line @next/next/no-img-element */}
                      <img
                        src={getInterviewImageUrl(item.trigger)}
                        alt={item.contextLabel}
                        onError={(e) => {
                          e.currentTarget.src = FALLBACK_PRESS_IMAGE;
                        }}
                        className="h-full w-full object-cover"
                      />
                      <div className="pointer-events-none absolute inset-0 bg-gradient-to-t from-slate-950/60 to-transparent" />
                    </div>
                    <div className="min-w-0 flex-1 space-y-1">
                      <div className="flex flex-wrap items-center justify-between gap-2">
                        <strong className="truncate text-[11px] text-[var(--text-primary)]">
                          {item.contextLabel} · {item.outlet}
                        </strong>
                        <span className="shrink-0 text-[10px] text-[var(--text-secondary)]">
                          {formatDatePtBr(item.answeredDate ?? item.createdDate)}
                        </span>
                      </div>
                      {chosen && (
                        <p className="truncate text-[11px] italic text-[var(--text-secondary)]">
                          “{chosen.quote}”
                        </p>
                      )}
                      {impact && (
                        <div className="flex flex-wrap gap-1.5 pt-0.5 text-[10px] font-bold">
                          <span
                            className={`rounded-full border px-2 py-0.5 ${deltaBadgeClass(impact.fanConfidenceDelta)}`}
                          >
                            Torcida {formatDelta(impact.fanConfidenceDelta)}
                          </span>
                          <span
                            className={`rounded-full border px-2 py-0.5 ${deltaBadgeClass(impact.boardConfidenceDelta)}`}
                          >
                            Diretoria {formatDelta(impact.boardConfidenceDelta)}
                          </span>
                          <span
                            className={`rounded-full border px-2 py-0.5 ${deltaBadgeClass(impact.squadMoraleDelta)}`}
                          >
                            Moral {formatDelta(impact.squadMoraleDelta)}
                          </span>
                        </div>
                      )}
                    </div>
                  </div>
                );
              })}
            </div>
          </div>
        )}
        </div>
      </section>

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
              { value: "press_interview", label: "Entrevistas" },
              { value: "match_result", label: "Resultados" },
              { value: "award", label: "Premiações" },
              { value: "transfer", label: "Transferências" },
              { value: "transferban", label: "Transferban / FFP" },
              { value: "extreme_weather", label: "Clima Extremo" },
              { value: "season_transition", label: "Temporada" },
            ]}
          />
        </div>

        <div className="max-h-96 space-y-2.5 overflow-y-auto pr-1 text-xs">
          {filteredNews.map((n) => {
            const relatedClub = n.relatedClubId ? clubById.get(n.relatedClubId) : undefined;
            return (
              <div
                key={n.id}
                className="flex flex-col gap-3 overflow-hidden rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-elevated)]/60 p-2.5 sm:flex-row sm:items-center"
              >
                <div className="relative h-24 w-full shrink-0 overflow-hidden rounded-lg border border-white/10 sm:h-20 sm:w-32">
                  {/* eslint-disable-next-line @next/next/no-img-element */}
                  <img
                    src={getNewsImageUrl(n.category)}
                    alt={n.title}
                    onError={(e) => {
                      e.currentTarget.src = FALLBACK_PRESS_IMAGE;
                    }}
                    className="h-full w-full object-cover"
                  />
                  <div className="pointer-events-none absolute inset-0 bg-gradient-to-t from-slate-950/70 via-transparent to-transparent" />
                  {relatedClub && (
                    <div className="absolute bottom-1.5 right-1.5 drop-shadow">
                      <ClubBadge
                        assetKey={relatedClub.assetKey}
                        name={relatedClub.name}
                        primaryColor={relatedClub.primaryColor}
                        secondaryColor={relatedClub.secondaryColor}
                        size={24}
                      />
                    </div>
                  )}
                </div>
                <div className="min-w-0 flex-1 space-y-1">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <div className="flex min-w-0 items-center gap-2">
                      <span className="shrink-0 rounded-full border border-[var(--border-subtle)] bg-[var(--bg-surface)] px-2 py-0.5 text-[9px] font-bold uppercase tracking-wider text-[var(--accent-secondary)]">
                        {NEWS_CATEGORY_LABELS_PT[n.category] ?? n.category}
                      </span>
                      <strong className="truncate text-[var(--text-primary)]">{n.title}</strong>
                    </div>
                    <span className="shrink-0 text-[10px] text-[var(--text-secondary)]">
                      {formatDatePtBr(n.publishedDate)}
                    </span>
                  </div>
                  <p className="text-[11px] leading-relaxed text-[var(--text-secondary)]">{n.body}</p>
                </div>
              </div>
            );
          })}
        </div>
      </section>
    </div>
  );
}

