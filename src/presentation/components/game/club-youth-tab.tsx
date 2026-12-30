"use client";

import { useMemo, useState } from "react";
import { ArrowUpCircle, GraduationCap, ShieldCheck, UserPlus } from "lucide-react";
import {
  getYouthRecruitCost,
  getYouthUpgradeCost,
} from "@/application/use-cases/manage-youth-academy.use-case";
import type { Player } from "@/domain/entities/player";
import type { GameSave } from "@/domain/entities/save";
import { evaluateBoardStatus } from "@/domain/services/board-service";
import { PlayerProfileModal } from "@/presentation/components/game/player-profile-modal";
import { formatMoney, getPositionBadgeClass } from "@/presentation/lib/format";
import { useGameStore } from "@/presentation/stores/game-store";

export function ClubYouthTab({ save }: { readonly save: GameSave }) {
  const upgradeYouth = useGameStore((s) => s.upgradeYouth);
  const recruitYouth = useGameStore((s) => s.recruitYouth);
  const promoteYouth = useGameStore((s) => s.promoteYouth);
  const [profilePlayer, setProfilePlayer] = useState<Player | null>(null);

  const board = useMemo(() => evaluateBoardStatus(save), [save]);
  const userClub = save.world.clubs.find((c) => c.id === save.userClubId);
  if (!userClub) return null;

  const youthSquad = save.world.players
    .filter((p) => p.clubId === userClub.id && p.isYouth)
    .sort((a, b) => b.potential - a.potential);

  const upgradeCost = getYouthUpgradeCost(userClub.youthLevel);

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

        <div className="lg:col-span-2 space-y-2">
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
          <div className="flex items-center gap-2">
            <GraduationCap className="h-5 w-5 text-[var(--accent-secondary)]" />
            <div>
              <h2 className="text-sm font-bold">Categorias de Base (Sub-17 &amp; Sub-20)</h2>
              <p className="text-xs text-[var(--text-secondary)]">
                Estrutura atual: <strong className="text-[var(--accent-primary)]">Nível {userClub.youthLevel}/99</strong>
              </p>
            </div>
          </div>

          <div className="flex flex-wrap gap-2 text-xs">
            <button
              type="button"
              disabled={userClub.youthLevel >= 99 || userClub.finances.balance < upgradeCost}
              onClick={() => void upgradeYouth()}
              className="inline-flex items-center gap-1.5 rounded-lg bg-[var(--accent-primary)] px-3 py-2 font-bold text-slate-950 disabled:opacity-40"
            >
              <ArrowUpCircle className="h-3.5 w-3.5" />
              Investir +5 ({formatMoney(upgradeCost)})
            </button>
            <button
              type="button"
              disabled={userClub.finances.balance < getYouthRecruitCost("sub17")}
              onClick={() => void recruitYouth("sub17")}
              className="inline-flex items-center gap-1.5 rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-elevated)] px-3 py-2 font-semibold hover:border-[var(--accent-secondary)] disabled:opacity-40"
            >
              <UserPlus className="h-3.5 w-3.5" />
              Peneira Sub-17 ({formatMoney(getYouthRecruitCost("sub17"))})
            </button>
            <button
              type="button"
              disabled={userClub.finances.balance < getYouthRecruitCost("sub20")}
              onClick={() => void recruitYouth("sub20")}
              className="inline-flex items-center gap-1.5 rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-elevated)] px-3 py-2 font-semibold hover:border-[var(--accent-secondary)] disabled:opacity-40"
            >
              <UserPlus className="h-3.5 w-3.5" />
              Peneira Sub-20 ({formatMoney(getYouthRecruitCost("sub20"))})
            </button>
          </div>
        </div>

        {youthSquad.length === 0 ? (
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
                  <th className="py-2">Jogador</th>
                  <th className="py-2 text-center">Idade</th>
                  <th className="py-2 text-center">OVR</th>
                  <th className="py-2 text-center">POT</th>
                  <th className="py-2">Valor</th>
                  <th className="py-2 text-right">Ação</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[var(--border-subtle)]/50">
                {youthSquad.map((p) => (
                  <tr key={p.id} className="hover:bg-[var(--bg-elevated)]/40">
                    <td className="py-2">
                      <span className="rounded bg-sky-500/20 px-1.5 py-0.5 text-[10px] font-bold text-sky-300">
                        {p.age <= 17 ? "Sub-17" : "Sub-20"}
                      </span>
                    </td>
                    <td className="py-2">
                      <span className={`inline-block rounded border px-1.5 py-0.5 text-[10px] font-bold ${getPositionBadgeClass(p.primaryPosition)}`}>
                        {p.primaryPosition}
                      </span>
                    </td>
                    <td className="py-2 font-semibold">
                      <button
                        type="button"
                        onClick={() => setProfilePlayer(p)}
                        className="text-left hover:text-[var(--accent-primary)] hover:underline"
                      >
                        {p.name}
                      </button>
                    </td>
                    <td className="py-2 text-center">{p.age}</td>
                    <td className="py-2 text-center font-black">{p.overall}</td>
                    <td className="py-2 text-center font-bold text-[var(--accent-primary)]">{p.potential}</td>
                    <td className="py-2">{formatMoney(p.marketValue)}</td>
                    <td className="py-2 text-right">
                      <button
                        type="button"
                        onClick={() => void promoteYouth(p.id)}
                        className="rounded-md bg-[var(--accent-primary)] px-2.5 py-1 text-[10px] font-bold text-slate-950"
                      >
                        Promover
                      </button>
                    </td>
                  </tr>
                ))}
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

