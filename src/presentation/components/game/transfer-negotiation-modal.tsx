"use client";

import { useState } from "react";
import { Eye, X } from "lucide-react";
import { QUICK_SCOUT_COST } from "@/application/use-cases/dispatch-scout.use-case";
import type { Player } from "@/domain/entities/player";
import type { GameSave } from "@/domain/entities/save";
import {
  formatScoutedRange,
  getScoutedRange,
  isPlayerKnown,
} from "@/domain/services/scouting-service";
import { CustomCheckbox } from "@/presentation/components/ui/custom-checkbox";
import { CustomSelect } from "@/presentation/components/ui/custom-select";
import { formatMoney } from "@/presentation/lib/format";
import { useGameStore } from "@/presentation/stores/game-store";

interface TransferNegotiationModalProps {
  readonly save: GameSave;
  readonly player: Player;
  readonly onClose: () => void;
}

export function TransferNegotiationModal({
  save,
  player,
  onClose,
}: TransferNegotiationModalProps) {
  const executeAdvancedTransfer = useGameStore((s) => s.executeAdvancedTransfer);
  const quickScoutPlayer = useGameStore((s) => s.quickScoutPlayer);

  const [contractType, setContractType] = useState<"permanent" | "loan">("permanent");
  const [fee, setFee] = useState(player.marketValue);
  const [installments, setInstallments] = useState(1);
  const [sellOn, setSellOn] = useState(0);
  const [releaseDomestic, setReleaseDomestic] = useState(player.marketValue * 2);
  const [releaseInternational, setReleaseInternational] = useState(player.marketValue * 3);
  const [perfBonusFee, setPerfBonusFee] = useState(0);
  const [perfBonusApps, setPerfBonusApps] = useState(25);
  const [goalBonus, setGoalBonus] = useState(0);
  const [assistBonus, setAssistBonus] = useState(0);
  const [autoRenewApps, setAutoRenewApps] = useState(0);

  const [loanFee, setLoanFee] = useState(Math.round(player.marketValue * 0.12));
  const [wageSplit, setWageSplit] = useState(70);
  const [buyOptionFee, setBuyOptionFee] = useState(player.marketValue);
  const [enableTrigger, setEnableTrigger] = useState(true);
  const [minAppearances, setMinAppearances] = useState(20);
  const [minGoals, setMinGoals] = useState(10);
  const [triggerFee, setTriggerFee] = useState(Math.round(player.marketValue * 0.95));

  const userClub = save.world.clubs.find((c) => c.id === save.userClubId);
  if (!userClub) return null;

  const scoutedSet = new Set(save.world.scoutedPlayerIds ?? []);
  const known = isPlayerKnown(player, userClub.id, scoutedSet);
  const ovrRange = getScoutedRange(player.overall, player.id, known);
  const potRange = getScoutedRange(player.potential, `${player.id}:pot`, known);

  const upfront =
    contractType === "permanent" && installments > 1 ? Math.round(fee * 0.4) : contractType === "permanent" ? fee : loanFee;
  const monthlyInstallment =
    contractType === "permanent" && installments > 1
      ? Math.round((fee - upfront) / (installments - 1))
      : 0;

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    if (!userClub) return;
    const ok = await executeAdvancedTransfer({
      playerId: player.id,
      toClubId: userClub.id,
      contractType,
      fee: contractType === "permanent" ? fee : loanFee,
      installments: contractType === "permanent" ? installments : 1,
      sellOnPercentage: sellOn,
      wageSplitPercentage: wageSplit,
      buyOptionFee: contractType === "loan" ? buyOptionFee : null,
      releaseClauseDomestic: contractType === "permanent" ? releaseDomestic : undefined,
      releaseClauseInternational: contractType === "permanent" ? releaseInternational : undefined,
      goalBonus,
      assistBonus,
      autoRenewMinAppearances: autoRenewApps > 0 ? autoRenewApps : null,
      performanceBonus:
        contractType === "permanent" && perfBonusFee > 0
          ? { minAppearances: perfBonusApps > 0 ? perfBonusApps : 20, bonusFee: perfBonusFee }
          : null,
      mandatoryBuyTrigger:
        contractType === "loan" && enableTrigger
          ? {
              minAppearances: minAppearances > 0 ? minAppearances : undefined,
              minGoals: minGoals > 0 ? minGoals : undefined,
              triggerFee,
            }
          : null,
    });
    if (ok) onClose();
  }

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/75 p-4">
      <form
        onSubmit={(e) => void handleSubmit(e)}
        className="w-full max-w-lg space-y-4 rounded-2xl border border-[var(--border-subtle)] bg-[var(--bg-surface)] p-6 shadow-2xl"
      >
        <div className="flex items-start justify-between gap-2">
          <div>
            <h2 className="text-lg font-bold">Negociar: {player.name}</h2>
            <p className="text-xs text-[var(--text-secondary)]">
              {player.primaryPosition} · {player.age} anos · OVR{" "}
              <strong className="text-[var(--text-primary)]">{formatScoutedRange(ovrRange)}</strong> · POT{" "}
              <strong>{formatScoutedRange(potRange)}</strong>
            </p>
          </div>
          <button type="button" onClick={onClose} aria-label="Fechar">
            <X className="h-5 w-5 text-[var(--text-secondary)]" />
          </button>
        </div>

        {!known && (
          <div className="flex items-center justify-between rounded-xl border border-amber-500/30 bg-amber-500/10 px-3 py-2 text-xs">
            <span className="text-amber-200">Atributos ainda em faixa estimada.</span>
            <button
              type="button"
              onClick={() => void quickScoutPlayer(player.id)}
              className="inline-flex items-center gap-1 rounded-md bg-amber-400 px-2.5 py-1 text-[10px] font-bold text-slate-950"
            >
              <Eye className="h-3 w-3" />
              Relatório ({formatMoney(QUICK_SCOUT_COST)})
            </button>
          </div>
        )}

        <div className="grid grid-cols-2 gap-2 text-xs">
          <button
            type="button"
            onClick={() => setContractType("permanent")}
            className={`rounded-lg border py-2 font-bold ${
              contractType === "permanent"
                ? "border-[var(--accent-primary)] bg-[var(--accent-primary)] text-slate-950"
                : "border-[var(--border-subtle)] bg-[var(--bg-elevated)]"
            }`}
          >
            Compra Definitiva
          </button>
          <button
            type="button"
            onClick={() => setContractType("loan")}
            className={`rounded-lg border py-2 font-bold ${
              contractType === "loan"
                ? "border-[var(--accent-secondary)] bg-[var(--accent-secondary)] text-slate-950"
                : "border-[var(--border-subtle)] bg-[var(--bg-elevated)]"
            }`}
          >
            Empréstimo + Gatilho
          </button>
        </div>

        {contractType === "permanent" ? (
          <div className="grid gap-3 text-xs sm:grid-cols-2">
            <div>
              <label className="text-[var(--text-secondary)]">Valor Total (R$)</label>
              <input
                type="number"
                min={0}
                value={fee}
                onChange={(e) => setFee(Math.max(0, Number(e.target.value) || 0))}
                className="mt-1 w-full rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-elevated)] px-3 py-2"
              />
            </div>
            <div>
              <label className="text-[var(--text-secondary)]">Parcelamento</label>
              <CustomSelect
                value={String(installments)}
                onChange={(v) => setInstallments(Number(v))}
                className="mt-1 w-full"
                options={[
                  { value: "1", label: "À vista" },
                  { value: "3", label: "3x (40% entrada)" },
                  { value: "6", label: "6x (40% entrada)" },
                  { value: "12", label: "12x (40% entrada)" },
                ]}
              />
            </div>
            <div>
              <label className="text-[var(--text-secondary)]">% Revenda Futura (0–30%)</label>
              <input
                type="number"
                min={0}
                max={30}
                value={sellOn}
                onChange={(e) => setSellOn(Math.min(30, Math.max(0, Number(e.target.value) || 0)))}
                className="mt-1 w-full rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-elevated)] px-3 py-2"
              />
            </div>
            <div>
              <label className="text-[var(--text-secondary)]">Multa Nacional (R$)</label>
              <input
                type="number"
                min={0}
                value={releaseDomestic}
                onChange={(e) => setReleaseDomestic(Math.max(0, Number(e.target.value) || 0))}
                className="mt-1 w-full rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-elevated)] px-3 py-2"
              />
            </div>
            <div className="sm:col-span-2">
              <label className="text-[var(--text-secondary)]">Multa Internacional (R$)</label>
              <input
                type="number"
                min={0}
                value={releaseInternational}
                onChange={(e) => setReleaseInternational(Math.max(0, Number(e.target.value) || 0))}
                className="mt-1 w-full rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-elevated)] px-3 py-2"
              />
            </div>
            <div>
              <label className="text-[var(--text-secondary)]">Bônus por Meta ao Vendedor (R$)</label>
              <input
                type="number"
                min={0}
                value={perfBonusFee}
                onChange={(e) => setPerfBonusFee(Math.max(0, Number(e.target.value) || 0))}
                className="mt-1 w-full rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-elevated)] px-3 py-2"
              />
            </div>
            <div>
              <label className="text-[var(--text-secondary)]">Meta de Jogos p/ Bônus</label>
              <input
                type="number"
                min={0}
                max={60}
                value={perfBonusApps}
                onChange={(e) => setPerfBonusApps(Math.max(0, Number(e.target.value) || 0))}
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
            <div className="sm:col-span-2">
              <label className="text-[var(--text-secondary)]">Renovação Automática (Jogos, 0=desativado)</label>
              <input
                type="number"
                min={0}
                max={60}
                value={autoRenewApps}
                onChange={(e) => setAutoRenewApps(Math.max(0, Number(e.target.value) || 0))}
                className="mt-1 w-full rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-elevated)] px-3 py-2"
              />
            </div>
          </div>
        ) : (
          <div className="space-y-3 text-xs">
            <div className="grid gap-3 sm:grid-cols-2">
              <div>
                <label className="text-[var(--text-secondary)]">Taxa de Empréstimo (R$)</label>
                <input
                  type="number"
                  min={0}
                  value={loanFee}
                  onChange={(e) => setLoanFee(Math.max(0, Number(e.target.value) || 0))}
                  className="mt-1 w-full rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-elevated)] px-3 py-2"
                />
              </div>
              <div>
                <label className="text-[var(--text-secondary)]">Divisão Salarial (% clube)</label>
                <input
                  type="number"
                  min={20}
                  max={100}
                  value={wageSplit}
                  onChange={(e) => setWageSplit(Math.min(100, Math.max(20, Number(e.target.value) || 100)))}
                  className="mt-1 w-full rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-elevated)] px-3 py-2"
                />
              </div>
            </div>

            <CustomCheckbox
              checked={enableTrigger}
              onChange={setEnableTrigger}
              label="Ativar Obrigação de Compra com Gatilho Automático"
            />

            {enableTrigger ? (
              <div className="grid gap-2 rounded-xl border border-[var(--accent-secondary)]/30 bg-[var(--accent-secondary)]/10 p-3 sm:grid-cols-3">
                <div>
                  <label className="text-[10px] text-[var(--text-secondary)]">Meta Jogos</label>
                  <input
                    type="number"
                    min={0}
                    value={minAppearances}
                    onChange={(e) => setMinAppearances(Math.max(0, Number(e.target.value) || 0))}
                    className="mt-1 w-full rounded border border-[var(--border-subtle)] bg-[var(--bg-surface)] px-2 py-1"
                  />
                </div>
                <div>
                  <label className="text-[10px] text-[var(--text-secondary)]">Meta Gols</label>
                  <input
                    type="number"
                    min={0}
                    value={minGoals}
                    onChange={(e) => setMinGoals(Math.max(0, Number(e.target.value) || 0))}
                    className="mt-1 w-full rounded border border-[var(--border-subtle)] bg-[var(--bg-surface)] px-2 py-1"
                  />
                </div>
                <div>
                  <label className="text-[10px] text-[var(--text-secondary)]">Valor Gatilho</label>
                  <input
                    type="number"
                    min={0}
                    value={triggerFee}
                    onChange={(e) => setTriggerFee(Math.max(0, Number(e.target.value) || 0))}
                    className="mt-1 w-full rounded border border-[var(--border-subtle)] bg-[var(--bg-surface)] px-2 py-1"
                  />
                </div>
              </div>
            ) : (
              <div>
                <label className="text-[var(--text-secondary)]">Opção de Compra (R$)</label>
                <input
                  type="number"
                  min={0}
                  value={buyOptionFee}
                  onChange={(e) => setBuyOptionFee(Math.max(0, Number(e.target.value) || 0))}
                  className="mt-1 w-full rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-elevated)] px-3 py-2"
                />
              </div>
            )}
          </div>
        )}

        <div className="rounded-xl bg-[var(--bg-elevated)] p-3 text-xs">
          <p>
            Entrada imediata: <strong className="text-[var(--accent-primary)]">{formatMoney(upfront)}</strong>{" "}
            · Caixa: <strong>{formatMoney(userClub.finances.balance)}</strong>
          </p>
          {monthlyInstallment > 0 && (
            <p className="mt-0.5 text-[11px] text-[var(--text-secondary)]">
              + {installments - 1} parcelas mensais de {formatMoney(monthlyInstallment)}
            </p>
          )}
        </div>

        <button
          type="submit"
          disabled={userClub.finances.balance < upfront}
          className="w-full rounded-xl bg-[var(--accent-primary)] py-2.5 text-sm font-bold text-slate-950 hover:opacity-90 disabled:opacity-40"
        >
          Confirmar Proposta
        </button>
      </form>
    </div>
  );
}

