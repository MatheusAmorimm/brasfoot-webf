"use client";

import { useState } from "react";
import { Pencil, UserPlus } from "lucide-react";
import type { Player } from "@/domain/entities/player";
import type { GameSave } from "@/domain/entities/save";
import type { TacticalFormation, TacticalMentality } from "@/domain/types/enums";
import { ContractRenewalModal } from "@/presentation/components/game/contract-renewal-modal";
import { PlayerEditorModal } from "@/presentation/components/game/player-editor-modal";
import { PlayerProfileModal } from "@/presentation/components/game/player-profile-modal";
import {
  formatDatePtBr,
  formatMoney,
  getPositionBadgeClass,
  PLAY_STYLE_LABELS_PT,
} from "@/presentation/lib/format";
import { useGameStore } from "@/presentation/stores/game-store";

const FORMATIONS: readonly TacticalFormation[] = [
  "4-4-2",
  "4-3-3",
  "3-5-2",
  "4-2-3-1",
  "5-3-2",
  "4-1-4-1",
];

const MENTALITIES: ReadonlyArray<{ id: TacticalMentality; label: string }> = [
  { id: "defensive", label: "Defensiva" },
  { id: "balanced", label: "Equilibrada" },
  { id: "attacking", label: "Ofensiva" },
];

export function SquadTacticsTab({ save }: { readonly save: GameSave }) {
  const updateTactics = useGameStore((s) => s.updateTactics);
  const dispatchCommand = useGameStore((s) => s.dispatchCommand);
  const gameView = useGameStore((s) => s.gameView);
  const [editorTarget, setEditorTarget] = useState<{ open: boolean; player: Player | null }>({
    open: false,
    player: null,
  });
  const [profilePlayer, setProfilePlayer] = useState<Player | null>(null);
  const [renewPlayer, setRenewPlayer] = useState<Player | null>(null);
  const isRealistic = save.gameMode === "realistic";

  const userClub = save.world.clubs.find((c) => c.id === save.userClubId);
  if (!userClub) return null;

  const squad = save.world.players
    .filter((p) => p.clubId === userClub.id && !p.isYouth)
    .sort((a, b) => b.overall - a.overall);
  const starterSet = new Set(userClub.tactics.starterIds);
  const chemistry = gameView?.chemistry ?? 0;

  const toggleStarter = (playerId: string) => {
    let next = [...userClub.tactics.starterIds];
    if (next.includes(playerId)) {
      next = next.filter((id) => id !== playerId);
    } else if (next.length < 11) {
      next.push(playerId);
    } else {
      next[next.length - 1] = playerId;
    }
    void updateTactics(userClub.tactics.formation, userClub.tactics.mentality, next);
  };

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-4 rounded-2xl border border-[var(--border-subtle)] bg-[var(--bg-surface)] p-4 shadow">
        <div className="flex flex-wrap items-center gap-4">
          <div>
            <p className="text-[11px] font-semibold uppercase text-[var(--text-secondary)]">Formação</p>
            <div className="mt-1 flex flex-wrap gap-1">
              {FORMATIONS.map((f) => (
                <button
                  key={f}
                  type="button"
                  onClick={() => void updateTactics(f, userClub.tactics.mentality, userClub.tactics.starterIds)}
                  className={`rounded-md border px-2.5 py-1 text-xs font-semibold ${
                    userClub.tactics.formation === f
                      ? "border-[var(--accent-primary)] bg-[var(--accent-primary)] text-slate-950"
                      : "border-[var(--border-subtle)] bg-[var(--bg-elevated)] hover:border-[var(--text-secondary)]"
                  }`}
                >
                  {f}
                </button>
              ))}
            </div>
          </div>

          <div>
            <p className="text-[11px] font-semibold uppercase text-[var(--text-secondary)]">Postura</p>
            <div className="mt-1 flex gap-1">
              {MENTALITIES.map((m) => (
                <button
                  key={m.id}
                  type="button"
                  onClick={() => void updateTactics(userClub.tactics.formation, m.id, userClub.tactics.starterIds)}
                  className={`rounded-md border px-2.5 py-1 text-xs font-semibold ${
                    userClub.tactics.mentality === m.id
                      ? "border-[var(--accent-secondary)] bg-[var(--accent-secondary)] text-slate-950"
                      : "border-[var(--border-subtle)] bg-[var(--bg-elevated)] hover:border-[var(--text-secondary)]"
                  }`}
                >
                  {m.label}
                </button>
              ))}
            </div>
          </div>
        </div>

        <div className="flex items-center gap-4">
          <div className="text-right">
            <p className="text-[11px] text-[var(--text-secondary)]">Química do Time</p>
            <p className="text-2xl font-black text-[var(--accent-primary)]">{chemistry}/100</p>
          </div>
          <div className="text-right">
            <p className="text-[11px] text-[var(--text-secondary)]">Titulares</p>
            <p className="text-2xl font-black">{starterSet.size}/11</p>
          </div>
          <button
            type="button"
            onClick={() => setEditorTarget({ open: true, player: null })}
            className="inline-flex items-center gap-1.5 rounded-lg bg-[var(--accent-primary)] px-3 py-2 text-xs font-bold text-slate-950"
          >
            <UserPlus className="h-3.5 w-3.5" />
            Criar Jogador
          </button>
        </div>
      </div>

      <div className="overflow-x-auto rounded-2xl border border-[var(--border-subtle)] bg-[var(--bg-surface)] p-4 shadow">
        <table className="w-full text-left text-xs">
          <thead className="border-b border-[var(--border-subtle)] text-[var(--text-secondary)]">
            <tr>
              <th className="py-2">Status</th>
              <th className="py-2">Pos</th>
              <th className="py-2">Jogador</th>
              <th className="py-2 text-center">Idade</th>
              <th className="py-2 text-center">OVR</th>
              <th className="py-2 text-center">POT</th>
              <th className="py-2 text-center">Fôlego</th>
              <th className="py-2 text-center">Moral</th>
              <th className="py-2">Especialidades</th>
              <th className="py-2">Salário</th>
              <th className="py-2">Contrato</th>
              <th className="py-2 text-right">Ações</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-[var(--border-subtle)]/50">
            {squad.map((p) => {
              const isStarter = starterSet.has(p.id);
              return (
                <tr key={p.id} className={isStarter ? "bg-[var(--accent-primary)]/8" : "hover:bg-[var(--bg-elevated)]/40"}>
                  <td className="py-2">
                    <button
                      type="button"
                      onClick={() => toggleStarter(p.id)}
                      className={`rounded-md px-2 py-0.5 text-[10px] font-bold uppercase ${
                        isStarter
                          ? "bg-[var(--accent-primary)] text-slate-950"
                          : "bg-[var(--bg-elevated)] text-[var(--text-secondary)] hover:text-[var(--text-primary)]"
                      }`}
                    >
                      {isStarter ? "Titular" : "Reserva"}
                    </button>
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
                  <td className="py-2 text-center text-[var(--text-secondary)]">{p.potential}</td>
                  <td className="py-2 text-center">
                    <span className={p.stamina < 60 ? "text-amber-400" : "text-emerald-400"}>{p.stamina}%</span>
                  </td>
                  <td className="py-2 text-center">{p.morale}</td>
                  <td className="py-2">
                    <div className="flex flex-wrap gap-1">
                      {p.playStyles.map((ps) => (
                        <span key={ps} className="rounded bg-[var(--bg-elevated)] px-1.5 py-0.5 text-[10px]">
                          {PLAY_STYLE_LABELS_PT[ps] ?? ps}
                        </span>
                      ))}
                    </div>
                  </td>
                  <td className="py-2">{formatMoney(p.wage)}</td>
                  <td className="py-2 text-[var(--text-secondary)]">{formatDatePtBr(p.contractEndDate)}</td>
                  <td className="py-2 text-right">
                    <div className="inline-flex items-center gap-1">
                      <button
                        type="button"
                        onClick={() => setEditorTarget({ open: true, player: p })}
                        title="Editar jogador"
                        className="rounded-md border border-[var(--border-subtle)] bg-[var(--bg-elevated)] p-1 text-[var(--text-secondary)] hover:border-[var(--accent-secondary)] hover:text-[var(--text-primary)]"
                      >
                        <Pencil className="h-3 w-3" />
                      </button>
                      <button
                        type="button"
                        onClick={() =>
                          isRealistic
                            ? setRenewPlayer(p)
                            : void dispatchCommand({
                                type: "renew_contract_classic",
                                playerId: p.id,
                              })
                        }
                        className="rounded-md border border-[var(--border-subtle)] bg-[var(--bg-elevated)] px-2 py-1 text-[10px] font-semibold hover:border-[var(--accent-primary)]"
                      >
                        {isRealistic ? "Renovar" : "Renovar +3a"}
                      </button>
                    </div>
                  </td>
                </tr>
              );
            })}
          </tbody>
        </table>
      </div>

      {editorTarget.open && (
        <PlayerEditorModal
          clubId={userClub.id}
          player={editorTarget.player}
          onClose={() => setEditorTarget({ open: false, player: null })}
        />
      )}

      {profilePlayer && (
        <PlayerProfileModal
          save={save}
          player={profilePlayer}
          onClose={() => setProfilePlayer(null)}
        />
      )}

      {renewPlayer && (
        <ContractRenewalModal
          player={renewPlayer}
          onClose={() => setRenewPlayer(null)}
        />
      )}
    </div>
  );
}

