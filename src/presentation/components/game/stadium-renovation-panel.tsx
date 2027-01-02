"use client";

import { useMemo, useState } from "react";
import {
  AlertTriangle,
  Building2,
  CheckCircle2,
  Hammer,
  MapPin,
  Store,
  Users,
  Wrench,
} from "lucide-react";
import type {
  Club,
  StadiumMaterialTier,
  StadiumPitchType,
  StadiumProfile,
} from "@/domain/entities/club";
import { StadiumPreview } from "@/presentation/components/ui/asset-image";
import { formatDatePtBr, formatMoney } from "@/presentation/lib/format";
import {
  UI_MATERIAL_OPTIONS,
  UI_MAX_STADIUM_CAPACITY,
  UI_MAX_STADIUM_SHOPS,
  UI_MAX_STADIUM_VIP_BOXES,
  UI_PITCH_OPTIONS,
  UI_STADIUM_CONTRACTORS,
  estimateUiStadiumQuote,
  type UiTemporaryVenueOffer,
} from "@/presentation/lib/stadium-catalog";
import { useGameStore } from "@/presentation/stores/game-store";

interface StadiumRenovationPanelProps {
  readonly club: Club;
  readonly stadiumLevel: number;
  readonly stadiumTierLabel: string;
  readonly profile: StadiumProfile;
  readonly temporaryVenueOffers: readonly UiTemporaryVenueOffer[];
  readonly activeProjectProgress: {
    readonly percent: number;
    readonly daysRemaining: number;
  } | null;
  readonly pitchRepairCost: number;
}

const SEAT_CHOICES = [0, 2_000, 5_000, 10_000, 15_000, 25_000] as const;
const SHOP_CHOICES = [0, 2, 4, 6, 10] as const;
const VIP_CHOICES = [0, 2, 4, 6, 10] as const;

export function StadiumRenovationPanel({
  club,
  stadiumLevel,
  stadiumTierLabel,
  profile,
  temporaryVenueOffers,
  activeProjectProgress,
  pitchRepairCost,
}: StadiumRenovationPanelProps) {
  const dispatchCommand = useGameStore((s) => s.dispatchCommand);

  const [contractorId, setContractorId] = useState(UI_STADIUM_CONTRACTORS[1]!.id);
  const [addSeats, setAddSeats] = useState(0);
  const [addShops, setAddShops] = useState(0);
  const [addVipBoxes, setAddVipBoxes] = useState(0);
  const [targetPitchType, setTargetPitchType] = useState<StadiumPitchType>(profile.pitchType);
  const [targetMaterialTier, setTargetMaterialTier] = useState<StadiumMaterialTier>(
    profile.materialTier,
  );
  const [selectedVenueId, setSelectedVenueId] = useState<string>(
    temporaryVenueOffers[0]?.venueId ?? "",
  );
  const [submitting, setSubmitting] = useState(false);

  const currentPitch =
    UI_PITCH_OPTIONS.find((p) => p.id === profile.pitchType) ?? UI_PITCH_OPTIONS[0]!;
  const currentMaterial =
    UI_MATERIAL_OPTIONS.find((m) => m.id === profile.materialTier) ?? UI_MATERIAL_OPTIONS[0]!;

  const quote = useMemo(
    () =>
      estimateUiStadiumQuote({
        currentCapacity: club.stadiumCapacity,
        reputation: club.reputation,
        profile,
        contractorId,
        addSeats,
        addShops,
        addVipBoxes,
        targetPitchType,
        targetMaterialTier,
      }),
    [
      club.stadiumCapacity,
      club.reputation,
      profile,
      contractorId,
      addSeats,
      addShops,
      addVipBoxes,
      targetPitchType,
      targetMaterialTier,
    ],
  );

  const handleStartProject = async () => {
    if (!quote.valid || submitting || club.finances.balance < quote.totalCost) return;
    setSubmitting(true);
    try {
      await dispatchCommand({
        type: "start_stadium_renovation",
        input: {
          contractorId,
          addSeats,
          addShops,
          addVipBoxes,
          targetPitchType,
          targetMaterialTier,
          temporaryVenueId: quote.requiresRelocation ? selectedVenueId || undefined : undefined,
        },
      });
      setAddSeats(0);
      setAddShops(0);
      setAddVipBoxes(0);
    } finally {
      setSubmitting(false);
    }
  };

  const handleNegotiateLease = async (venueId: string) => {
    if (submitting) return;
    setSubmitting(true);
    try {
      await dispatchCommand({
        type: "negotiate_temporary_stadium",
        venueId,
      });
    } finally {
      setSubmitting(false);
    }
  };

  const maxSeatsRemaining = Math.max(0, UI_MAX_STADIUM_CAPACITY - club.stadiumCapacity);
  const maxShopsRemaining = Math.max(0, UI_MAX_STADIUM_SHOPS - profile.foodShopsCount);
  const maxVipRemaining = Math.max(0, UI_MAX_STADIUM_VIP_BOXES - profile.vipBoxesCount);

  return (
    <section className="space-y-4 rounded-2xl border border-[var(--border-subtle)] bg-[var(--bg-surface)] p-5 shadow">
      {/* Header & Arena Preview */}
      <div className="grid gap-4 lg:grid-cols-12 lg:items-center">
        <div className="lg:col-span-5">
          <StadiumPreview
            level={stadiumLevel}
            name={club.stadiumNamingRights ?? club.stadiumName}
            capacity={club.stadiumCapacity}
          />
        </div>

        <div className="space-y-3 lg:col-span-7">
          <div className="flex flex-wrap items-start justify-between gap-2">
            <div>
              <p className="inline-flex items-center gap-1.5 text-[11px] font-bold uppercase tracking-wider text-[var(--accent-primary)]">
                <Building2 className="h-3.5 w-3.5" />
                Complexo do Estádio · Nível {stadiumLevel}/5 ({stadiumTierLabel})
              </p>
              <h3 className="text-lg font-black text-[var(--text-primary)]">
                {club.stadiumNamingRights ?? club.stadiumName}
              </h3>
            </div>

            <button
              type="button"
              disabled={club.pitchCondition >= 100 || club.finances.balance < pitchRepairCost}
              onClick={() => void dispatchCommand({ type: "repair_pitch" })}
              className="inline-flex items-center gap-1.5 rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-elevated)] px-3 py-1.5 text-[11px] font-bold text-[var(--accent-primary)] transition hover:border-[var(--accent-primary)] disabled:opacity-40"
            >
              <Wrench className="h-3.5 w-3.5" />
              Manutenção Gramado ({club.pitchCondition}% · {formatMoney(pitchRepairCost)})
            </button>
          </div>

          <div className="grid grid-cols-2 gap-2.5 sm:grid-cols-4">
            <div className="rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-elevated)]/60 p-2.5">
              <p className="inline-flex items-center gap-1 text-[10px] text-[var(--text-secondary)]">
                <Users className="h-3 w-3" />
                Capacidade
              </p>
              <p className="mt-0.5 text-sm font-black">
                {club.stadiumCapacity.toLocaleString("pt-BR")}
              </p>
            </div>
            <div className="rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-elevated)]/60 p-2.5">
              <p className="inline-flex items-center gap-1 text-[10px] text-[var(--text-secondary)]">
                <Store className="h-3 w-3" />
                Lojas &amp; Praça
              </p>
              <p className="mt-0.5 text-sm font-black">
                {profile.foodShopsCount}{" "}
                <span className="text-[10px] font-normal text-emerald-300">
                  ({Math.round(profile.shopCommissionRate * 100)}%)
                </span>
              </p>
            </div>
            <div className="rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-elevated)]/60 p-2.5">
              <p className="text-[10px] text-[var(--text-secondary)]">Camarotes VIP</p>
              <p className="mt-0.5 text-sm font-black">{profile.vipBoxesCount}</p>
            </div>
            <div className="rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-elevated)]/60 p-2.5">
              <p className="text-[10px] text-[var(--text-secondary)]">Estrutura</p>
              <p className="mt-0.5 truncate text-xs font-black text-[var(--accent-secondary)]">
                {currentMaterial.label}
              </p>
              <p className="truncate text-[10px] text-[var(--text-secondary)]">
                {currentPitch.label}
              </p>
            </div>
          </div>
        </div>
      </div>

      {/* ACTIVE CONSTRUCTION STATE */}
      {profile.activeProject ? (
        <div className="space-y-4 rounded-2xl border border-amber-400/45 bg-amber-500/10 p-4">
          <div className="flex flex-wrap items-start justify-between gap-3">
            <div className="space-y-1">
              <p className="inline-flex items-center gap-1.5 text-xs font-black uppercase tracking-wider text-amber-300">
                <Hammer className="h-4 w-4" />
                Estádio em Obras!
              </p>
              <p className="text-sm font-bold text-[var(--text-primary)]">
                {profile.activeProject.title}
              </p>
              <p className="text-xs text-[var(--text-secondary)]">
                Empreiteira: <strong>{profile.activeProject.contractorName}</strong> · Entrega prevista:{" "}
                <strong>{formatDatePtBr(profile.activeProject.completionDate)}</strong>
              </p>
            </div>
            <div className="rounded-xl border border-amber-400/40 bg-slate-950/60 px-3 py-2 text-right">
              <p className="text-[10px] text-amber-200">Restam</p>
              <p className="font-mono text-lg font-black text-amber-300">
                {activeProjectProgress?.daysRemaining ?? profile.activeProject.durationDays} dia(s)
              </p>
            </div>
          </div>

          <div className="space-y-1">
            <div className="flex justify-between text-[11px]">
              <span className="text-[var(--text-secondary)]">Progresso da obra</span>
              <strong className="font-mono text-amber-300">
                {activeProjectProgress?.percent ?? 0}%
              </strong>
            </div>
            <div className="h-2.5 w-full overflow-hidden rounded-full bg-slate-950/70">
              <div
                className="h-full bg-gradient-to-r from-amber-500 to-emerald-400 transition-all"
                style={{ width: `${activeProjectProgress?.percent ?? 0}%` }}
              />
            </div>
          </div>

          {/* Temporary Venue Negotiation */}
          {profile.activeProject.requiresRelocation && (
            <div className="space-y-2.5 border-t border-amber-400/30 pt-3">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <p className="inline-flex items-center gap-1.5 text-xs font-bold text-[var(--text-primary)]">
                  <MapPin className="h-4 w-4 text-sky-400" />
                  Estádio Temporário (Interdição Ativa)
                </p>
                {profile.temporaryLease ? (
                  <span className="inline-flex items-center gap-1 rounded-full border border-emerald-400/40 bg-emerald-500/20 px-2.5 py-0.5 text-[10px] font-bold text-emerald-300">
                    <CheckCircle2 className="h-3 w-3" />
                    Mandando em: {profile.temporaryLease.venueName}
                  </span>
                ) : (
                  <span className="inline-flex items-center gap-1 rounded-full border border-rose-400/40 bg-rose-500/20 px-2.5 py-0.5 text-[10px] font-bold text-rose-300">
                    <AlertTriangle className="h-3 w-3" />
                    Usando Estádio Municipal emergencial
                  </span>
                )}
              </div>

              <div className="grid gap-2 sm:grid-cols-2 lg:grid-cols-4">
                {temporaryVenueOffers.map((venue) => {
                  const isCurrent = profile.temporaryLease?.venueId === venue.venueId;
                  return (
                    <button
                      key={venue.venueId}
                      type="button"
                      disabled={submitting || isCurrent}
                      onClick={() => void handleNegotiateLease(venue.venueId)}
                      className={`rounded-xl border p-3 text-left text-xs transition ${
                        isCurrent
                          ? "border-emerald-400 bg-emerald-500/15"
                          : "border-[var(--border-subtle)] bg-slate-950/60 hover:border-sky-400/70"
                      }`}
                    >
                      <p className="truncate font-bold text-[var(--text-primary)]">
                        {venue.venueName}
                      </p>
                      <p className="text-[10px] text-[var(--text-secondary)]">
                        {venue.ownerClubName} · {venue.capacity.toLocaleString("pt-BR")} lug.
                      </p>
                      <p className="mt-1.5 font-mono text-[10px] text-amber-300">
                        {formatMoney(venue.matchFee)}/jogo + {venue.gateSharePercent}% renda
                      </p>
                      <p className="mt-1 text-[10px] font-bold text-sky-300">
                        {isCurrent ? "Contrato ativo" : "Negociar acordo"}
                      </p>
                    </button>
                  );
                })}
              </div>
            </div>
          )}
        </div>
      ) : (
        /* PROJECT CONFIGURATOR */
        <div className="space-y-4 border-t border-[var(--border-subtle)] pt-4">
          <div className="grid gap-4 lg:grid-cols-3">
            {/* Arquibancada */}
            <div className="space-y-2 rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-elevated)]/40 p-3.5">
              <div className="flex items-center justify-between text-xs">
                <span className="font-bold">Arquibancada (+lugares)</span>
                <span className="text-[10px] text-[var(--text-secondary)]">
                  Máx +{maxSeatsRemaining.toLocaleString("pt-BR")}
                </span>
              </div>
              <div className="grid grid-cols-3 gap-1.5">
                {SEAT_CHOICES.map((val) => (
                  <button
                    key={val}
                    type="button"
                    disabled={val > maxSeatsRemaining}
                    onClick={() => setAddSeats(val)}
                    className={`rounded-lg border py-1.5 font-mono text-[11px] font-bold transition ${
                      addSeats === val
                        ? "border-[var(--accent-primary)] bg-[var(--accent-primary)] text-slate-950"
                        : "border-[var(--border-subtle)] bg-[var(--bg-surface)] text-[var(--text-primary)] hover:border-[var(--accent-primary)]/60"
                    } disabled:opacity-35`}
                  >
                    {val === 0 ? "0" : `+${val / 1000}k`}
                  </button>
                ))}
              </div>
            </div>

            {/* Lojas & Praça de Alimentação */}
            <div className="space-y-2 rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-elevated)]/40 p-3.5">
              <div className="flex items-center justify-between text-xs">
                <span className="font-bold">Lojas &amp; Alimentação</span>
                <span className="text-[10px] text-emerald-300">
                  Comissão {Math.round(profile.shopCommissionRate * 100)}%
                </span>
              </div>
              <div className="grid grid-cols-5 gap-1.5">
                {SHOP_CHOICES.map((val) => (
                  <button
                    key={val}
                    type="button"
                    disabled={val > maxShopsRemaining}
                    onClick={() => setAddShops(val)}
                    className={`rounded-lg border py-1.5 font-mono text-[11px] font-bold transition ${
                      addShops === val
                        ? "border-[var(--accent-primary)] bg-[var(--accent-primary)] text-slate-950"
                        : "border-[var(--border-subtle)] bg-[var(--bg-surface)] text-[var(--text-primary)] hover:border-[var(--accent-primary)]/60"
                    } disabled:opacity-35`}
                  >
                    {val === 0 ? "0" : `+${val}`}
                  </button>
                ))}
              </div>
              <p className="text-[10px] text-[var(--text-secondary)]">
                Lojas aumentam o lucro extra por torcedor em todo jogo em casa.
              </p>
            </div>

            {/* Camarotes VIP */}
            <div className="space-y-2 rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-elevated)]/40 p-3.5">
              <div className="flex items-center justify-between text-xs">
                <span className="font-bold">Camarotes VIP</span>
                <span className="text-[10px] text-[var(--text-secondary)]">
                  Máx +{maxVipRemaining}
                </span>
              </div>
              <div className="grid grid-cols-5 gap-1.5">
                {VIP_CHOICES.map((val) => (
                  <button
                    key={val}
                    type="button"
                    disabled={val > maxVipRemaining}
                    onClick={() => setAddVipBoxes(val)}
                    className={`rounded-lg border py-1.5 font-mono text-[11px] font-bold transition ${
                      addVipBoxes === val
                        ? "border-[var(--accent-primary)] bg-[var(--accent-primary)] text-slate-950"
                        : "border-[var(--border-subtle)] bg-[var(--bg-surface)] text-[var(--text-primary)] hover:border-[var(--accent-primary)]/60"
                    } disabled:opacity-35`}
                  >
                    {val === 0 ? "0" : `+${val}`}
                  </button>
                ))}
              </div>
              <p className="text-[10px] text-[var(--text-secondary)]">
                Receita fixa alta mesmo com chuva ou jogos menores.
              </p>
            </div>
          </div>

          {/* Gramado & Materiais */}
          <div className="grid gap-4 lg:grid-cols-2">
            <div className="space-y-2">
              <p className="text-xs font-bold text-[var(--text-primary)]">Tecnologia do Gramado</p>
              <div className="grid grid-cols-2 gap-2">
                {UI_PITCH_OPTIONS.map((opt) => {
                  const locked = opt.rank < currentPitch.rank;
                  const active = targetPitchType === opt.id;
                  const owned = opt.id === profile.pitchType;
                  return (
                    <button
                      key={opt.id}
                      type="button"
                      disabled={locked}
                      onClick={() => setTargetPitchType(opt.id)}
                      className={`rounded-xl border p-2.5 text-left text-xs transition ${
                        active
                          ? "border-[var(--accent-primary)] bg-[var(--accent-primary)]/15"
                          : "border-[var(--border-subtle)] bg-[var(--bg-elevated)]/40 hover:border-[var(--accent-primary)]/50"
                      } disabled:opacity-40`}
                    >
                      <p className="font-bold">
                        {opt.label}{" "}
                        {owned && <span className="text-[9px] text-emerald-300">(Atual)</span>}
                      </p>
                      <p className="text-[10px] text-[var(--text-secondary)]">{opt.description}</p>
                      {!owned && !locked && opt.cost > 0 && (
                        <p className="mt-1 font-mono text-[10px] font-bold text-amber-300">
                          {formatMoney(opt.cost)} · {opt.durationDays}d
                        </p>
                      )}
                    </button>
                  );
                })}
              </div>
            </div>

            <div className="space-y-2">
              <p className="text-xs font-bold text-[var(--text-primary)]">Materiais &amp; Estrutura</p>
              <div className="grid grid-cols-2 gap-2">
                {UI_MATERIAL_OPTIONS.map((opt) => {
                  const locked = opt.rank < currentMaterial.rank;
                  const active = targetMaterialTier === opt.id;
                  const owned = opt.id === profile.materialTier;
                  return (
                    <button
                      key={opt.id}
                      type="button"
                      disabled={locked}
                      onClick={() => setTargetMaterialTier(opt.id)}
                      className={`rounded-xl border p-2.5 text-left text-xs transition ${
                        active
                          ? "border-[var(--accent-secondary)] bg-[var(--accent-secondary)]/15"
                          : "border-[var(--border-subtle)] bg-[var(--bg-elevated)]/40 hover:border-[var(--accent-secondary)]/50"
                      } disabled:opacity-40`}
                    >
                      <p className="font-bold">
                        {opt.label}{" "}
                        {owned && <span className="text-[9px] text-emerald-300">(Atual)</span>}
                      </p>
                      <p className="text-[10px] text-[var(--text-secondary)]">{opt.description}</p>
                      {!owned && !locked && opt.cost > 0 && (
                        <p className="mt-1 font-mono text-[10px] font-bold text-amber-300">
                          {formatMoney(opt.cost)} · {opt.durationDays}d
                        </p>
                      )}
                    </button>
                  );
                })}
              </div>
            </div>
          </div>

          {/* 3 Empreiteiras */}
          <div className="space-y-2">
            <p className="text-xs font-bold text-[var(--text-primary)]">
              Escolha a Empreiteira (Orçamento x Prazo)
            </p>
            <div className="grid gap-2 sm:grid-cols-3">
              {UI_STADIUM_CONTRACTORS.map((c) => {
                const cQuote = estimateUiStadiumQuote({
                  currentCapacity: club.stadiumCapacity,
                  reputation: club.reputation,
                  profile,
                  contractorId: c.id,
                  addSeats,
                  addShops,
                  addVipBoxes,
                  targetPitchType,
                  targetMaterialTier,
                });
                const selected = contractorId === c.id;
                return (
                  <button
                    key={c.id}
                    type="button"
                    onClick={() => setContractorId(c.id)}
                    className={`rounded-xl border p-3 text-left text-xs transition ${
                      selected
                        ? "border-amber-400 bg-amber-500/15"
                        : "border-[var(--border-subtle)] bg-[var(--bg-elevated)]/40 hover:border-amber-400/50"
                    }`}
                  >
                    <p className="font-bold">{c.name}</p>
                    <p className="text-[10px] text-[var(--text-secondary)]">{c.note}</p>
                    {cQuote.valid && (
                      <div className="mt-2 flex items-center justify-between font-mono text-[11px]">
                        <span className="font-black text-amber-300">
                          {formatMoney(cQuote.totalCost)}
                        </span>
                        <span className="text-sky-300">{cQuote.durationDays} dias</span>
                      </div>
                    )}
                  </button>
                );
              })}
            </div>
          </div>

          {/* Temporary Venue Selector when Relocation Required */}
          {quote.valid && quote.requiresRelocation && (
            <div className="space-y-2 rounded-xl border border-sky-500/35 bg-sky-500/10 p-3">
              <p className="inline-flex items-center gap-1.5 text-xs font-bold text-sky-200">
                <MapPin className="h-3.5 w-3.5" />
                Esta obra interdita o estádio. Escolha onde mandar os jogos durante os {quote.durationDays} dias:
              </p>
              <div className="grid gap-2 sm:grid-cols-2 lg:grid-cols-4">
                {temporaryVenueOffers.map((venue) => {
                  const active = selectedVenueId === venue.venueId;
                  return (
                    <button
                      key={venue.venueId}
                      type="button"
                      onClick={() => setSelectedVenueId(venue.venueId)}
                      className={`rounded-lg border p-2 text-left text-[11px] transition ${
                        active
                          ? "border-sky-400 bg-sky-500/20"
                          : "border-[var(--border-subtle)] bg-slate-950/60 hover:border-sky-400/60"
                      }`}
                    >
                      <p className="truncate font-bold">{venue.venueName}</p>
                      <p className="text-[10px] text-[var(--text-secondary)]">
                        {venue.capacity.toLocaleString("pt-BR")} lug. · {venue.tierLabel}
                      </p>
                      <p className="mt-1 font-mono text-[10px] text-amber-300">
                        {formatMoney(venue.matchFee)} + {venue.gateSharePercent}%
                      </p>
                    </button>
                  );
                })}
              </div>
            </div>
          )}

          {/* Quote Summary & CTA */}
          <div className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-[var(--border-subtle)] bg-slate-950/55 px-4 py-3 text-xs">
            <div className="space-y-0.5">
              <p className="font-bold text-[var(--text-primary)]">
                {quote.valid ? (
                  <>
                    Orçamento Total:{" "}
                    <span className="font-mono text-base text-amber-300">
                      {formatMoney(quote.totalCost)}
                    </span>{" "}
                    · Prazo: <span className="text-sky-300">{quote.durationDays} dias</span>
                  </>
                ) : (
                  <span className="text-[var(--text-secondary)]">
                    Selecione uma ou mais melhorias acima para simular o orçamento.
                  </span>
                )}
              </p>
              {quote.valid && (
                <p className="text-[11px] text-[var(--text-secondary)]">
                  Receita extra estimada por jogo (lojas + camarotes):{" "}
                  <strong className="text-emerald-300">
                    +{formatMoney(quote.extraMatchRevenue)}
                  </strong>
                  {quote.requiresRelocation ? " · Requer estádio temporário" : " · Sem interdição"}
                </p>
              )}
            </div>

            <button
              type="button"
              disabled={!quote.valid || submitting || club.finances.balance < quote.totalCost}
              onClick={() => void handleStartProject()}
              className="inline-flex items-center gap-2 rounded-xl bg-[var(--accent-primary)] px-5 py-2.5 text-xs font-black text-[var(--accent-contrast)] transition hover:opacity-90 disabled:opacity-40"
            >
              <Hammer className="h-4 w-4" />
              {submitting
                ? "Contratando..."
                : quote.valid && club.finances.balance < quote.totalCost
                  ? "Saldo Insuficiente"
                  : "Contratar Obra"}
            </button>
          </div>
        </div>
      )}
    </section>
  );
}
