"use client";

import { useState } from "react";
import {
  AlertTriangle,
  ArrowUpCircle,
  GraduationCap,
  Power,
  ShieldCheck,
  Sparkles,
  Trash2,
  TrendingDown,
  TrendingUp,
  UserPlus,
  Minus,
} from "lucide-react";
import type {
  Player,
  YouthDevelopmentTrend,
  YouthInvestmentLevel,
} from "@/domain/entities/player";
import type { GameSave } from "@/domain/entities/save";
import { PlayerProfileModal } from "@/presentation/components/game/player-profile-modal";
import { formatMoney, getPositionBadgeClass } from "@/presentation/lib/format";
import { useGameStore } from "@/presentation/stores/game-store";

const TREND_META: Readonly<
  Record<
    YouthDevelopmentTrend,
    { label: string; badgeClass: string; icon: typeof TrendingUp }
  >
> = {
  surging: {
    label: "Em Alta",
    badgeClass: "bg-emerald-500/20 text-emerald-300 border-emerald-500/40",
    icon: Sparkles,
  },
  growing: {
    label: "Evoluindo",
    badgeClass: "bg-sky-500/20 text-sky-300 border-sky-500/40",
    icon: TrendingUp,
  },
  stagnating: {
    label: "Estagnado",
    badgeClass: "bg-amber-500/20 text-amber-300 border-amber-500/40",
    icon: Minus,
  },
  declining: {
    label: "Em Queda",
    badgeClass: "bg-rose-500/20 text-rose-300 border-rose-500/40",
    icon: TrendingDown,
  },
};

export function ClubYouthTab({ save }: { readonly save: GameSave }) {
  const dispatchCommand = useGameStore((s) => s.dispatchCommand);
  const gameView = useGameStore((s) => s.gameView);
  const [profilePlayer, setProfilePlayer] = useState<Player | null>(null);
  const [confirmClose, setConfirmClose] = useState(false);

  const board = gameView?.board ?? {
    confidence: save.boardConfidence,
    summary: "Carregando avaliação...",
    objectives: [],
  };
  const userClub = save.world.clubs.find((c) => c.id === save.userClubId);
  if (!userClub) return null;

  const isClosed = Boolean(userClub.youthAcademyClosed);
  const youthSquad = save.world.players
    .filter((p) => p.clubId === userClub.id && p.isYouth)
    .sort((a, b) => b.potential - a.potential || b.overall - a.overall);

  const upgradeCost = gameView?.youthCosts.upgradeCost ?? 0;
  const sub17Cost = gameView?.youthCosts.sub17Cost ?? 0;
  const sub20Cost = gameView?.youthCosts.sub20Cost ?? 0;
  const focusedCost = gameView?.youthCosts.focusedCost ?? 0;
  const eliteCost = gameView?.youthCosts.eliteCost ?? 0;
  const monthlyUpkeepCost = gameView?.youthCosts.monthlyUpkeepCost ?? 0;
  const reopenCost = gameView?.youthCosts.reopenCost ?? 0;

  return (
    <div className="space-y-5">
      {/* Board Confidence & Objectives */}
      <section className="grid gap-4 rounded-2xl border border-[var(--border-subtle)] bg-[var(--bg-surface)] p-5 shadow lg:grid-cols-3">
        <div className="space-y-2">
          <div className="flex items-center gap-2">
            <ShieldCheck className="h-4 w-4 text-[var(--accent-primary)]" />
            <h2 className="text-sm font-bold">Confiança da Diretoria</h2>
          </div>
          <p className="text-4xl font-black text-[var(--accent-primary)]">
            {save.boardConfidence}%
          </p>
          <div className="h-2.5 w-full overflow-hidden rounded-full bg-[var(--bg-elevated)]">
            <div
              className={`h-full transition-all ${
                save.boardConfidence >= 70
                  ? "bg-emerald-500"
                  : save.boardConfidence >= 45
                    ? "bg-amber-500"
                    : "bg-rose-500"
              }`}
              style={{ width: `${save.boardConfidence}%` }}
            />
          </div>
          <p className="text-xs text-[var(--text-secondary)]">{board.summary}</p>
        </div>

        <div className="space-y-2 lg:col-span-2">
          <h3 className="text-xs font-bold uppercase tracking-wider text-[var(--text-secondary)]">
            Objetivos da Temporada
          </h3>
          <div className="grid gap-2 sm:grid-cols-3">
            {board.objectives.map((obj) => (
              <div
                key={obj.id}
                className="rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-elevated)]/60 p-3 text-xs"
              >
                <div className="flex items-center justify-between gap-1">
                  <strong className="truncate">{obj.title}</strong>
                  <span
                    className={`shrink-0 rounded-full px-2 py-0.5 text-[10px] font-bold ${
                      obj.status === "completed"
                        ? "bg-emerald-500/20 text-emerald-300"
                        : obj.status === "on_track"
                          ? "bg-sky-500/20 text-sky-300"
                          : "bg-rose-500/20 text-rose-300"
                    }`}
                  >
                    {obj.status === "completed"
                      ? "Concluído"
                      : obj.status === "on_track"
                        ? "No alvo"
                        : "Em risco"}
                  </span>
                </div>
                <p className="mt-1 text-[11px] text-[var(--text-secondary)]">{obj.targetText}</p>
              </div>
            ))}
          </div>
        </div>
      </section>

      {/* Youth Academy */}
      <section className="space-y-4 rounded-2xl border border-[var(--border-subtle)] bg-[var(--bg-surface)] p-5 shadow">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div className="flex items-center gap-2.5">
            <GraduationCap className="h-5 w-5 text-[var(--accent-secondary)]" />
            <div>
              <div className="flex flex-wrap items-center gap-2">
                <h2 className="text-sm font-bold">Categorias de Base (Sub-17 &amp; Sub-20)</h2>
                <span
                  className={`rounded-full border px-2 py-0.5 text-[10px] font-bold ${
                    isClosed
                      ? "border-rose-500/40 bg-rose-500/15 text-rose-300"
                      : "border-emerald-500/40 bg-emerald-500/15 text-emerald-300"
                  }`}
                >
                  {isClosed ? "Desativada" : "Ativa"}
                </span>
              </div>
              <p className="text-xs text-[var(--text-secondary)]">
                Estrutura: <strong className="text-[var(--accent-primary)]">Nível {userClub.youthLevel}/99</strong>
                {!isClosed && save.gameMode === "realistic" && (
                  <>
                    {" · "}Custo mensal:{" "}
                    <strong className="text-amber-300">{formatMoney(monthlyUpkeepCost)}/mês</strong>
                  </>
                )}
              </p>
            </div>
          </div>

          {!isClosed ? (
            <div className="flex flex-wrap items-center gap-2 text-xs">
              <button
                type="button"
                disabled={userClub.youthLevel >= 99 || userClub.finances.balance < upgradeCost}
                onClick={() => void dispatchCommand({ type: "upgrade_youth" })}
                className="inline-flex items-center gap-1.5 rounded-lg bg-[var(--accent-primary)] px-3 py-2 font-bold text-slate-950 disabled:opacity-40"
              >
                <ArrowUpCircle className="h-3.5 w-3.5" />
                Estrutura +5 ({formatMoney(upgradeCost)})
              </button>
              <button
                type="button"
                disabled={userClub.finances.balance < sub17Cost}
                onClick={() => void dispatchCommand({ type: "recruit_youth", category: "sub17" })}
                className="inline-flex items-center gap-1.5 rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-elevated)] px-3 py-2 font-semibold hover:border-[var(--accent-secondary)] disabled:opacity-40"
              >
                <UserPlus className="h-3.5 w-3.5" />
                Peneira Sub-17 ({formatMoney(sub17Cost)})
              </button>
              <button
                type="button"
                disabled={userClub.finances.balance < sub20Cost}
                onClick={() => void dispatchCommand({ type: "recruit_youth", category: "sub20" })}
                className="inline-flex items-center gap-1.5 rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-elevated)] px-3 py-2 font-semibold hover:border-[var(--accent-secondary)] disabled:opacity-40"
              >
                <UserPlus className="h-3.5 w-3.5" />
                Peneira Sub-20 ({formatMoney(sub20Cost)})
              </button>

              {!confirmClose ? (
                <button
                  type="button"
                  onClick={() => setConfirmClose(true)}
                  className="inline-flex items-center gap-1.5 rounded-lg border border-rose-500/40 bg-rose-500/10 px-3 py-2 font-semibold text-rose-300 hover:bg-rose-500/20"
                >
                  <Power className="h-3.5 w-3.5" />
                  Dispensar Base
                </button>
              ) : (
                <div className="inline-flex items-center gap-1.5 rounded-lg border border-rose-500/60 bg-rose-950/70 px-2.5 py-1.5">
                  <span className="text-[11px] font-bold text-rose-200">
                    Confirmar dispensa da base?
                  </span>
                  <button
                    type="button"
                    onClick={() => {
                      setConfirmClose(false);
                      void dispatchCommand({ type: "close_youth_academy" });
                    }}
                    className="rounded bg-rose-500 px-2 py-0.5 text-[10px] font-black text-white"
                  >
                    Sim
                  </button>
                  <button
                    type="button"
                    onClick={() => setConfirmClose(false)}
                    className="rounded border border-[var(--border-subtle)] bg-[var(--bg-elevated)] px-2 py-0.5 text-[10px] font-semibold"
                  >
                    Cancelar
                  </button>
                </div>
              )}
            </div>
          ) : (
            <button
              type="button"
              disabled={userClub.finances.balance < reopenCost}
              onClick={() => void dispatchCommand({ type: "reopen_youth_academy" })}
              className="inline-flex items-center gap-1.5 rounded-lg bg-[var(--accent-primary)] px-4 py-2 text-xs font-bold text-slate-950 disabled:opacity-40"
            >
              <Power className="h-3.5 w-3.5" />
              Reativar Base ({formatMoney(reopenCost)})
            </button>
          )}
        </div>

        {isClosed ? (
          <div className="rounded-xl border border-dashed border-rose-500/40 bg-rose-500/5 p-8 text-center text-xs text-[var(--text-secondary)]">
            <AlertTriangle className="mx-auto mb-2 h-6 w-6 text-rose-400" />
            <p className="font-bold text-rose-200">Categorias de base desativadas</p>
            <p className="mt-1">
              O clube está isento da manutenção mensal da base, mas não forma novos jogadores. Reative quando quiser voltar a revelar talentos.
            </p>
          </div>
        ) : youthSquad.length === 0 ? (
          <p className="rounded-xl border border-dashed border-[var(--border-subtle)] py-8 text-center text-xs text-[var(--text-secondary)]">
            Nenhum jogador na base no momento. Faça uma peneira Sub-17 ou Sub-20 para descobrir novos talentos!
          </p>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-left text-xs">
              <thead className="border-b border-[var(--border-subtle)] text-[var(--text-secondary)]">
                <tr>
                  <th className="py-2">Categoria</th>
                  <th className="py-2">Pos</th>
                  <th className="py-2">Jogador &amp; Relatório</th>
                  <th className="py-2 text-center">Idade</th>
                  <th className="py-2 text-center">OVR</th>
                  <th className="py-2 text-center">POT</th>
                  <th className="py-2">Tendência</th>
                  <th className="py-2">Investimento</th>
                  <th className="py-2 text-right">Ações</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[var(--border-subtle)]/50">
                {youthSquad.map((p) => {
                  const trend = p.youthTrend ?? "growing";
                  const trendMeta = TREND_META[trend];
                  const TrendIcon = trendMeta.icon;
                  const initialPot = p.youthInitialPotential ?? p.potential;
                  const potDelta = p.potential - initialPot;
                  const investment: YouthInvestmentLevel = p.youthInvestment ?? "standard";
                  const isAgeLimit = p.age >= 21;

                  return (
                    <tr key={p.id} className="hover:bg-[var(--bg-elevated)]/40">
                      <td className="py-2.5 pr-2">
                        <span
                          className={`rounded px-1.5 py-0.5 text-[10px] font-bold ${
                            isAgeLimit
                              ? "bg-amber-500/20 text-amber-300"
                              : p.age <= 17
                                ? "bg-sky-500/20 text-sky-300"
                                : "bg-indigo-500/20 text-indigo-300"
                          }`}
                        >
                          {isAgeLimit ? "Limite 21a" : p.age <= 17 ? "Sub-17" : "Sub-20"}
                        </span>
                      </td>
                      <td className="py-2.5 pr-2">
                        <span
                          className={`inline-block rounded border px-1.5 py-0.5 text-[10px] font-bold ${getPositionBadgeClass(p.primaryPosition)}`}
                        >
                          {p.primaryPosition}
                        </span>
                      </td>
                      <td className="py-2.5 pr-3">
                        <button
                          type="button"
                          onClick={() => setProfilePlayer(p)}
                          className="text-left font-semibold hover:text-[var(--accent-primary)] hover:underline"
                        >
                          {p.name}
                        </button>
                        {p.youthLastReport && (
                          <p className="mt-0.5 max-w-[240px] truncate text-[10px] text-[var(--text-secondary)]">
                            {p.youthLastReport}
                          </p>
                        )}
                      </td>
                      <td className="py-2.5 text-center">{p.age}</td>
                      <td className="py-2.5 text-center font-black">{p.overall}</td>
                      <td className="py-2.5 text-center">
                        <span className="font-bold text-[var(--accent-primary)]">
                          {p.potential}
                        </span>
                        {potDelta !== 0 && (
                          <span
                            className={`ml-1 font-mono text-[10px] font-bold ${
                              potDelta > 0 ? "text-emerald-400" : "text-rose-400"
                            }`}
                          >
                            {potDelta > 0 ? `+${potDelta}` : potDelta}
                          </span>
                        )}
                      </td>
                      <td className="py-2.5 pr-2">
                        <span
                          className={`inline-flex items-center gap-1 rounded-full border px-2 py-0.5 text-[10px] font-bold ${trendMeta.badgeClass}`}
                        >
                          <TrendIcon className="h-3 w-3" />
                          {trendMeta.label}
                        </span>
                      </td>
                      <td className="py-2.5 pr-2">
                        <div className="inline-flex rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-canvas)] p-0.5 text-[10px] font-bold">
                          {(
                            [
                              { id: "standard" as const, label: "Padrão", cost: 0 },
                              { id: "focused" as const, label: "Individual", cost: focusedCost },
                              { id: "elite" as const, label: "Especial", cost: eliteCost },
                            ] as const
                          ).map((opt) => {
                            const active = investment === opt.id;
                            const cantAfford =
                              !active && opt.cost > 0 && userClub.finances.balance < opt.cost;
                            return (
                              <button
                                key={opt.id}
                                type="button"
                                disabled={active || cantAfford}
                                title={
                                  opt.cost > 0
                                    ? `${opt.label}: ${formatMoney(opt.cost)}`
                                    : "Acompanhamento padrão gratuito"
                                }
                                onClick={() =>
                                  void dispatchCommand({
                                    type: "invest_youth_player",
                                    playerId: p.id,
                                    level: opt.id,
                                  })
                                }
                                className={`rounded-md px-2 py-1 transition ${
                                  active
                                    ? "bg-[var(--accent-primary)] text-slate-950"
                                    : "text-[var(--text-secondary)] hover:text-[var(--text-primary)] disabled:opacity-40"
                                }`}
                              >
                                {opt.label}
                              </button>
                            );
                          })}
                        </div>
                      </td>
                      <td className="py-2.5 text-right">
                        <div className="inline-flex items-center gap-1.5">
                          <button
                            type="button"
                            onClick={() =>
                              void dispatchCommand({ type: "promote_youth", playerId: p.id })
                            }
                            className="rounded-md bg-[var(--accent-primary)] px-2.5 py-1 text-[10px] font-bold text-slate-950"
                          >
                            Promover
                          </button>
                          <button
                            type="button"
                            title={`Dispensar ${p.name}`}
                            onClick={() =>
                              void dispatchCommand({ type: "dismiss_youth_player", playerId: p.id })
                            }
                            className="rounded-md border border-rose-500/40 bg-rose-500/10 p-1 text-rose-300 hover:bg-rose-500/20"
                          >
                            <Trash2 className="h-3.5 w-3.5" />
                          </button>
                        </div>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        )}
      </section>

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
