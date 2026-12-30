"use client";

import { useMemo, useState } from "react";
import {
  AlertTriangle,
  ArrowUpCircle,
  Building2,
  CalendarPlus,
  CheckCircle2,
  Flame,
  Handshake,
  Landmark,
  Lock,
  TrendingDown,
  TrendingUp,
  Wrench,
} from "lucide-react";
import type { GameSave } from "@/domain/entities/save";
import { evaluateClubMomentum } from "@/domain/services/club-progression-service";
import {
  estimateStadiumEventRevenue,
  generateBankLoanOffers,
  generateSponsorOffersBySlot,
  getAvailableStadiumEvents,
  getPitchRepairCost,
  getSuggestedFreeEventDates,
  SPONSOR_SLOT_LABELS_PT,
} from "@/domain/services/realistic-offers-service";
import { MAX_STADIUM_CAPACITY } from "@/application/use-cases/expand-stadium.use-case";
import type { SponsorshipSlot } from "@/domain/types/enums";
import { StadiumPreview } from "@/presentation/components/ui/asset-image";
import { formatDatePtBr, formatMoney } from "@/presentation/lib/format";
import { useGameStore } from "@/presentation/stores/game-store";

export function FinancesTab({ save }: { readonly save: GameSave }) {
  const takeLoan = useGameStore((s) => s.takeLoan);
  const repayLoan = useGameStore((s) => s.repayLoan);
  const signSponsor = useGameStore((s) => s.signSponsor);
  const scheduleEvent = useGameStore((s) => s.scheduleEvent);
  const repairPitch = useGameStore((s) => s.repairPitch);
  const expandUserStadium = useGameStore((s) => s.expandUserStadium);

  const userClub = save.world.clubs.find((c) => c.id === save.userClubId);
  const [selectedSlot, setSelectedSlot] = useState<SponsorshipSlot>("master");

  const momentum = useMemo(
    () => (userClub ? evaluateClubMomentum(save, userClub.id) : null),
    [save, userClub],
  );
  const eventGroups = useMemo(
    () => (userClub && momentum ? getAvailableStadiumEvents(userClub, momentum) : { unlocked: [], locked: [] }),
    [userClub, momentum],
  );
  const [selectedPresetId, setSelectedPresetId] = useState(
    eventGroups.unlocked[0]?.id ?? "food-fair",
  );
  const freeDates = useMemo(
    () => (userClub ? getSuggestedFreeEventDates(save, userClub.id, 6) : []),
    [save, userClub],
  );
  const [eventDate, setEventDate] = useState(freeDates[0] ?? save.currentDate);

  const loanOffers = useMemo(() => (userClub ? generateBankLoanOffers(userClub) : []), [userClub]);
  const sponsorGroups = useMemo(
    () => (userClub && momentum ? generateSponsorOffersBySlot(userClub, save.currentDate, momentum) : []),
    [userClub, save.currentDate, momentum],
  );

  if (!userClub || !momentum) return null;

  const activeLoans = save.world.loans.filter((l) => l.clubId === userClub.id && l.active);
  const activeSponsors = save.world.sponsorships.filter((sp) => sp.clubId === userClub.id && sp.active);
  const stadiumEvents = save.world.stadiumEvents
    .filter((ev) => ev.clubId === userClub.id)
    .sort((a, b) => a.eventDate.localeCompare(b.eventDate));

  const currentSlotGroup =
    sponsorGroups.find((g) => g.slot === selectedSlot) ?? sponsorGroups[0]!;
  const currentPreset =
    eventGroups.unlocked.find((p) => p.id === selectedPresetId) ?? eventGroups.unlocked[0];
  const repairCost = getPitchRepairCost(userClub);
  const chosenDate = freeDates.includes(eventDate) ? eventDate : (freeDates[0] ?? save.currentDate);
  const transferbanActive =
    userClub.finances.transferbanUntil !== null &&
    userClub.finances.transferbanUntil >= save.currentDate;

  const statusStyle =
    momentum.status === "hot"
      ? "bg-emerald-500/20 text-emerald-300 border-emerald-500/40"
      : momentum.status === "rising"
        ? "bg-sky-500/20 text-sky-300 border-sky-500/40"
        : momentum.status === "cold"
          ? "bg-rose-500/20 text-rose-300 border-rose-500/40"
          : "bg-[var(--bg-elevated)] text-[var(--text-secondary)] border-[var(--border-subtle)]";

  const stadiumProgress =
    momentum.stadiumTier.nextThreshold !== null
      ? Math.min(
          100,
          Math.round(
            ((userClub.stadiumCapacity - momentum.stadiumTier.minCapacity) /
              Math.max(1, momentum.stadiumTier.nextThreshold - momentum.stadiumTier.minCapacity)) *
              100,
          ),
        )
      : 100;

  const handleSchedule = async () => {
    if (!currentPreset) return;
    await scheduleEvent({
      eventName: currentPreset.name,
      eventType: currentPreset.eventType,
      eventDate: chosenDate,
      revenueMultiplier: currentPreset.revenueMultiplier * momentum.offerMultiplier,
      pitchWear: currentPreset.pitchWear,
    });
  };

  return (
    <div className="space-y-5">
      {/* Organic Club Momentum & Stadium Growth Panel */}
      <section className="grid gap-4 lg:grid-cols-2">
        <div className="space-y-3 rounded-2xl border border-[var(--border-subtle)] bg-[var(--bg-surface)] p-5 shadow">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div>
              <p className="text-[11px] font-bold uppercase tracking-wider text-[var(--text-secondary)]">
                Momento Comercial &amp; Fase do Clube
              </p>
              <div className="mt-1 flex items-center gap-2">
                <span className={`inline-flex items-center gap-1 rounded-full border px-2.5 py-0.5 text-xs font-bold ${statusStyle}`}>
                  {momentum.status === "hot" ? (
                    <Flame className="h-3.5 w-3.5" />
                  ) : momentum.status === "cold" ? (
                    <TrendingDown className="h-3.5 w-3.5" />
                  ) : (
                    <TrendingUp className="h-3.5 w-3.5" />
                  )}
                  {momentum.statusLabel} ({Math.round((momentum.offerMultiplier - 1) * 100) >= 0 ? "+" : ""}
                  {Math.round((momentum.offerMultiplier - 1) * 100)}% nas ofertas)
                </span>
              </div>
            </div>
            <div className="text-right">
              <p className="text-[10px] text-[var(--text-secondary)]">Apelo Comercial</p>
              <p className="text-3xl font-black text-[var(--accent-primary)]">{momentum.commercialAppeal}</p>
            </div>
          </div>

          <div className="space-y-1.5">
            <div className="flex items-center justify-between text-[11px]">
              <span>
                Patrocínios Nível {momentum.sponsorTier.level}: <strong>{momentum.sponsorTier.label}</strong>
              </span>
              <span className="text-[var(--text-secondary)]">
                {momentum.sponsorTier.nextAppeal ? `Próximo nível: ${momentum.sponsorTier.nextAppeal} apelo` : "Nível máximo!"}
              </span>
            </div>
            <div className="h-2 w-full overflow-hidden rounded-full bg-[var(--bg-elevated)]">
              <div
                className="h-full bg-gradient-to-r from-[var(--accent-secondary)] to-[var(--accent-primary)] transition-all"
                style={{ width: `${momentum.commercialAppeal}%` }}
              />
            </div>
          </div>

          <div className="flex flex-wrap items-center justify-between gap-2 pt-1">
            <div className="flex flex-wrap gap-1">
              {momentum.reasons.map((r) => (
                <span key={r} className="rounded-md border border-[var(--border-subtle)] bg-[var(--bg-elevated)] px-2 py-0.5 text-[10px] text-[var(--text-secondary)]">
                  {r}
                </span>
              ))}
            </div>
            {momentum.formResults.length > 0 && (
              <div className="flex items-center gap-1">
                {momentum.formResults.map((res, idx) => (
                  <span
                    key={idx}
                    className={`flex h-5 w-5 items-center justify-center rounded text-[10px] font-black ${
                      res === "W"
                        ? "bg-emerald-500/25 text-emerald-300"
                        : res === "D"
                          ? "bg-amber-500/25 text-amber-300"
                          : "bg-rose-500/25 text-rose-300"
                    }`}
                  >
                    {res === "W" ? "V" : res === "D" ? "E" : "D"}
                  </span>
                ))}
              </div>
            )}
          </div>
        </div>

        {/* Stadium Growth & Expansion */}
        <div className="flex flex-col justify-between space-y-3 rounded-2xl border border-[var(--border-subtle)] bg-[var(--bg-surface)] p-5 shadow">
          <StadiumPreview
            level={momentum.stadiumTier.level}
            name={userClub.stadiumNamingRights ?? userClub.stadiumName}
            capacity={userClub.stadiumCapacity}
          />
          <div className="flex flex-wrap items-start justify-between gap-2">
            <div>
              <p className="text-[11px] font-bold uppercase tracking-wider text-[var(--text-secondary)]">
                Evolução do Estádio (Nível {momentum.stadiumTier.level}/5)
              </p>
              <p className="text-xs font-semibold text-[var(--accent-secondary)]">
                {momentum.stadiumTier.label} · {userClub.stadiumCapacity.toLocaleString("pt-BR")} lugares
              </p>
            </div>
            <div className="text-right text-[11px]">
              <p className="text-[var(--text-secondary)]">Gramado</p>
              <p className="text-lg font-black">{userClub.pitchCondition}%</p>
              <button
                type="button"
                disabled={userClub.pitchCondition >= 100 || userClub.finances.balance < repairCost}
                onClick={() => void repairPitch()}
                className="mt-1 inline-flex items-center gap-1 rounded-md bg-[var(--bg-elevated)] px-2 py-0.5 text-[10px] font-bold text-[var(--accent-primary)] hover:bg-[var(--accent-primary)]/20 disabled:opacity-40"
              >
                <Wrench className="h-3 w-3" />
                Reformar ({formatMoney(repairCost)})
              </button>
            </div>
          </div>

          <div className="space-y-1.5">
            <div className="flex justify-between text-[11px]">
              <span>Progresso para o próximo porte de arena</span>
              <span className="text-[var(--text-secondary)]">
                {momentum.stadiumTier.nextThreshold
                  ? `Meta: ${momentum.stadiumTier.nextThreshold.toLocaleString("pt-BR")} lugares`
                  : "Porte máximo atingido!"}
              </span>
            </div>
            <div className="h-2 w-full overflow-hidden rounded-full bg-[var(--bg-elevated)]">
              <div className="h-full bg-amber-400 transition-all" style={{ width: `${stadiumProgress}%` }} />
            </div>
          </div>

          <button
            type="button"
            disabled={
              userClub.stadiumCapacity >= MAX_STADIUM_CAPACITY ||
              userClub.finances.balance < momentum.stadiumTier.expansionCost
            }
            onClick={() => void expandUserStadium()}
            className="inline-flex w-full items-center justify-center gap-2 rounded-xl bg-[var(--accent-primary)] py-2.5 text-xs font-bold text-[var(--accent-contrast)] transition hover:opacity-90 disabled:opacity-40"
          >
            <ArrowUpCircle className="h-4 w-4" />
            {userClub.stadiumCapacity >= MAX_STADIUM_CAPACITY
              ? "Capacidade Máxima Atingida (90.000)"
              : `Expandir Estádio (+${momentum.stadiumTier.expansionSeats.toLocaleString("pt-BR")} lugares · ${formatMoney(momentum.stadiumTier.expansionCost)})`}
          </button>
        </div>
      </section>

      {/* Financial Health Strip */}
      <div className="grid gap-3 sm:grid-cols-3">
        <div className="rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-surface)] px-4 py-3 text-xs shadow">
          <span className="text-[var(--text-secondary)]">Saldo em Caixa</span>
          <p className="text-lg font-black text-[var(--accent-primary)]">{formatMoney(userClub.finances.balance)}</p>
        </div>
        <div className="rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-surface)] px-4 py-3 text-xs shadow">
          <span className="text-[var(--text-secondary)]">Dívida / Folha Mensal</span>
          <p className="text-sm font-bold text-amber-400">
            {formatMoney(userClub.finances.totalDebt)} · {formatMoney(userClub.finances.monthlyWageBill)}/mês
          </p>
        </div>
        <div className="rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-surface)] px-4 py-3 text-xs shadow">
          <span className="text-[var(--text-secondary)]">Fair Play / Transferban</span>
          <p className="mt-0.5 flex items-center gap-1.5 font-bold">
            {transferbanActive ? (
              <><AlertTriangle className="h-4 w-4 text-rose-400" /><span className="text-rose-400">Bloqueado até {formatDatePtBr(userClub.finances.transferbanUntil ?? "")}</span></>
            ) : (
              <><CheckCircle2 className="h-4 w-4 text-emerald-400" /><span className="text-emerald-400">Regular ({userClub.finances.missedPayments} atrasos)</span></>
            )}
          </p>
        </div>
      </div>

      {/* Dynamic Sponsors */}
      <section className="space-y-4 rounded-2xl border border-[var(--border-subtle)] bg-[var(--bg-surface)] p-5 shadow">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div className="flex items-center gap-2">
            <Handshake className="h-4 w-4 text-[var(--accent-primary)]" />
            <h2 className="text-sm font-bold">
              Patrocínios &amp; Naming Rights — Marcas {momentum.sponsorTier.label}
            </h2>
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

      {/* Organic Capacity-Gated Stadium Events */}
      <section className="space-y-4 rounded-2xl border border-[var(--border-subtle)] bg-[var(--bg-surface)] p-5 shadow">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div className="flex items-center gap-2">
            <Building2 className="h-4 w-4 text-amber-400" />
            <h2 className="text-sm font-bold">
              Eventos no Estádio ({eventGroups.unlocked.length} desbloqueados para Nível {momentum.stadiumTier.level})
            </h2>
          </div>
          <span className="text-[11px] text-[var(--text-secondary)]">
            Aumente o estádio e melhore a fase para liberar shows maiores
          </span>
        </div>

        <div className="grid gap-2 sm:grid-cols-2 lg:grid-cols-3">
          {eventGroups.unlocked.map((preset) => {
            const chosen = preset.id === currentPreset?.id;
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
                  +{formatMoney(estimateStadiumEventRevenue(userClub, preset, momentum))}
                </p>
                <p className="mt-1 text-[10px] text-[var(--text-secondary)]">{preset.description}</p>
              </button>
            );
          })}
        </div>

        {eventGroups.locked.length > 0 && (
          <div className="space-y-2 border-t border-[var(--border-subtle)] pt-3">
            <p className="text-[11px] font-bold uppercase tracking-wider text-[var(--text-secondary)]">
              Próximos Eventos Desbloqueáveis
            </p>
            <div className="grid gap-2 sm:grid-cols-2 lg:grid-cols-4">
              {eventGroups.locked.slice(0, 4).map((preset) => (
                <div
                  key={preset.id}
                  className="rounded-xl border border-dashed border-[var(--border-subtle)] bg-[var(--bg-elevated)]/30 p-3 text-[11px] opacity-75"
                >
                  <p className="flex items-center gap-1.5 font-bold">
                    <Lock className="h-3 w-3 text-[var(--text-secondary)]" />
                    {preset.name}
                  </p>
                  <p className="mt-1 text-[10px] text-[var(--text-secondary)]">
                    Requer: {preset.minCapacity.toLocaleString("pt-BR")}+ lugares · Apelo {preset.minAppeal}+
                  </p>
                </div>
              ))}
            </div>
          </div>
        )}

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
            disabled={!currentPreset}
            onClick={() => void handleSchedule()}
            className="inline-flex items-center gap-1.5 rounded-xl bg-[var(--accent-primary)] px-4 py-2 text-xs font-bold text-[var(--accent-contrast)] hover:opacity-90 disabled:opacity-40"
          >
            <CalendarPlus className="h-3.5 w-3.5" />
            Agendar {currentPreset?.name ?? "Evento"}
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
