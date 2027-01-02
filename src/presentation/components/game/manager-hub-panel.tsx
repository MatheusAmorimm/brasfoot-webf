"use client";

import { useMemo, useState } from "react";
import {
  AlertTriangle,
  ArrowRight,
  Calendar,
  CheckCircle2,
  ClipboardList,
  FileSignature,
  HeartPulse,
  Mail,
  Mic,
  ShieldAlert,
  Sparkles,
  Wrench,
} from "lucide-react";
import type { PressInterviewTone } from "@/domain/entities/press-interview";
import type { GameSave } from "@/domain/entities/save";
import { formatDatePtBr } from "@/presentation/lib/format";
import { FALLBACK_PRESS_IMAGE, getInterviewImageUrl } from "@/presentation/lib/press-media";
import { useGameStore, type GameTab } from "@/presentation/stores/game-store";

interface ManagerHubPanelProps {
  readonly save: GameSave;
  readonly onPlayNextMatch: () => void;
}

type TaskPriority = "urgent" | "attention" | "routine";

interface ManagerTask {
  readonly id: string;
  readonly priority: TaskPriority;
  readonly title: string;
  readonly subtitle: string;
  readonly actionLabel: string;
  readonly icon: typeof Mail;
  readonly onClick: () => void;
}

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

function priorityDotClass(priority: TaskPriority): string {
  if (priority === "urgent") return "bg-rose-500 shadow-[0_0_8px_rgba(244,63,94,0.65)]";
  if (priority === "attention") return "bg-amber-400";
  return "bg-emerald-400";
}

function priorityBorderClass(priority: TaskPriority): string {
  if (priority === "urgent") return "border-rose-500/40 bg-rose-500/10 hover:border-rose-400/70";
  if (priority === "attention") {
    return "border-amber-500/35 bg-amber-500/8 hover:border-amber-400/70";
  }
  return "border-[var(--border-subtle)] bg-[var(--bg-elevated)]/60 hover:border-[var(--accent-primary)]/60";
}

function gaugeBarClass(value: number): string {
  if (value >= 65) return "bg-emerald-400";
  if (value >= 40) return "bg-amber-400";
  return "bg-rose-400";
}

function daysBetweenIso(fromIso: string, toIso: string): number {
  const fromMs = Date.parse(`${fromIso}T00:00:00Z`);
  const toMs = Date.parse(`${toIso}T00:00:00Z`);
  if (Number.isNaN(fromMs) || Number.isNaN(toMs)) return 999;
  return Math.round((toMs - fromMs) / 86_400_000);
}

export function ManagerHubPanel({ save, onPlayNextMatch }: ManagerHubPanelProps) {
  const gameView = useGameStore((s) => s.gameView);
  const setActiveTab = useGameStore((s) => s.setActiveTab);
  const answerPressInterview = useGameStore((s) => s.answerPressInterview);
  const [submittingId, setSubmittingId] = useState<string | null>(null);

  const userClub = save.world.clubs.find((c) => c.id === save.userClubId);
  const fanConfidence = gameView?.fanConfidence ?? save.fanConfidence ?? 65;
  const boardConfidence = gameView?.board.confidence ?? save.boardConfidence;
  const avgSquadMorale = gameView?.avgSquadMorale ?? 75;

  const pendingInterviews = useMemo(
    () =>
      [...(save.world.pressInterviews ?? [])]
        .filter((i) => i.status === "pending")
        .reverse(),
    [save.world.pressInterviews],
  );
  const latestAnswered = useMemo(
    () =>
      [...(save.world.pressInterviews ?? [])]
        .filter((i) => i.status === "answered")
        .reverse()[0] ?? null,
    [save.world.pressInterviews],
  );

  const activeInterview = pendingInterviews[0] ?? null;

  const tasks = useMemo<ManagerTask[]>(() => {
    const list: ManagerTask[] = [];
    const goTab = (tab: GameTab) => () => setActiveTab(tab);

    if (pendingInterviews.length > 0) {
      list.push({
        id: "interviews",
        priority: "urgent",
        title:
          pendingInterviews.length === 1
            ? "Coletiva de imprensa aguardando resposta"
            : `${pendingInterviews.length} coletivas de imprensa pendentes`,
        subtitle: "Suas falas afetam torcida, diretoria e moral.",
        actionLabel: "Imprensa",
        icon: Mic,
        onClick: goTab("awards"),
      });
    }

    if (userClub) {
      const starterIds = new Set(userClub.tactics.starterIds);
      const seniorPlayers = save.world.players.filter(
        (p) => p.clubId === userClub.id && !p.isYouth,
      );
      const starters = seniorPlayers.filter((p) => starterIds.has(p.id));

      const unavailableStarters = starters.filter(
        (p) =>
          (p.injuredUntil !== null && p.injuredUntil > save.currentDate) ||
          p.suspendedMatches > 0,
      );
      if (unavailableStarters.length > 0) {
        list.push({
          id: "unavailable-starters",
          priority: "urgent",
          title: `${unavailableStarters.length} titular(es) indisponível(is)`,
          subtitle: unavailableStarters
            .slice(0, 2)
            .map((p) => p.name)
            .join(", "),
          actionLabel: "Escalar",
          icon: ShieldAlert,
          onClick: goTab("squad"),
        });
      }

      const unreadEmails =
        gameView?.unreadInboxCount ?? (save.world.inbox ?? []).filter((m) => !m.read).length;
      if (unreadEmails > 0) {
        list.push({
          id: "unread-emails",
          priority: "attention",
          title: `${unreadEmails} e-mail(s) não lido(s)`,
          subtitle: "Propostas, patrocínios e comunicados.",
          actionLabel: "Abrir",
          icon: Mail,
          onClick: goTab("inbox"),
        });
      }

      const tiredStarters = starters.filter(
        (p) =>
          !(p.injuredUntil !== null && p.injuredUntil > save.currentDate) &&
          p.suspendedMatches === 0 &&
          p.stamina < 60,
      );
      if (tiredStarters.length > 0) {
        list.push({
          id: "tired-starters",
          priority: "attention",
          title: `${tiredStarters.length} titular(es) com desgaste físico (<60%)`,
          subtitle: "Considere poupar para evitar lesões.",
          actionLabel: "Elenco",
          icon: HeartPulse,
          onClick: goTab("squad"),
        });
      }

      const expiringContracts = seniorPlayers.filter(
        (p) => daysBetweenIso(save.currentDate, p.contractEndDate) <= 180,
      );
      if (expiringContracts.length > 0) {
        list.push({
          id: "expiring-contracts",
          priority: "attention",
          title: `${expiringContracts.length} contrato(s) vencendo em breve`,
          subtitle: "Renove para não perder atletas de graça.",
          actionLabel: "Renovar",
          icon: FileSignature,
          onClick: goTab("squad"),
        });
      }

      if (save.gameMode === "realistic") {
        if (userClub.pitchCondition < 75) {
          list.push({
            id: "pitch-condition",
            priority: "attention",
            title: `Gramado desgastado (${userClub.pitchCondition}%)`,
            subtitle: "Aumenta risco de lesões em casa.",
            actionLabel: "Cuidar",
            icon: Wrench,
            onClick: goTab("finances"),
          });
        }

        const activeSponsors = save.world.sponsorships.filter(
          (sp) => sp.clubId === userClub.id && sp.active,
        ).length;
        if (activeSponsors < 5) {
          list.push({
            id: "sponsor-slots",
            priority: "routine",
            title: `${5 - activeSponsors} vaga(s) de patrocínio aberta(s)`,
            subtitle: "Negocie receitas para fortalecer o caixa.",
            actionLabel: "Finanças",
            icon: Sparkles,
            onClick: goTab("finances"),
          });
        }
      }
    }

    const nextFixture = save.world.fixtures
      .filter(
        (f) =>
          f.status === "scheduled" &&
          (f.homeClubId === save.userClubId || f.awayClubId === save.userClubId),
      )
      .sort((a, b) => a.matchDate.localeCompare(b.matchDate))[0];

    list.push({
      id: "next-match",
      priority: "routine",
      title: nextFixture
        ? `Preparar próximo jogo (${formatDatePtBr(nextFixture.matchDate)})`
        : "Concluir temporada atual",
      subtitle: nextFixture
        ? `Rodada ${nextFixture.round} · Confira tática e reservas.`
        : "Avance para iniciar a próxima temporada.",
      actionLabel: nextFixture ? "Jogar" : "Avançar",
      icon: Calendar,
      onClick: onPlayNextMatch,
    });

    return list.slice(0, 6);
  }, [save, gameView, userClub, pendingInterviews.length, setActiveTab, onPlayNextMatch]);

  const urgentCount = tasks.filter((t) => t.priority === "urgent").length;

  const handleAnswer = async (interviewId: string, optionId: string) => {
    if (submittingId) return;
    setSubmittingId(interviewId);
    try {
      await answerPressInterview(interviewId, optionId);
    } finally {
      setSubmittingId(null);
    }
  };

  return (
    <section className="grid gap-4 lg:grid-cols-12">
      {/* Left: Coletiva de Imprensa (Priority 1) */}
      <div className="flex flex-col overflow-hidden rounded-2xl border border-[var(--border-subtle)] bg-[var(--bg-surface)] shadow-xl lg:col-span-7">
        <div className="flex flex-wrap items-center justify-between gap-2 border-b border-[var(--border-subtle)] bg-[var(--bg-elevated)]/70 px-4 py-2.5">
          <div className="flex items-center gap-2">
            <Mic className="h-4 w-4 text-amber-400" />
            <h2 className="text-xs font-black uppercase tracking-wider text-[var(--text-primary)]">
              Mesa do Treinador · Coletiva de Imprensa
            </h2>
          </div>
          {pendingInterviews.length > 0 ? (
            <span className="inline-flex items-center gap-1 rounded-full border border-amber-400/40 bg-amber-500/15 px-2.5 py-0.5 text-[10px] font-black text-amber-300">
              <AlertTriangle className="h-3 w-3" />
              {pendingInterviews.length} pendente(s)
            </span>
          ) : (
            <span className="inline-flex items-center gap-1 rounded-full border border-emerald-500/35 bg-emerald-500/15 px-2.5 py-0.5 text-[10px] font-bold text-emerald-300">
              <CheckCircle2 className="h-3 w-3" />
              Em dia
            </span>
          )}
        </div>

        <div className="flex flex-1 flex-col justify-between gap-3 p-4">
          {activeInterview ? (
            <div className="space-y-3">
              <div className="flex flex-col gap-3 sm:flex-row">
                <div className="relative h-28 w-full shrink-0 overflow-hidden rounded-xl border border-white/10 bg-slate-950 sm:w-44">
                  {/* eslint-disable-next-line @next/next/no-img-element */}
                  <img
                    src={getInterviewImageUrl(activeInterview.trigger)}
                    alt={activeInterview.outlet}
                    onError={(e) => {
                      e.currentTarget.src = FALLBACK_PRESS_IMAGE;
                    }}
                    className="h-full w-full object-cover"
                  />
                  <div className="pointer-events-none absolute inset-0 bg-gradient-to-t from-slate-950/90 via-transparent to-transparent" />
                  <span className="absolute bottom-1.5 left-2 right-2 truncate text-[10px] font-black uppercase tracking-wider text-amber-300">
                    {activeInterview.outlet}
                  </span>
                </div>

                <div className="min-w-0 flex-1 space-y-1.5">
                  <div className="flex flex-wrap items-center gap-2 text-[10px] text-[var(--text-secondary)]">
                    <span className="font-bold text-[var(--text-primary)]">
                      {activeInterview.journalist}
                    </span>
                    <span>·</span>
                    <span>{formatDatePtBr(activeInterview.createdDate)}</span>
                  </div>
                  <p className="text-sm font-bold leading-snug text-[var(--text-primary)]">
                    {activeInterview.contextLabel}
                  </p>
                  <p className="text-xs leading-relaxed text-[var(--text-secondary)]">
                    &ldquo;{activeInterview.question}&rdquo;
                  </p>
                </div>
              </div>

              <div className="grid gap-2">
                {activeInterview.options.map((opt) => {
                  const tone = TONE_META_PT[opt.tone];
                  return (
                    <button
                      key={opt.id}
                      type="button"
                      disabled={submittingId !== null}
                      onClick={() => void handleAnswer(activeInterview.id, opt.id)}
                      className="flex items-start justify-between gap-3 rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-elevated)]/60 px-3 py-2 text-left text-xs transition hover:border-amber-400/70 hover:bg-amber-500/10 disabled:opacity-50"
                    >
                      <span className="min-w-0 flex-1 leading-snug text-[var(--text-primary)]">
                        {opt.label}
                      </span>
                      <span
                        className={`shrink-0 rounded-full border px-2 py-0.5 text-[9px] font-bold uppercase tracking-wider ${tone.className}`}
                      >
                        {tone.label}
                      </span>
                    </button>
                  );
                })}
              </div>
            </div>
          ) : (
            <div className="flex flex-col justify-between gap-3 rounded-xl border border-dashed border-[var(--border-subtle)] bg-[var(--bg-elevated)]/35 p-4">
              <div className="space-y-1">
                <p className="text-sm font-bold text-[var(--text-primary)]">
                  Sala de Imprensa em Dia
                </p>
                <p className="text-xs text-[var(--text-secondary)]">
                  {latestAnswered
                    ? `Última coletiva (${latestAnswered.outlet}): "${latestAnswered.contextLabel}"`
                    : "Nenhuma coletiva aguardando resposta no momento. Novas entrevistas chegam após rodadas importantes."}
                </p>
              </div>
              <button
                type="button"
                onClick={() => setActiveTab("awards")}
                className="inline-flex w-fit items-center gap-1.5 text-xs font-bold text-[var(--accent-secondary)] hover:underline"
              >
                Abrir Sala de Imprensa &amp; Notícias
                <ArrowRight className="h-3.5 w-3.5" />
              </button>
            </div>
          )}

          {/* Compact Confidence Gauges */}
          <div className="grid grid-cols-3 gap-3 border-t border-[var(--border-subtle)] pt-3">
            {[
              { label: "Torcida", value: fanConfidence },
              { label: "Diretoria", value: boardConfidence },
              { label: "Moral do Elenco", value: avgSquadMorale },
            ].map((g) => (
              <div key={g.label} className="space-y-1">
                <div className="flex items-center justify-between text-[10px]">
                  <span className="truncate font-semibold text-[var(--text-secondary)]">
                    {g.label}
                  </span>
                  <strong className="font-mono text-[var(--text-primary)]">{g.value}%</strong>
                </div>
                <div className="h-1.5 w-full overflow-hidden rounded-full bg-[var(--bg-elevated)]">
                  <div
                    className={`h-full transition-all ${gaugeBarClass(g.value)}`}
                    style={{ width: `${Math.max(0, Math.min(100, g.value))}%` }}
                  />
                </div>
              </div>
            ))}
          </div>
        </div>
      </div>

      {/* Right: Actionable Tasks & To-Do Checklist */}
      <div className="flex flex-col overflow-hidden rounded-2xl border border-[var(--border-subtle)] bg-[var(--bg-surface)] shadow-xl lg:col-span-5">
        <div className="flex items-center justify-between gap-2 border-b border-[var(--border-subtle)] bg-[var(--bg-elevated)]/70 px-4 py-2.5">
          <div className="flex items-center gap-2">
            <ClipboardList className="h-4 w-4 text-[var(--accent-primary)]" />
            <h2 className="text-xs font-black uppercase tracking-wider text-[var(--text-primary)]">
              Tarefas &amp; Pendências
            </h2>
          </div>
          {urgentCount > 0 ? (
            <span className="rounded-full bg-rose-500/20 px-2 py-0.5 text-[10px] font-black text-rose-300">
              {urgentCount} urgente(s)
            </span>
          ) : (
            <span className="text-[10px] font-bold text-[var(--text-secondary)]">
              {tasks.length} item(ns)
            </span>
          )}
        </div>

        <ul className="flex flex-1 flex-col gap-2 p-3.5">
          {tasks.map((task) => {
            const Icon = task.icon;
            return (
              <li key={task.id}>
                <button
                  type="button"
                  onClick={task.onClick}
                  className={`flex w-full items-center gap-2.5 rounded-xl border px-3 py-2 text-left transition ${priorityBorderClass(task.priority)}`}
                >
                  <span
                    className={`h-2 w-2 shrink-0 rounded-full ${priorityDotClass(task.priority)}`}
                    aria-hidden="true"
                  />
                  <Icon className="h-3.5 w-3.5 shrink-0 text-[var(--text-secondary)]" />
                  <div className="min-w-0 flex-1">
                    <p className="truncate text-xs font-bold text-[var(--text-primary)]">
                      {task.title}
                    </p>
                    <p className="truncate text-[10px] text-[var(--text-secondary)]">
                      {task.subtitle}
                    </p>
                  </div>
                  <span className="inline-flex shrink-0 items-center gap-0.5 rounded-lg border border-white/10 bg-slate-950/60 px-2 py-1 text-[10px] font-bold text-[var(--text-primary)]">
                    {task.actionLabel}
                    <ArrowRight className="h-3 w-3" />
                  </span>
                </button>
              </li>
            );
          })}
        </ul>
      </div>
    </section>
  );
}
