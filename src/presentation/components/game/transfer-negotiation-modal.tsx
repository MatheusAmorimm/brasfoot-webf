"use client";

import { useState } from "react";
import {
  AlertCircle,
  ArrowRight,
  Building2,
  Eye,
  Handshake,
  UserCheck,
  X,
} from "lucide-react";
import type {
  GameCommandResponseDto,
  MarketPlayerListingDto,
} from "@/application/dtos/game-view.dto";
import type { GameSave } from "@/domain/entities/save";
import { ClubBadge } from "@/presentation/components/club-badge";
import { CustomCheckbox } from "@/presentation/components/ui/custom-checkbox";
import { CustomSelect } from "@/presentation/components/ui/custom-select";
import { formatMoney, getPositionBadgeClass } from "@/presentation/lib/format";
import { useGameStore } from "@/presentation/stores/game-store";

interface TransferNegotiationModalProps {
  readonly save: GameSave;
  readonly listing: MarketPlayerListingDto;
  readonly onClose: () => void;
}

const LISTING_LABEL: Readonly<Record<MarketPlayerListingDto["listingStatus"], string>> = {
  transfer_listed: "Colocado à Venda",
  loan_listed: "Disponível para Empréstimo",
  free_agent: "Agente Livre",
  not_listed: "Não está à venda",
};

const WILLINGNESS_STYLE: Readonly<
  Record<MarketPlayerListingDto["willingnessLevel"], { label: string; cls: string; bar: string }>
> = {
  eager: { label: "Muito interessado", cls: "text-emerald-300", bar: "bg-emerald-400" },
  open: { label: "Aberto a negociar", cls: "text-sky-300", bar: "bg-sky-400" },
  hesitant: { label: "Hesitante", cls: "text-amber-300", bar: "bg-amber-400" },
  reluctant: { label: "Relutante", cls: "text-rose-300", bar: "bg-rose-400" },
};

export function TransferNegotiationModal({
  save,
  listing,
  onClose,
}: TransferNegotiationModalProps) {
  const dispatchCommand = useGameStore((s) => s.dispatchCommand);
  const dispatchCommandWithResult = useGameStore((s) => s.dispatchCommandWithResult);
  const gameView = useGameStore((s) => s.gameView);
  const quickScoutCost = gameView?.scoutCosts.quickScoutCost ?? 50_000;

  const isFreeAgent = listing.listingStatus === "free_agent";
  const isRealistic = save.gameMode === "realistic";

  const [step, setStep] = useState<"club" | "player">(isFreeAgent ? "player" : "club");
  const [contractType, setContractType] = useState<"permanent" | "loan">(
    !isFreeAgent && listing.listingStatus === "loan_listed" ? "loan" : "permanent",
  );

  // Stage 1: Club Terms
  const [fee, setFee] = useState(isFreeAgent ? 0 : listing.askingFeeFair);
  const [installments, setInstallments] = useState(1);
  const [sellOn, setSellOn] = useState(0);
  const [perfBonusFee, setPerfBonusFee] = useState(0);
  const [perfBonusApps, setPerfBonusApps] = useState(25);

  const [loanFee, setLoanFee] = useState(listing.loanFeeFair);
  const [wageSplit, setWageSplit] = useState(75);
  const [buyOptionFee, setBuyOptionFee] = useState(listing.askingFeeFair);
  const [enableTrigger, setEnableTrigger] = useState(false);
  const [minAppearances, setMinAppearances] = useState(20);
  const [minGoals, setMinGoals] = useState(10);
  const [triggerFee, setTriggerFee] = useState(Math.round(listing.askingFeeFair * 0.95));

  // Stage 2: Player Personal Terms (Salary & Signing Bonus / Luvas)
  const [squadRole, setSquadRole] = useState<"key" | "starter" | "rotation" | "prospect">(
    listing.listingStatus === "loan_listed" ? "prospect" : "starter",
  );
  const [contractYears, setContractYears] = useState(3);
  const [offeredWage, setOfferedWage] = useState(listing.demandedWage);
  const [signingBonus, setSigningBonus] = useState(listing.demandedSigningBonus);
  const [goalBonus, setGoalBonus] = useState(0);
  const [assistBonus, setAssistBonus] = useState(0);
  const [releaseDomestic, setReleaseDomestic] = useState(Math.max(500_000, listing.marketValue * 2));
  const [releaseInternational, setReleaseInternational] = useState(
    Math.max(1_000_000, listing.marketValue * 3),
  );

  const [feedback, setFeedback] = useState<{
    message: string;
    counterOffer?: GameCommandResponseDto["counterOffer"];
  } | null>(null);
  const [submitting, setSubmitting] = useState(false);

  const userClub = save.world.clubs.find((c) => c.id === save.userClubId);
  if (!userClub) return null;

  const willStyle = WILLINGNESS_STYLE[listing.willingnessLevel];
  const upfrontClub =
    isFreeAgent
      ? 0
      : contractType === "permanent"
        ? installments > 1
          ? Math.round(fee * 0.4)
          : fee
        : loanFee;
  const monthlyInstallment =
    !isFreeAgent && contractType === "permanent" && installments > 1
      ? Math.round((fee - upfrontClub) / (installments - 1))
      : 0;
  const totalImmediate = upfrontClub + signingBonus;
  const canAfford = userClub.finances.balance >= totalImmediate;

  const applyCounterOffer = () => {
    const co = feedback?.counterOffer;
    if (!co) return;
    if (co.stage === "club" && co.suggestedFee !== undefined) {
      if (contractType === "loan") setLoanFee(co.suggestedFee);
      else setFee(co.suggestedFee);
      setStep("club");
    }
    if (co.stage === "player") {
      if (co.suggestedWage !== undefined) setOfferedWage(co.suggestedWage);
      if (co.suggestedSigningBonus !== undefined) setSigningBonus(co.suggestedSigningBonus);
      setStep("player");
    }
    setFeedback(null);
  };

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    if (!userClub || submitting) return;
    setSubmitting(true);
    setFeedback(null);

    const res = await dispatchCommandWithResult({
      type: "negotiate_transfer",
      input: {
        playerId: listing.playerId,
        toClubId: userClub.id,
        contractType: isFreeAgent ? "permanent" : contractType,
        fee: isFreeAgent ? 0 : contractType === "permanent" ? fee : loanFee,
        installments: isRealistic && !isFreeAgent && contractType === "permanent" ? installments : 1,
        sellOnPercentage: isFreeAgent ? 0 : sellOn,
        wageSplitPercentage: wageSplit,
        buyOptionFee: !isFreeAgent && contractType === "loan" ? buyOptionFee : null,
        releaseClauseDomestic: contractType === "permanent" ? releaseDomestic : undefined,
        releaseClauseInternational:
          contractType === "permanent" ? releaseInternational : undefined,
        goalBonus,
        assistBonus,
        offeredWage,
        signingBonus,
        contractYears,
        squadRole,
        enforceNegotiation: true,
        performanceBonus:
          !isFreeAgent && contractType === "permanent" && perfBonusFee > 0
            ? { minAppearances: perfBonusApps > 0 ? perfBonusApps : 20, bonusFee: perfBonusFee }
            : null,
        mandatoryBuyTrigger:
          !isFreeAgent && contractType === "loan" && enableTrigger
            ? {
                minAppearances: minAppearances > 0 ? minAppearances : undefined,
                minGoals: minGoals > 0 ? minGoals : undefined,
                triggerFee,
              }
            : null,
      },
    });

    setSubmitting(false);
    if (res.ok) {
      onClose();
      return;
    }

    setFeedback({
      message: res.error ?? "Proposta recusada.",
      counterOffer: res.counterOffer,
    });
    if (res.counterOffer?.stage === "club") setStep("club");
    if (res.counterOffer?.stage === "player") setStep("player");
  }

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/80 p-4 backdrop-blur-sm">
      <form
        onSubmit={(e) => void handleSubmit(e)}
        className="flex max-h-[93vh] w-full max-w-2xl flex-col overflow-hidden rounded-2xl border border-[var(--border-subtle)] bg-[var(--bg-surface)] shadow-2xl"
      >
        {/* Cinematic FIFA/PES Negotiation Header */}
        <div className="relative overflow-hidden border-b border-white/10 p-5">
          <div
            className="absolute inset-0 bg-cover bg-center opacity-40"
            style={{ backgroundImage: "url('/assets/backgrounds/transfer-room.jpg')" }}
          />
          <div className="absolute inset-0 bg-gradient-to-r from-slate-950/95 via-slate-950/85 to-slate-950/70" />

          <div className="relative z-10 flex items-start justify-between gap-3">
            <div className="space-y-1.5">
              <div className="flex flex-wrap items-center gap-2">
                <span
                  className={`rounded border px-1.5 py-0.5 text-[10px] font-bold ${getPositionBadgeClass(listing.primaryPosition)}`}
                >
                  {listing.primaryPosition}
                </span>
                <h2 className="text-xl font-black text-white">{listing.name}</h2>
                <span className="rounded bg-black/60 px-2 py-0.5 font-mono text-xs font-black text-amber-300">
                  OVR {listing.ovrLabel}
                </span>
              </div>

              <div className="flex flex-wrap items-center gap-2.5 text-xs text-slate-300">
                <span className="inline-flex items-center gap-1.5">
                  <ClubBadge
                    assetKey={listing.clubAssetKey}
                    name={listing.clubName}
                    primaryColor={listing.clubPrimaryColor}
                    secondaryColor={listing.clubSecondaryColor}
                    size={18}
                  />
                  {listing.clubName}
                </span>
                <span>· {listing.age} anos · {listing.nationalityCode}</span>
                <span>· POT {listing.potLabel}</span>
                <span className="rounded-full border border-white/15 bg-white/10 px-2 py-px text-[10px] font-bold text-white">
                  {LISTING_LABEL[listing.listingStatus]}
                </span>
              </div>

              {/* Willingness meter + Reasons */}
              <div className="flex flex-wrap items-center gap-2 pt-1 text-[10px]">
                <span className={`font-bold ${willStyle.cls}`}>
                  Vontade de sair: {willStyle.label} ({listing.willingnessScore}%)
                </span>
                <div className="h-1.5 w-24 overflow-hidden rounded-full bg-slate-800">
                  <div
                    className={`h-full ${willStyle.bar}`}
                    style={{ width: `${listing.willingnessScore}%` }}
                  />
                </div>
                {listing.willingnessReasons.slice(0, 2).map((r) => (
                  <span
                    key={r}
                    className="rounded bg-black/45 px-1.5 py-px text-[9px] text-slate-200"
                  >
                    {r}
                  </span>
                ))}
              </div>
            </div>

            <button
              type="button"
              onClick={onClose}
              aria-label="Fechar"
              className="rounded-lg border border-white/15 bg-black/40 p-1.5 text-slate-300 hover:text-white"
            >
              <X className="h-4 w-4" />
            </button>
          </div>
        </div>

        {/* Stepper Tabs */}
        <div className="grid grid-cols-2 gap-2 border-b border-[var(--border-subtle)] bg-[var(--bg-elevated)]/60 p-2.5 text-xs">
          <button
            type="button"
            disabled={isFreeAgent}
            onClick={() => setStep("club")}
            className={`inline-flex items-center justify-center gap-1.5 rounded-xl border py-2 font-bold transition ${
              step === "club"
                ? "border-[var(--accent-primary)] bg-[var(--accent-primary)] text-slate-950"
                : "border-[var(--border-subtle)] bg-[var(--bg-surface)] text-[var(--text-secondary)]"
            } disabled:opacity-50`}
          >
            <Building2 className="h-3.5 w-3.5" />
            {isFreeAgent ? "1. Agente Livre (R$ 0)" : "1. Acordo com o Clube"}
          </button>
          <button
            type="button"
            onClick={() => setStep("player")}
            className={`inline-flex items-center justify-center gap-1.5 rounded-xl border py-2 font-bold transition ${
              step === "player"
                ? "border-[var(--accent-secondary)] bg-[var(--accent-secondary)] text-slate-950"
                : "border-[var(--border-subtle)] bg-[var(--bg-surface)] text-[var(--text-secondary)]"
            }`}
          >
            <UserCheck className="h-3.5 w-3.5" />
            2. Salário &amp; Luvas
          </button>
        </div>

        {/* Body */}
        <div className="flex-1 space-y-4 overflow-y-auto p-5 text-xs">
          {!listing.known && isRealistic && (
            <div className="flex items-center justify-between rounded-xl border border-amber-500/30 bg-amber-500/10 px-3 py-2">
              <span className="text-amber-200">Atributos ainda em faixa estimada.</span>
              <button
                type="button"
                onClick={() =>
                  void dispatchCommand({ type: "quick_scout_player", playerId: listing.playerId })
                }
                className="inline-flex items-center gap-1 rounded-md bg-amber-400 px-2.5 py-1 text-[10px] font-bold text-slate-950"
              >
                <Eye className="h-3 w-3" />
                Relatório ({formatMoney(quickScoutCost)})
              </button>
            </div>
          )}

          {feedback && (
            <div className="space-y-2 rounded-xl border border-rose-500/50 bg-rose-950/70 p-3 text-rose-100">
              <div className="flex items-start gap-2">
                <AlertCircle className="mt-0.5 h-4 w-4 shrink-0 text-rose-400" />
                <p className="font-semibold">{feedback.message}</p>
              </div>
              {feedback.counterOffer && (
                <div className="flex flex-wrap items-center justify-between gap-2 border-t border-rose-400/25 pt-2 text-[11px]">
                  <span>
                    Contraproposta:{" "}
                    {feedback.counterOffer.suggestedFee !== undefined && (
                      <strong>Taxa {formatMoney(feedback.counterOffer.suggestedFee)}</strong>
                    )}
                    {feedback.counterOffer.suggestedWage !== undefined && (
                      <strong>Salário {formatMoney(feedback.counterOffer.suggestedWage)}</strong>
                    )}
                    {feedback.counterOffer.suggestedSigningBonus !== undefined && (
                      <strong> · Luvas {formatMoney(feedback.counterOffer.suggestedSigningBonus)}</strong>
                    )}
                  </span>
                  <button
                    type="button"
                    onClick={applyCounterOffer}
                    className="rounded-lg bg-amber-400 px-3 py-1 font-bold text-slate-950 hover:bg-amber-300"
                  >
                    Aplicar contraproposta
                  </button>
                </div>
              )}
            </div>
          )}

          {step === "club" && !isFreeAgent && (
            <div className="space-y-3">
              <div className="grid grid-cols-2 gap-2">
                <button
                  type="button"
                  onClick={() => setContractType("permanent")}
                  className={`rounded-lg border py-2 font-bold ${
                    contractType === "permanent"
                      ? "border-[var(--accent-primary)] bg-[var(--accent-primary)]/20 text-[var(--accent-primary)]"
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
                      ? "border-[var(--accent-secondary)] bg-[var(--accent-secondary)]/20 text-[var(--accent-secondary)]"
                      : "border-[var(--border-subtle)] bg-[var(--bg-elevated)]"
                  }`}
                >
                  Empréstimo
                </button>
              </div>

              {contractType === "permanent" ? (
                <div className="grid gap-3 sm:grid-cols-2">
                  <div>
                    <label className="text-[var(--text-secondary)]">
                      Proposta ao Clube (pedida ~{formatMoney(listing.askingFeeFair)})
                    </label>
                    <input
                      type="number"
                      min={0}
                      value={fee}
                      onChange={(e) => setFee(Math.max(0, Number(e.target.value) || 0))}
                      className="mt-1 w-full rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-elevated)] px-3 py-2"
                    />
                  </div>
                  {isRealistic && (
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
                  )}
                  <div>
                    <label className="text-[var(--text-secondary)]">
                      % Revenda Futura (0–30%)
                    </label>
                    <input
                      type="number"
                      min={0}
                      max={30}
                      value={sellOn}
                      onChange={(e) =>
                        setSellOn(Math.min(30, Math.max(0, Number(e.target.value) || 0)))
                      }
                      className="mt-1 w-full rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-elevated)] px-3 py-2"
                    />
                  </div>
                  <div>
                    <label className="text-[var(--text-secondary)]">
                      Bônus por Meta ao Clube (R$)
                    </label>
                    <input
                      type="number"
                      min={0}
                      value={perfBonusFee}
                      onChange={(e) => setPerfBonusFee(Math.max(0, Number(e.target.value) || 0))}
                      className="mt-1 w-full rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-elevated)] px-3 py-2"
                    />
                  </div>
                  {perfBonusFee > 0 && (
                    <div>
                      <label className="text-[var(--text-secondary)]">Meta de Jogos</label>
                      <input
                        type="number"
                        min={5}
                        max={60}
                        value={perfBonusApps}
                        onChange={(e) => setPerfBonusApps(Math.max(5, Number(e.target.value) || 20))}
                        className="mt-1 w-full rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-elevated)] px-3 py-2"
                      />
                    </div>
                  )}
                </div>
              ) : (
                <div className="space-y-3">
                  <div className="grid gap-3 sm:grid-cols-2">
                    <div>
                      <label className="text-[var(--text-secondary)]">
                        Taxa de Empréstimo (pedida ~{formatMoney(listing.loanFeeFair)})
                      </label>
                      <input
                        type="number"
                        min={0}
                        value={loanFee}
                        onChange={(e) => setLoanFee(Math.max(0, Number(e.target.value) || 0))}
                        className="mt-1 w-full rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-elevated)] px-3 py-2"
                      />
                    </div>
                    <div>
                      <label className="text-[var(--text-secondary)]">
                        Divisão Salarial (% pago por você)
                      </label>
                      <input
                        type="number"
                        min={20}
                        max={100}
                        value={wageSplit}
                        onChange={(e) =>
                          setWageSplit(Math.min(100, Math.max(20, Number(e.target.value) || 100)))
                        }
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
                        <label className="text-[10px] text-[var(--text-secondary)]">
                          Meta Jogos
                        </label>
                        <input
                          type="number"
                          min={0}
                          value={minAppearances}
                          onChange={(e) =>
                            setMinAppearances(Math.max(0, Number(e.target.value) || 0))
                          }
                          className="mt-1 w-full rounded border border-[var(--border-subtle)] bg-[var(--bg-surface)] px-2 py-1"
                        />
                      </div>
                      <div>
                        <label className="text-[10px] text-[var(--text-secondary)]">
                          Meta Gols
                        </label>
                        <input
                          type="number"
                          min={0}
                          value={minGoals}
                          onChange={(e) => setMinGoals(Math.max(0, Number(e.target.value) || 0))}
                          className="mt-1 w-full rounded border border-[var(--border-subtle)] bg-[var(--bg-surface)] px-2 py-1"
                        />
                      </div>
                      <div>
                        <label className="text-[10px] text-[var(--text-secondary)]">
                          Valor Gatilho
                        </label>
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
                      <label className="text-[var(--text-secondary)]">
                        Opção de Compra Futura (R$)
                      </label>
                      <input
                        type="number"
                        min={0}
                        value={buyOptionFee}
                        onChange={(e) =>
                          setBuyOptionFee(Math.max(0, Number(e.target.value) || 0))
                        }
                        className="mt-1 w-full rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-elevated)] px-3 py-2"
                      />
                    </div>
                  )}
                </div>
              )}
            </div>
          )}

          {step === "player" && (
            <div className="grid gap-3 sm:grid-cols-2">
              <div>
                <label className="text-[var(--text-secondary)]">Papel Prometido no Elenco</label>
                <CustomSelect
                  value={squadRole}
                  onChange={(v) =>
                    setSquadRole(v as "key" | "starter" | "rotation" | "prospect")
                  }
                  className="mt-1 w-full"
                  options={[
                    { value: "key", label: "Craque / Protagonista" },
                    { value: "starter", label: "Titular" },
                    { value: "rotation", label: "Rodízio" },
                    { value: "prospect", label: "Promessa" },
                  ]}
                />
              </div>

              <div>
                <label className="text-[var(--text-secondary)]">Duração do Contrato</label>
                <CustomSelect
                  value={String(contractYears)}
                  onChange={(v) => setContractYears(Number(v))}
                  className="mt-1 w-full"
                  options={[
                    { value: "1", label: "1 temporada" },
                    { value: "2", label: "2 temporadas" },
                    { value: "3", label: "3 temporadas" },
                    { value: "4", label: "4 temporadas" },
                    { value: "5", label: "5 temporadas" },
                  ]}
                />
              </div>

              <div>
                <label className="text-[var(--text-secondary)]">
                  Salário Mensal (pedido ~{formatMoney(listing.demandedWage)})
                </label>
                <input
                  type="number"
                  min={1000}
                  step={1000}
                  value={offeredWage}
                  onChange={(e) => setOfferedWage(Math.max(1000, Number(e.target.value) || 1000))}
                  className="mt-1 w-full rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-elevated)] px-3 py-2"
                />
              </div>

              <div>
                <label className="text-[var(--text-secondary)]">
                  Luvas na Assinatura (pedido ~{formatMoney(listing.demandedSigningBonus)})
                </label>
                <input
                  type="number"
                  min={0}
                  step={10000}
                  value={signingBonus}
                  onChange={(e) => setSigningBonus(Math.max(0, Number(e.target.value) || 0))}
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

              {contractType === "permanent" && (
                <>
                  <div>
                    <label className="text-[var(--text-secondary)]">Multa Nacional (R$)</label>
                    <input
                      type="number"
                      min={0}
                      value={releaseDomestic}
                      onChange={(e) =>
                        setReleaseDomestic(Math.max(0, Number(e.target.value) || 0))
                      }
                      className="mt-1 w-full rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-elevated)] px-3 py-2"
                    />
                  </div>
                  <div>
                    <label className="text-[var(--text-secondary)]">
                      Multa Internacional (R$)
                    </label>
                    <input
                      type="number"
                      min={0}
                      value={releaseInternational}
                      onChange={(e) =>
                        setReleaseInternational(Math.max(0, Number(e.target.value) || 0))
                      }
                      className="mt-1 w-full rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-elevated)] px-3 py-2"
                    />
                  </div>
                </>
              )}
            </div>
          )}
        </div>

        {/* Financial Summary & Action Footer */}
        <div className="space-y-3 border-t border-[var(--border-subtle)] bg-[var(--bg-elevated)]/60 p-4 text-xs">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div>
              <p>
                Clube: <strong>{formatMoney(upfrontClub)}</strong> · Luvas:{" "}
                <strong>{formatMoney(signingBonus)}</strong> · Total imediato:{" "}
                <strong className={canAfford ? "text-[var(--accent-primary)]" : "text-rose-400"}>
                  {formatMoney(totalImmediate)}
                </strong>
              </p>
              <p className="mt-0.5 text-[10px] text-[var(--text-secondary)]">
                Caixa atual: {formatMoney(userClub.finances.balance)}
                {monthlyInstallment > 0 &&
                  ` · +${installments - 1}x de ${formatMoney(monthlyInstallment)}`}
              </p>
            </div>

            {step === "club" && !isFreeAgent ? (
              <button
                type="button"
                onClick={() => setStep("player")}
                className="inline-flex items-center gap-1.5 rounded-xl bg-[var(--accent-secondary)] px-5 py-2.5 text-xs font-black text-slate-950 hover:opacity-90"
              >
                Avançar p/ Salário &amp; Luvas
                <ArrowRight className="h-3.5 w-3.5" />
              </button>
            ) : (
              <button
                type="submit"
                disabled={!canAfford || submitting}
                className="inline-flex items-center gap-1.5 rounded-xl bg-[var(--accent-primary)] px-6 py-2.5 text-xs font-black text-slate-950 hover:opacity-90 disabled:opacity-40"
              >
                <Handshake className="h-4 w-4" />
                {submitting ? "Negociando..." : "Enviar Proposta Oficial"}
              </button>
            )}
          </div>
        </div>
      </form>
    </div>
  );
}
