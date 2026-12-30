"use client";

import { useMemo, useState } from "react";
import {
  AlertTriangle,
  Building2,
  CalendarPlus,
  CheckCircle2,
  Handshake,
  Landmark,
  Wrench,
} from "lucide-react";
import type { GameSave } from "@/domain/entities/save";
import {
  estimateStadiumEventRevenue,
  generateBankLoanOffers,
  generateSponsorOffersBySlot,
  getPitchRepairCost,
  getSuggestedFreeEventDates,
  SPONSOR_SLOT_LABELS_PT,
  STADIUM_EVENT_PRESETS,
} from "@/domain/services/realistic-offers-service";
import type { SponsorshipSlot } from "@/domain/types/enums";
import { formatDatePtBr, formatMoney } from "@/presentation/lib/format";
import { useGameStore } from "@/presentation/stores/game-store";

export function FinancesTab({ save }: { readonly save: GameSave }) {
  const takeLoan = useGameStore((s) => s.takeLoan);
  const repayLoan = useGameStore((s) => s.repayLoan);
  const signSponsor = useGameStore((s) => s.signSponsor);
  const scheduleEvent = useGameStore((s) => s.scheduleEvent);
  const repairPitch = useGameStore((s) => s.repairPitch);

  const userClub = save.world.clubs.find((c) => c.id === save.userClubId);
  const [selectedSlot, setSelectedSlot] = useState<SponsorshipSlot>("master");
  const [selectedPresetId, setSelectedPresetId] = useState(STADIUM_EVENT_PRESETS[0]!.id);
  const freeDates = useMemo(
    () => (userClub ? getSuggestedFreeEventDates(save, userClub.id, 6) : []),
    [save, userClub],
  );
  const [eventDate, setEventDate] = useState(freeDates[0] ?? save.currentDate);

  const loanOffers = useMemo(() => (userClub ? generateBankLoanOffers(userClub) : []), [userClub]);
  const sponsorGroups = useMemo(
    () => (userClub ? generateSponsorOffersBySlot(userClub, save.currentDate) : []),
    [userClub, save.currentDate],
  );

  if (!userClub) return null;

  const activeLoans = save.world.loans.filter((l) => l.clubId === userClub.id && l.active);
  const activeSponsors = save.world.sponsorships.filter((sp) => sp.clubId === userClub.id && sp.active);
  const stadiumEvents = save.world.stadiumEvents
    .filter((ev) => ev.clubId === userClub.id)
    .sort((a, b) => a.eventDate.localeCompare(b.eventDate));

  const currentSlotGroup =
    sponsorGroups.find((g) => g.slot === selectedSlot) ?? sponsorGroups[0]!;
  const currentPreset =
    STADIUM_EVENT_PRESETS.find((p) => p.id === selectedPresetId) ?? STADIUM_EVENT_PRESETS[0]!;
  const repairCost = getPitchRepairCost(userClub);
  const chosenDate = freeDates.includes(eventDate) ? eventDate : (freeDates[0] ?? save.currentDate);

  const transferbanActive =
    userClub.finances.transferbanUntil !== null &&
    userClub.finances.transferbanUntil >= save.currentDate;

  const handleSchedule = async () => {
    await scheduleEvent({
      eventName: currentPreset.name,
      eventType: currentPreset.eventType,
      eventDate: chosenDate,
      revenueMultiplier: currentPreset.revenueMultiplier,
      pitchWear: currentPreset.pitchWear,
    });
  };

  return (
    <div className="space-y-5">
      {/* KPI Summary */}
      <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
        <div className="rounded-2xl border border-[var(--border-subtle)] bg-[var(--bg-surface)] p-4 shadow">
          <p className="text-[11px] text-[var(--text-secondary)]">Saldo em Caixa</p>
          <p className="mt-1 text-xl font-black text-[var(--accent-primary)]">
            {formatMoney(userClub.finances.balance)}
          </p>
          <p className="mt-1 text-[10px] text-[var(--text-secondary)]">
            Folha mensal: {formatMoney(userClub.finances.monthlyWageBill)}
          </p>
        </div>

        <div className="rounded-2xl border border-[var(--border-subtle)] bg-[var(--bg-surface)] p-4 shadow">
          <p className="text-[11px] text-[var(--text-secondary)]">Dívida Total</p>
          <p className="mt-1 text-xl font-black text-amber-400">
            {formatMoney(userClub.finances.totalDebt)}
          </p>
          <p className="mt-1 text-[10px] text-[var(--text-secondary)]">
            Atrasos: {userClub.finances.missedPayments} · Pontos FFP: -{userClub.finances.ffpPointsDeducted}
          </p>
        </div>

        <div className="rounded-2xl border border-[var(--border-subtle)] bg-[var(--bg-surface)] p-4 shadow">
          <p className="text-[11px] text-[var(--text-secondary)]">Fair Play / Transferban</p>
          <div className="mt-1.5 flex items-center gap-1.5 text-sm font-bold">
            {transferbanActive ? (
              <>
                <AlertTriangle className="h-4 w-4 text-rose-400" />
                <span className="text-rose-400">Bloqueado</span>
              </>
            ) : (
              <>
                <CheckCircle2 className="h-4 w-4 text-emerald-400" />
                <span className="text-emerald-400">Regular</span>
              </>
            )}
          </div>
          <p className="mt-1 text-[10px] text-[var(--text-secondary)]">
            {transferbanActive ? `Até ${formatDatePtBr(userClub.finances.transferbanUntil ?? "")}` : "Sem sanções ativas"}
          </p>
        </div>

        <div className="rounded-2xl border border-[var(--border-subtle)] bg-[var(--bg-surface)] p-4 shadow">
          <div className="flex items-center justify-between gap-2">
            <p className="text-[11px] text-[var(--text-secondary)]">Estádio &amp; Gramado</p>
            <button
              type="button"
              disabled={userClub.pitchCondition >= 100 || userClub.finances.balance < repairCost}
              onClick={() => void repairPitch()}
              className="inline-flex items-center gap-1 rounded-md bg-[var(--bg-elevated)] px-2 py-0.5 text-[10px] font-bold text-[var(--accent-primary)] hover:bg-[var(--accent-primary)]/20 disabled:opacity-40"
              title={`Reformar gramado +25% (${formatMoney(repairCost)})`}
            >
              <Wrench className="h-3 w-3" />
              Reformar
            </button>
          </div>
          <p className="mt-1 truncate text-sm font-bold">
            {userClub.stadiumNamingRights ?? userClub.stadiumName}
          </p>
          <div className="mt-2 h-2 w-full overflow-hidden rounded-full bg-[var(--bg-elevated)]">
            <div
              className={`h-full transition-all ${
                userClub.pitchCondition >= 70 ? "bg-emerald-500" : userClub.pitchCondition >= 45 ? "bg-amber-500" : "bg-rose-500"
              }`}
              style={{ width: `${userClub.pitchCondition}%` }}
            />
          </div>
          <p className="mt-1 text-[10px] text-[var(--text-secondary)]">
            Gramado: {userClub.pitchCondition}% · Reforma: {formatMoney(repairCost)}
          </p>
        </div>
      </div>

      {/* Competing Sponsors per Slot */}
      <section className="space-y-4 rounded-2xl border border-[var(--border-subtle)] bg-[var(--bg-surface)] p-5 shadow">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div className="flex items-center gap-2">
            <Handshake className="h-4 w-4 text-[var(--accent-primary)]" />
            <h2 className="text-sm font-bold">Patrocínios &amp; Naming Rights (3 Propostas por Cota)</h2>
          </div>
          <div className="flex flex-wrap gap-1.5">
            {sponsorGroups.map((g) => {
              const active = activeSponsors.find((sp) => sp.slot === g.slot);
              return (
                <button
                  key={g.slot}
                  type="button"
                  onClick={() => setSelectedSlot(g.slot)}
                  className={`rounded-lg border px-2.5 py-1 text-[11px] font-semibold transition ${
                    selectedSlot === g.slot
                      ? "border-[var(--accent-primary)] bg-[var(--accent-primary)] text-[var(--accent-contrast)]"
                      : "border-[var(--border-subtle)] bg-[var(--bg-elevated)] text-[var(--text-secondary)] hover:text-[var(--text-primary)]"
                  }`}
                >
                  {SPONSOR_SLOT_LABELS_PT[g.slot]}
                  {active ? " ✓" : ""}
                </button>
              );
            })}
          </div>
        </div>

        <div className="grid gap-3 md:grid-cols-3">
          {currentSlotGroup.offers.map((offer) => {
            const current = activeSponsors.find(
              (sp) => sp.slot === offer.slot && sp.sponsorName === offer.sponsorName,
            );
            return (
              <div
                key={offer.id}
                className={`flex flex-col justify-between gap-3 rounded-xl border p-4 text-xs ${
                  current
                    ? "border-emerald-500/50 bg-emerald-500/10"
                    : "border-[var(--border-subtle)] bg-[var(--bg-elevated)]/60"
                }`}
              >
                <div>
                  <div className="flex items-center justify-between">
                    <span className="rounded-full bg-[var(--bg-surface)] px-2 py-0.5 text-[10px] font-bold text-[var(--accent-secondary)]">
                      {offer.profileLabel}
                    </span>
                    <span className="text-[10px] text-[var(--text-secondary)]">{offer.durationYears} ano(s)</span>
                  </div>
                  <h3 className="mt-2 text-sm font-black">{offer.sponsorName}</h3>
                  <p className="mt-1 text-lg font-black text-[var(--accent-primary)]">
                    {formatMoney(offer.annualValue)}
                    <span className="text-[10px] font-normal text-[var(--text-secondary)]">/ano</span>
                  </p>
                  <p className="text-[11px] text-[var(--text-secondary)]">
                    Bônus por meta: {formatMoney(offer.performanceBonus)}
                  </p>
                </div>
                <button
                  type="button"
                  onClick={() => void signSponsor(offer)}
                  className="w-full rounded-lg bg-[var(--accent-primary)] py-2 text-xs font-bold text-[var(--accent-contrast)] hover:opacity-90"
                >
                  {current ? "Contrato Ativo (Renovar)" : "Assinar Contrato"}
                </button>
              </div>
            );
          })}
        </div>
      </section>

      {/* Stadium Events with Presets & Free Dates */}
      <section className="space-y-4 rounded-2xl border border-[var(--border-subtle)] bg-[var(--bg-surface)] p-5 shadow">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div className="flex items-center gap-2">
            <Building2 className="h-4 w-4 text-amber-400" />
            <h2 className="text-sm font-bold">Eventos no Estádio (Catálogo de Eventos &amp; Datas Livres)</h2>
          </div>
          <span className="text-[11px] text-[var(--text-secondary)]">
            Capacidade: {userClub.stadiumCapacity.toLocaleString("pt-BR")} pessoas
          </span>
        </div>

        <div className="grid gap-2 sm:grid-cols-2 lg:grid-cols-3">
          {STADIUM_EVENT_PRESETS.map((preset) => {
            const chosen = preset.id === selectedPresetId;
            return (
              <button
                key={preset.id}
                type="button"
                onClick={() => setSelectedPresetId(preset.id)}
                className={`rounded-xl border p-3 text-left text-xs transition ${
                  chosen
                    ? "border-amber-400 bg-amber-500/15"
                    : "border-[var(--border-subtle)] bg-[var(--bg-elevated)]/60 hover:border-[var(--border-strong)]"
                }`}
              >
                <div className="flex items-center justify-between">
                  <strong className="text-[var(--text-primary)]">{preset.name}</strong>
                  <span className="text-[10px] font-bold text-rose-300">-{preset.pitchWear}% gramado</span>
                </div>
                <p className="mt-1 text-sm font-black text-emerald-400">
                  +{formatMoney(estimateStadiumEventRevenue(userClub, preset))}
                </p>
                <p className="mt-1 text-[10px] text-[var(--text-secondary)]">{preset.description}</p>
              </button>
            );
          })}
        </div>

        <div className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-elevated)]/50 p-3">
          <div className="flex flex-wrap items-center gap-1.5 text-xs">
            <span className="mr-1 font-semibold text-[var(--text-secondary)]">Datas livres:</span>
            {freeDates.map((d) => (
              <button
                key={d}
                type="button"
                onClick={() => setEventDate(d)}
                className={`rounded-lg border px-2.5 py-1 text-[11px] font-semibold transition ${
                  chosenDate === d
                    ? "border-[var(--accent-primary)] bg-[var(--accent-primary)] text-[var(--accent-contrast)]"
                    : "border-[var(--border-subtle)] bg-[var(--bg-surface)] text-[var(--text-primary)] hover:border-[var(--accent-primary)]"
                }`}
              >
                {formatDatePtBr(d)}
              </button>
            ))}
          </div>
          <button
            type="button"
            onClick={() => void handleSchedule()}
            className="inline-flex items-center gap-1.5 rounded-xl bg-[var(--accent-primary)] px-4 py-2 text-xs font-bold text-[var(--accent-contrast)] hover:opacity-90"
          >
            <CalendarPlus className="h-3.5 w-3.5" />
            Agendar {currentPreset.name}
          </button>
        </div>

        {stadiumEvents.length > 0 && (
          <div className="grid gap-2 sm:grid-cols-2 lg:grid-cols-3">
            {stadiumEvents.map((ev) => (
              <div
                key={ev.id}
                className="rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-elevated)]/60 p-3 text-xs"
              >
                <div className="flex items-center justify-between">
                  <strong className="truncate">{ev.eventName}</strong>
                  <span className={`text-[10px] font-bold ${ev.processed ? "text-emerald-400" : "text-amber-400"}`}>
                    {ev.processed ? "Realizado" : "Agendado"}
                  </span>
                </div>
                <p className="mt-1 text-[11px] text-[var(--text-secondary)]">
                  {formatDatePtBr(ev.eventDate)} · +{formatMoney(ev.revenue)} · -{ev.pitchWear}% gramado
                </p>
              </div>
            ))}
          </div>
        )}
      </section>

      {/* Banking & Loans */}
      <section className="space-y-4 rounded-2xl border border-[var(--border-subtle)] bg-[var(--bg-surface)] p-5 shadow">
        <div className="flex items-center gap-2">
          <Landmark className="h-4 w-4 text-[var(--accent-secondary)]" />
          <h2 className="text-sm font-bold">Bancos &amp; Empréstimos ({activeLoans.length}/3 ativos)</h2>
        </div>

        <div className="grid gap-3 md:grid-cols-3">
          {loanOffers.map((offer) => (
            <div
              key={offer.id}
              className="flex flex-col justify-between gap-3 rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-elevated)]/60 p-4 text-xs"
            >
              <div>
                <p className="font-bold">{offer.bankName}</p>
                <p className="text-[11px] text-[var(--text-secondary)]">{offer.label}</p>
                <p className="mt-2 text-lg font-black text-[var(--accent-secondary)]">
                  {formatMoney(offer.principal)}
                </p>
                <p className="text-[11px] text-[var(--text-secondary)]">
                  {offer.months}x de {formatMoney(offer.monthlyPayment)} ({(offer.monthlyInterestRate * 100).toFixed(1)}% a.m.)
                </p>
              </div>
              <button
                type="button"
                disabled={activeLoans.length >= 3}
                onClick={() => void takeLoan(offer)}
                className="w-full rounded-lg border border-[var(--accent-secondary)] bg-[var(--accent-secondary)]/15 py-2 text-xs font-bold text-[var(--accent-secondary)] hover:bg-[var(--accent-secondary)]/25 disabled:opacity-40"
              >
                Contratar
              </button>
            </div>
          ))}
        </div>

        {activeLoans.length > 0 && (
          <div className="grid gap-2 border-t border-[var(--border-subtle)] pt-3 sm:grid-cols-2">
            {activeLoans.map((loan) => (
              <div
                key={loan.id}
                className="flex items-center justify-between gap-2 rounded-lg bg-[var(--bg-elevated)] p-3 text-xs"
              >
                <div>
                  <p className="font-semibold">{loan.bankName}</p>
                  <p className="text-[10px] text-[var(--text-secondary)]">
                    Saldo: {formatMoney(loan.remainingBalance)} · {loan.remainingMonths} parcelas
                  </p>
                </div>
                <button
                  type="button"
                  disabled={userClub.finances.balance < loan.remainingBalance}
                  onClick={() => void repayLoan(loan.id)}
                  className="rounded-md bg-emerald-500/20 px-3 py-1 text-[10px] font-bold text-emerald-300 disabled:opacity-40"
                >
                  Quitar
                </button>
              </div>
            ))}
          </div>
        )}
      </section>
    </div>
  );
}
