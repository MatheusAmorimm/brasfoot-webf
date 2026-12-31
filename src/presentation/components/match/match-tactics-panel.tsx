"use client";

import { useState } from "react";
import { ArrowLeftRight, CheckCircle2, Play, Shield, Users } from "lucide-react";
import type { MatchEvent } from "@/domain/entities/fixture";
import type { Player } from "@/domain/entities/player";
import type { TacticalFormation, TacticalMentality } from "@/domain/types/enums";

export interface LiveSubRecord {
  readonly playerId: string;
  readonly outPlayerId: string;
  readonly minute: number;
  readonly inName: string;
  readonly outName: string;
}

interface MatchTacticsPanelProps {
  readonly formation: TacticalFormation;
  readonly mentality: TacticalMentality;
  readonly onFormationChange: (f: TacticalFormation) => void;
  readonly onMentalityChange: (m: TacticalMentality) => void;
  readonly onPitchPlayers: readonly Player[];
  readonly benchPlayers: readonly Player[];
  readonly events: readonly MatchEvent[];
  readonly minute: number;
  readonly subsUsed: readonly LiveSubRecord[];
  readonly maxSubs?: number;
  readonly isHalftime: boolean;
  readonly onSubstitute: (outPlayer: Player, inPlayer: Player) => void;
  readonly onResume: () => void;
}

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

export function MatchTacticsPanel({
  formation,
  mentality,
  onFormationChange,
  onMentalityChange,
  onPitchPlayers,
  benchPlayers,
  events,
  minute,
  subsUsed,
  maxSubs = 5,
  isHalftime,
  onSubstitute,
  onResume,
}: MatchTacticsPanelProps) {
  const [selectedOutId, setSelectedOutId] = useState<string | null>(null);
  const selectedOut = onPitchPlayers.find((p) => p.id === selectedOutId) ?? null;
  const subsRemaining = Math.max(0, maxSubs - subsUsed.length);

  const getStatus = (playerId: string) => {
    let yellow = false;
    let red = false;
    let injured = false;
    for (const ev of events) {
      if (ev.minute > minute || ev.playerId !== playerId) continue;
      if (ev.type === "yellow_card") yellow = true;
      if (ev.type === "red_card") red = true;
      if (ev.type === "injury") injured = true;
    }
    return { yellow, red, injured };
  };

  const handleBenchClick = (inPlayer: Player) => {
    if (!selectedOut || subsRemaining <= 0) return;
    onSubstitute(selectedOut, inPlayer);
    setSelectedOutId(null);
  };

  return (
    <div className="space-y-4 rounded-2xl border border-[var(--accent-primary)]/40 bg-[var(--bg-elevated)]/90 p-4 shadow-xl">
      {/* Header */}
      <div className="flex flex-wrap items-center justify-between gap-2 border-b border-[var(--border-subtle)] pb-3">
        <div>
          <p className="inline-flex items-center gap-1.5 text-xs font-black uppercase tracking-wider text-[var(--accent-primary)]">
            <Shield className="h-4 w-4" />
            {isHalftime ? "Vestiário — Intervalo (45')" : `Prancheta Tática ao Vivo (${minute}')`}
          </p>
          <p className="text-[11px] text-[var(--text-secondary)]">
            Ajuste o esquema, postura ou clique em quem sai e depois em quem entra ({subsUsed.length}/{maxSubs} trocas).
          </p>
        </div>
        <button
          type="button"
          onClick={onResume}
          className="inline-flex items-center gap-1.5 rounded-xl bg-[var(--accent-primary)] px-4 py-2 text-xs font-black text-slate-950 shadow hover:opacity-90"
        >
          <Play className="h-3.5 w-3.5 fill-current" />
          {isHalftime ? "Iniciar 2º Tempo" : "Voltar ao Jogo"}
        </button>
      </div>

      {/* Live Formation & Mentality selectors */}
      <div className="grid gap-3 md:grid-cols-2">
        <div className="space-y-1.5">
          <p className="text-[10px] font-bold uppercase tracking-wider text-[var(--text-secondary)]">
            Esquema Tático
          </p>
          <div className="flex flex-wrap gap-1.5">
            {FORMATIONS.map((f) => (
              <button
                key={f}
                type="button"
                onClick={() => onFormationChange(f)}
                className={`rounded-lg border px-2.5 py-1 text-xs font-bold transition ${
                  formation === f
                    ? "border-[var(--accent-primary)] bg-[var(--accent-primary)] text-slate-950"
                    : "border-[var(--border-subtle)] bg-[var(--bg-surface)] text-[var(--text-secondary)] hover:text-[var(--text-primary)]"
                }`}
              >
                {f}
              </button>
            ))}
          </div>
        </div>

        <div className="space-y-1.5">
          <p className="text-[10px] font-bold uppercase tracking-wider text-[var(--text-secondary)]">
            Postura da Equipe
          </p>
          <div className="flex flex-wrap gap-1.5">
            {MENTALITIES.map((m) => (
              <button
                key={m.id}
                type="button"
                onClick={() => onMentalityChange(m.id)}
                className={`rounded-lg border px-3 py-1 text-xs font-bold transition ${
                  mentality === m.id
                    ? "border-[var(--accent-secondary)] bg-[var(--accent-secondary)] text-slate-950"
                    : "border-[var(--border-subtle)] bg-[var(--bg-surface)] text-[var(--text-secondary)] hover:text-[var(--text-primary)]"
                }`}
              >
                {m.label}
              </button>
            ))}
          </div>
        </div>
      </div>

      {/* 2-Column Substitution Board */}
      <div className="grid gap-3 md:grid-cols-2">
        {/* Outgoing: On Pitch */}
        <div className="space-y-2 rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-surface)]/80 p-3">
          <div className="flex items-center justify-between text-[11px] font-bold">
            <span className="inline-flex items-center gap-1.5 text-[var(--text-primary)]">
              <Users className="h-3.5 w-3.5 text-[var(--accent-primary)]" />
              1º Escolha quem SAI ({onPitchPlayers.length})
            </span>
            {selectedOut && (
              <span className="rounded bg-rose-500/20 px-1.5 py-0.5 text-[10px] text-rose-300">
                Sai: {selectedOut.name}
              </span>
            )}
          </div>
          <div className="max-h-60 space-y-1 overflow-y-auto pr-1 text-xs">
            {onPitchPlayers.map((p) => {
              const status = getStatus(p.id);
              const drain = Math.round((minute / 90) * 34);
              const liveStamina = Math.max(18, Math.min(100, p.stamina - drain));
              const isSelected = selectedOutId === p.id;
              const disabled = subsRemaining <= 0 || minute >= 90 || status.red;
              return (
                <button
                  key={p.id}
                  type="button"
                  disabled={disabled}
                  onClick={() => setSelectedOutId(isSelected ? null : p.id)}
                  className={`flex w-full items-center justify-between gap-2 rounded-lg border px-2.5 py-1.5 text-left transition ${
                    isSelected
                      ? "border-rose-400 bg-rose-500/20"
                      : "border-[var(--border-subtle)] bg-[var(--bg-elevated)]/60 hover:border-[var(--accent-primary)]"
                  } disabled:opacity-45`}
                >
                  <div className="flex min-w-0 items-center gap-2">
                    <span className="w-8 shrink-0 rounded bg-[var(--bg-surface)] py-0.5 text-center font-mono text-[9px] font-bold text-[var(--accent-secondary)]">
                      {p.primaryPosition}
                    </span>
                    <div className="min-w-0">
                      <p className="truncate font-semibold">
                        {p.name}{" "}
                        {status.yellow && <span className="ml-1 inline-block h-2.5 w-1.5 rounded-[1px] bg-amber-400" />}
                        {status.injured && <span className="ml-1 text-[10px] text-rose-400">✚</span>}
                      </p>
                      <div className="mt-0.5 flex items-center gap-1.5">
                        <div className="h-1 w-14 overflow-hidden rounded-full bg-[var(--bg-surface)]">
                          <div
                            className={`h-full ${
                              liveStamina >= 65
                                ? "bg-emerald-400"
                                : liveStamina >= 48
                                  ? "bg-amber-400"
                                  : "bg-rose-400"
                            }`}
                            style={{ width: `${liveStamina}%` }}
                          />
                        </div>
                        <span className="text-[9px] text-[var(--text-secondary)]">
                          {liveStamina}%
                        </span>
                      </div>
                    </div>
                  </div>
                  <span className="shrink-0 font-mono text-[11px] font-bold">{p.overall}</span>
                </button>
              );
            })}
          </div>
        </div>

        {/* Incoming: Bench */}
        <div className="space-y-2 rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-surface)]/80 p-3">
          <div className="flex items-center justify-between text-[11px] font-bold">
            <span className="inline-flex items-center gap-1.5 text-[var(--text-primary)]">
              <ArrowLeftRight className="h-3.5 w-3.5 text-emerald-400" />
              2º Escolha quem ENTRA ({benchPlayers.length})
            </span>
            <span className="text-[10px] text-[var(--text-secondary)]">
              {subsRemaining} restante(s)
            </span>
          </div>

          {!selectedOut && subsRemaining > 0 && (
            <p className="rounded-lg border border-dashed border-[var(--border-subtle)] bg-[var(--bg-elevated)]/40 px-2.5 py-2 text-center text-[10px] text-[var(--text-secondary)]">
              Selecione primeiro um jogador em campo à esquerda para realizar a substituição.
            </p>
          )}

          <div className="max-h-60 space-y-1 overflow-y-auto pr-1 text-xs">
            {benchPlayers.map((p) => (
              <button
                key={p.id}
                type="button"
                disabled={!selectedOut || subsRemaining <= 0 || minute >= 90}
                onClick={() => handleBenchClick(p)}
                className="flex w-full items-center justify-between gap-2 rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-elevated)]/60 px-2.5 py-1.5 text-left transition hover:border-emerald-400 hover:bg-emerald-500/15 disabled:opacity-45"
              >
                <div className="flex min-w-0 items-center gap-2">
                  <span className="w-8 shrink-0 rounded bg-[var(--bg-surface)] py-0.5 text-center font-mono text-[9px] font-bold text-emerald-300">
                    {p.primaryPosition}
                  </span>
                  <div className="min-w-0">
                    <p className="truncate font-semibold">{p.name}</p>
                    <p className="text-[9px] text-[var(--text-secondary)]">
                      Energia: {p.stamina}%
                    </p>
                  </div>
                </div>
                <span className="shrink-0 font-mono text-[11px] font-bold text-emerald-300">
                  {p.overall}
                </span>
              </button>
            ))}
          </div>
        </div>
      </div>

      {/* Completed Subs Summary */}
      {subsUsed.length > 0 && (
        <div className="flex flex-wrap gap-2 border-t border-[var(--border-subtle)] pt-2.5 text-[11px]">
          {subsUsed.map((s) => (
            <span
              key={`${s.outPlayerId}-${s.playerId}`}
              className="inline-flex items-center gap-1 rounded-full bg-indigo-500/20 px-2.5 py-0.5 text-indigo-200"
            >
              <CheckCircle2 className="h-3 w-3 text-emerald-400" />
              {s.minute}&apos;: <span className="text-rose-300 line-through">{s.outName}</span> ⇄{" "}
              <strong className="text-emerald-300">{s.inName}</strong>
            </span>
          ))}
        </div>
      )}
    </div>
  );
}

