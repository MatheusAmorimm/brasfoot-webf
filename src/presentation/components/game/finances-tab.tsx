"use client";

import { useMemo, useState } from "react";
import {
  AlertTriangle,
  Building2,
  CalendarPlus,
  CheckCircle2,
  Handshake,
  Landmark,
} from "lucide-react";
import type { GameSave } from "@/domain/entities/save";
import {
  generateBankLoanOffers,
  generateSponsorOffers,
  SPONSOR_SLOT_LABELS_PT,
} from "@/domain/services/realistic-offers-service";
import { addDays } from "@/domain/services/seeded-rng";
import type { StadiumEventType } from "@/domain/types/enums";
import { formatDatePtBr, formatMoney } from "@/presentation/lib/format";
import { useGameStore } from "@/presentation/stores/game-store";

export function FinancesTab({ save }: { readonly save: GameSave }) {
  const takeLoan = useGameStore((s) => s.takeLoan);
  const repayLoan = useGameStore((s) => s.repayLoan);
  const signSponsor = useGameStore((s) => s.signSponsor);
  const scheduleEvent = useGameStore((s) => s.scheduleEvent);

  const userClub = save.world.clubs.find((c) => c.id === save.userClubId);
  const [eventName, setEventName] = useState("Show Nacional");
  const [eventType, setEventType] = useState<StadiumEventType>("concert");
  const [eventDate, setEventDate] = useState(addDays(save.currentDate, 10));

  const loanOffers = useMemo(() => (userClub ? generateBankLoanOffers(userClub) : []), [userClub]);
  const sponsorOffers = useMemo(
    () => (userClub ? generateSponsorOffers(userClub, save.currentDate) : []),
    [userClub, save.currentDate],
  );

  if (!userClub) return null;

  const activeLoans = save.world.loans.filter((l) => l.clubId === userClub.id && l.active);
  const activeSponsors = save.world.sponsorships.filter((sp) => sp.clubId === userClub.id && sp.active);
  const stadiumEvents = save.world.stadiumEvents
    .filter((ev) => ev.clubId === userClub.id)
    .sort((a, b) => a.eventDate.localeCompare(b.eventDate));

  const transferbanActive =
    userClub.finances.transferbanUntil !== null &&
    userClub.finances.transferbanUntil >= save.currentDate;

  const handleSchedule = async (e: React.FormEvent) => {
    e.preventDefault();
    await scheduleEvent({ eventName, eventType, eventDate });
  };

  return (
    <div className="space-y-5">
      {/* FFP KPI Summary */}
      <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
        <div className="rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-surface)] p-4 shadow">
          <p className="text-[11px] text-[var(--text-secondary)]">Saldo em Caixa</p>
          <p className="mt-1 text-xl font-black text-[var(--accent-primary)]">
            {formatMoney(userClub.finances.balance)}
          </p>
          <p className="mt-1 text-[10px] text-[var(--text-secondary)]">
            Folha mensal: {formatMoney(userClub.finances.monthlyWageBill)}
          </p>
        </div>

        <div className="rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-surface)] p-4 shadow">
          <p className="text-[11px] text-[var(--text-secondary)]">Dívida Total</p>
          <p className="mt-1 text-xl font-black text-amber-400">
            {formatMoney(userClub.finances.totalDebt)}
          </p>
          <p className="mt-1 text-[10px] text-[var(--text-secondary)]">
            Atrasos: {userClub.finances.missedPayments} · Pontos FFP: -{userClub.finances.ffpPointsDeducted}
          </p>
        </div>

        <div className="rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-surface)] p-4 shadow">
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
            {transferbanActive
              ? `Até ${formatDatePtBr(userClub.finances.transferbanUntil ?? "")}`
              : "Sem sanções ativas"}
          </p>
        </div>

        <div className="rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-surface)] p-4 shadow">
          <p className="text-[11px] text-[var(--text-secondary)]">Estádio &amp; Gramado</p>
          <p className="mt-1 truncate text-sm font-bold">
            {userClub.stadiumNamingRights ?? userClub.stadiumName}
          </p>
          <div className="mt-2 h-2 w-full overflow-hidden rounded-full bg-[var(--bg-elevated)]">
            <div
              className={`h-full ${
                userClub.pitchCondition >= 70
                  ? "bg-emerald-500"
                  : userClub.pitchCondition >= 45
                    ? "bg-amber-500"
                    : "bg-rose-500"
              }`}
              style={{ width: `${userClub.pitchCondition}%` }}
            />
          </div>
          <p className="mt-1 text-[10px] text-[var(--text-secondary)]">
            Condição do gramado: {userClub.pitchCondition}%
          </p>
        </div>
      </div>

      <div className="grid gap-5 lg:grid-cols-2">
        {/* Sponsorships & Naming Rights */}
        <section className="space-y-3 rounded-2xl border border-[var(--border-subtle)] bg-[var(--bg-surface)] p-5 shadow">
          <div className="flex items-center gap-2">
            <Handshake className="h-4 w-4 text-[var(--accent-primary)]" />
            <h2 className="text-sm font-bold">Patrocínios &amp; Naming Rights</h2>
          </div>

          <div className="space-y-2">
            {sponsorOffers.map((offer) => {
              const current = activeSponsors.find((sp) => sp.slot === offer.slot);
              return (
                <div
                  key={offer.id}
                  className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-elevated)]/60 p-3 text-xs"
                >
                  <div className="min-w-0">
                    <p className="font-bold">{SPONSOR_SLOT_LABELS_PT[offer.slot]}</p>
                    {current ? (
                      <p className="text-[11px] text-emerald-400">
                        Ativo: {current.sponsorName} · {formatMoney(current.annualValue)}/ano (até {formatDatePtBr(current.endDate)})
                      </p>
                    ) : (
                      <p className="text-[11px] text-[var(--text-secondary)]">
                        Proposta: <strong>{offer.sponsorName}</strong> · {formatMoney(offer.annualValue)}/ano ({offer.durationYears}a)
                      </p>
                    )}
                  </div>
                  <button
                    type="button"
                    onClick={() => void signSponsor(offer)}
                    className="rounded-lg bg-[var(--accent-primary)] px-3 py-1.5 text-[11px] font-bold text-slate-950 hover:opacity-90"
                  >
                    {current ? "Renovar" : "Assinar"}
                  </button>
                </div>
              );
            })}
          </div>
        </section>

        {/* Banking & Loans */}
        <section className="space-y-4 rounded-2xl border border-[var(--border-subtle)] bg-[var(--bg-surface)] p-5 shadow">
          <div className="flex items-center gap-2">
            <Landmark className="h-4 w-4 text-[var(--accent-secondary)]" />
            <h2 className="text-sm font-bold">Bancos &amp; Empréstimos ({activeLoans.length}/3 ativos)</h2>
          </div>

          <div className="space-y-2">
            {loanOffers.map((offer) => (
              <div
                key={offer.id}
                className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-elevated)]/60 p-3 text-xs"
              >
                <div>
                  <p className="font-bold">
                    {offer.bankName} — {offer.label}
                  </p>
                  <p className="text-[11px] text-[var(--text-secondary)]">
                    Crédito: {formatMoney(offer.principal)} · {offer.months}x de {formatMoney(offer.monthlyPayment)} ({(offer.monthlyInterestRate * 100).toFixed(1)}% a.m.)
                  </p>
                </div>
                <button
                  type="button"
                  disabled={activeLoans.length >= 3}
                  onClick={() => void takeLoan(offer)}
                  className="rounded-lg border border-[var(--accent-secondary)] bg-[var(--accent-secondary)]/15 px-3 py-1.5 text-[11px] font-bold text-[var(--accent-secondary)] hover:bg-[var(--accent-secondary)]/25 disabled:opacity-40"
                >
                  Contratar
                </button>
              </div>
            ))}
          </div>

          {activeLoans.length > 0 && (
            <div className="space-y-2 border-t border-[var(--border-subtle)] pt-3">
              <h3 className="text-[11px] font-bold uppercase text-[var(--text-secondary)]">
                Empréstimos Ativos
              </h3>
              {activeLoans.map((loan) => (
                <div
                  key={loan.id}
                  className="flex items-center justify-between gap-2 rounded-lg bg-[var(--bg-elevated)] p-2.5 text-xs"
                >
                  <div>
                    <p className="font-semibold">{loan.bankName}</p>
                    <p className="text-[10px] text-[var(--text-secondary)]">
                      Saldo: {formatMoney(loan.remainingBalance)} · {loan.remainingMonths} parcelas restantes
                    </p>
                  </div>
                  <button
                    type="button"
                    disabled={userClub.finances.balance < loan.remainingBalance}
                    onClick={() => void repayLoan(loan.id)}
                    className="rounded-md bg-emerald-500/20 px-2.5 py-1 text-[10px] font-bold text-emerald-300 disabled:opacity-40"
                  >
                    Quitar
                  </button>
                </div>
              ))}
            </div>
          )}
        </section>
      </div>

      {/* Stadium Events */}
      <section className="rounded-2xl border border-[var(--border-subtle)] bg-[var(--bg-surface)] p-5 shadow">
        <div className="mb-3 flex items-center gap-2">
          <Building2 className="h-4 w-4 text-amber-400" />
          <h2 className="text-sm font-bold">Eventos no Estádio (Receita Extra vs. Desgaste do Gramado)</h2>
        </div>

        <form onSubmit={(e) => void handleSchedule(e)} className="grid gap-3 md:grid-cols-4">
          <input
            type="text"
            required
            placeholder="Nome do evento"
            value={eventName}
            onChange={(e) => setEventName(e.target.value)}
            className="rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-elevated)] px-3 py-2 text-xs outline-none focus:border-[var(--accent-primary)]"
          />
          <select
            value={eventType}
            onChange={(e) => setEventType(e.target.value as StadiumEventType)}
            className="rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-elevated)] px-3 py-2 text-xs"
          >
            <option value="concert">Show (-14% gramado)</option>
            <option value="festival">Festival (-20% gramado)</option>
            <option value="corporate">Evento Corporativo (-5% gramado)</option>
          </select>
          <input
            type="date"
            required
            value={eventDate}
            onChange={(e) => setEventDate(e.target.value)}
            className="rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-elevated)] px-3 py-2 text-xs"
          />
          <button
            type="submit"
            className="inline-flex items-center justify-center gap-1.5 rounded-lg bg-[var(--accent-primary)] px-4 py-2 text-xs font-bold text-slate-950 hover:opacity-90"
          >
            <CalendarPlus className="h-3.5 w-3.5" />
            Agendar Evento
          </button>
        </form>

        {stadiumEvents.length > 0 && (
          <div className="mt-4 grid gap-2 sm:grid-cols-2 lg:grid-cols-3">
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
    </div>
  );
}

