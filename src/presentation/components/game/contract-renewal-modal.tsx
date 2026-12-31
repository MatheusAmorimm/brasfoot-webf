"use client";

import { useState } from "react";
import { X } from "lucide-react";
import type { Player } from "@/domain/entities/player";
import { CustomSelect } from "@/presentation/components/ui/custom-select";
import { formatMoney } from "@/presentation/lib/format";
import { useGameStore } from "@/presentation/stores/game-store";

interface ContractRenewalModalProps {
  readonly player: Player;
  readonly onClose: () => void;
}

export function ContractRenewalModal({ player, onClose }: ContractRenewalModalProps) {
  const dispatchCommand = useGameStore((s) => s.dispatchCommand);

  const [years, setYears] = useState(3);
  const [wage, setWage] = useState(Math.round(player.wage * 1.05));
  const [goalBonus, setGoalBonus] = useState(player.goalBonus ?? 0);
  const [assistBonus, setAssistBonus] = useState(player.assistBonus ?? 0);
  const [autoRenewApps, setAutoRenewApps] = useState(player.autoRenewMinAppearances ?? 25);
  const [enableAutoRenew, setEnableAutoRenew] = useState(
    (player.autoRenewMinAppearances ?? 0) > 0,
  );
  const [releaseDom, setReleaseDom] = useState(
    player.releaseClauseDomestic ?? player.marketValue * 2,
  );
  const [releaseIntl, setReleaseIntl] = useState(
    player.releaseClauseInternational ?? player.marketValue * 3,
  );

  const minExpected = Math.round(player.wage * 0.85);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    const ok = await dispatchCommand({
      type: "renew_contract_realistic",
      input: {
        playerId: player.id,
        years,
        wage,
        goalBonus,
        assistBonus,
        autoRenewMinAppearances: enableAutoRenew && autoRenewApps > 0 ? autoRenewApps : null,
        releaseClauseDomestic: releaseDom > 0 ? releaseDom : null,
        releaseClauseInternational: releaseIntl > 0 ? releaseIntl : null,
      },
    });
    if (ok) onClose();
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/75 p-4">
      <form
        onSubmit={(e) => void handleSubmit(e)}
        className="w-full max-w-md space-y-4 rounded-2xl border border-[var(--border-subtle)] bg-[var(--bg-surface)] p-6 shadow-2xl"
      >
        <div className="flex items-start justify-between gap-2">
          <div>
            <h2 className="text-lg font-bold">Renovar: {player.name}</h2>
            <p className="text-xs text-[var(--text-secondary)]">
              Salário atual: {formatMoney(player.wage)}/mês · Mín. esperado:{" "}
              <strong className="text-amber-300">{formatMoney(minExpected)}</strong>
            </p>
          </div>
          <button type="button" onClick={onClose} aria-label="Fechar">
            <X className="h-5 w-5 text-[var(--text-secondary)]" />
          </button>
        </div>

        <div className="grid gap-3 text-xs sm:grid-cols-2">
          <div>
            <label className="text-[var(--text-secondary)]">Duração do Novo Vínculo</label>
            <CustomSelect
              value={String(years)}
              onChange={(v) => setYears(Number(v))}
              className="mt-1 w-full"
              options={[
                { value: "1", label: "+1 temporada" },
                { value: "2", label: "+2 temporadas" },
                { value: "3", label: "+3 temporadas" },
                { value: "4", label: "+4 temporadas" },
                { value: "5", label: "+5 temporadas" },
              ]}
            />
          </div>
          <div>
            <label className="text-[var(--text-secondary)]">Salário Mensal (R$)</label>
            <input
              type="number"
              min={1000}
              value={wage}
              onChange={(e) => setWage(Math.max(1000, Number(e.target.value) || 1000))}
              className="mt-1 w-full rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-elevated)] px-3 py-2"
            />
          </div>
          <div>
            <label className="text-[var(--text-secondary)]">Bônus por Gol (R$)</label>
            <input
              type="number"
              min={0}
              value={goalBonus}
              onChange={(e) => setGoalBonus(Math.max(0, Number(e.target.value) || 0))}
              className="mt-1 w-full rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-elevated)] px-3 py-2"
            />
          </div>
          <div>
            <label className="text-[var(--text-secondary)]">Bônus por Assist. (R$)</label>
            <input
              type="number"
              min={0}
              value={assistBonus}
              onChange={(e) => setAssistBonus(Math.max(0, Number(e.target.value) || 0))}
              className="mt-1 w-full rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-elevated)] px-3 py-2"
            />
          </div>
          <div>
            <label className="text-[var(--text-secondary)]">Multa Nacional (R$)</label>
            <input
              type="number"
              min={0}
              value={releaseDom}
              onChange={(e) => setReleaseDom(Math.max(0, Number(e.target.value) || 0))}
              className="mt-1 w-full rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-elevated)] px-3 py-2"
            />
          </div>
          <div>
            <label className="text-[var(--text-secondary)]">Multa Internacional (R$)</label>
            <input
              type="number"
              min={0}
              value={releaseIntl}
              onChange={(e) => setReleaseIntl(Math.max(0, Number(e.target.value) || 0))}
              className="mt-1 w-full rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-elevated)] px-3 py-2"
            />
          </div>
        </div>

        <div className="flex items-center justify-between gap-2 rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-elevated)]/60 p-3 text-xs">
          <button
            type="button"
            onClick={() => setEnableAutoRenew((v) => !v)}
            className={`rounded-md border px-2.5 py-1 text-[11px] font-bold ${
              enableAutoRenew
                ? "border-[var(--accent-primary)] bg-[var(--accent-primary)] text-slate-950"
                : "border-[var(--border-subtle)] text-[var(--text-secondary)]"
            }`}
          >
            {enableAutoRenew ? "Renovação Auto: ON" : "Renovação Auto: OFF"}
          </button>
          {enableAutoRenew && (
            <div className="flex items-center gap-1.5">
              <span className="text-[var(--text-secondary)]">Meta jogos:</span>
              <input
                type="number"
                min={5}
                max={60}
                value={autoRenewApps}
                onChange={(e) => setAutoRenewApps(Math.max(5, Number(e.target.value) || 20))}
                className="w-16 rounded border border-[var(--border-subtle)] bg-[var(--bg-surface)] px-2 py-1 text-center"
              />
            </div>
          )}
        </div>

        <button
          type="submit"
          className="w-full rounded-xl bg-[var(--accent-primary)] py-2.5 text-sm font-bold text-slate-950 hover:opacity-90"
        >
          Apresentar Proposta
        </button>
      </form>
    </div>
  );
}

