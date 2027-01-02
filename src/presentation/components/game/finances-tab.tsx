"use client";

import { useState } from "react";
import {
  AlertTriangle,
  Building2,
  CalendarPlus,
  CheckCircle2,
  Flame,
  Handshake,
  Landmark,
  Lock,
  Mail,
  Target,
  TrendingDown,
  TrendingUp,
} from "lucide-react";
import type { GameSave } from "@/domain/entities/save";
import type { SponsorshipSlot } from "@/domain/types/enums";
import { StadiumRenovationPanel } from "@/presentation/components/game/stadium-renovation-panel";
import {
  formatDatePtBr,
  formatMoney,
  SPONSOR_SLOT_LABELS_PT,
} from "@/presentation/lib/format";
import { useGameStore } from "@/presentation/stores/game-store";

const ALL_SLOTS: readonly SponsorshipSlot[] = [
  "master",
  "sleeve",
  "back",
  "shorts",
  "naming_rights",
];

export function FinancesTab({ save }: { readonly save: GameSave }) {
  const dispatchCommand = useGameStore((s) => s.dispatchCommand);
  const setActiveTab = useGameStore((s) => s.setActiveTab);
  const gameView = useGameStore((s) => s.gameView);

  const userClub = save.world.clubs.find((c) => c.id === save.userClubId);
  const financesView = gameView?.finances ?? null;
  const momentum = financesView?.momentum ?? null;
  const creditProfile = financesView?.creditProfile ?? null;

  const eventGroups = {
    unlocked: financesView?.unlockedEvents ?? [],
    locked: financesView?.lockedEvents ?? [],
  };
  const [selectedPresetId, setSelectedPresetId] = useState(
    eventGroups.unlocked[0]?.id ?? "food-fair",
  );
  const freeDates = financesView?.freeEventDates ?? [];
  const [eventDate, setEventDate] = useState(freeDates[0] ?? save.currentDate);

  if (!userClub || !momentum || !financesView || !creditProfile) {
    return (
      <div className="rounded-2xl border border-[var(--border-subtle)] bg-[var(--bg-surface)] p-8 text-center text-xs text-[var(--text-secondary)]">
        Carregando painel financeiro...
      </div>
    );
  }

  const activeLoans = save.world.loans.filter((l) => l.clubId === userClub.id && l.active);
  const activeSponsors = save.world.sponsorships.filter(
    (sp) => sp.clubId === userClub.id && sp.active,
  );
  const stadiumEvents = save.world.stadiumEvents
    .filter((ev) => ev.clubId === userClub.id)
    .sort((a, b) => a.eventDate.localeCompare(b.eventDate));

  const currentPreset =
    eventGroups.unlocked.find((p) => p.id === selectedPresetId) ?? eventGroups.unlocked[0];
  const repairCost = financesView.pitchRepairCost;
  const maxStadiumCapacity = financesView.maxStadiumCapacity;
  void maxStadiumCapacity;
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

  const handleSchedule = async () => {
    if (!currentPreset) return;
    await dispatchCommand({
      type: "schedule_event",
      input: {
        eventName: currentPreset.name,
        eventType: currentPreset.eventType,
        eventDate: chosenDate,
        revenueMultiplier: currentPreset.revenueMultiplier * momentum.offerMultiplier,
        pitchWear: currentPreset.pitchWear,
      },
    });
  };

  return (
    <div className="space-y-5">
      {/* Preço do Ingresso (Brasfoot Manual p. 2) */}
      <section className="rounded-2xl border border-[var(--border-subtle)] bg-[var(--bg-surface)] p-4 shadow">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div>
            <p className="text-[11px] font-bold uppercase tracking-wider text-[var(--text-secondary)]">
              Preço do Ingresso nos Jogos em Casa
            </p>
            <p className="text-[11px] text-[var(--text-secondary)]">
              Ajuste o valor entre lotar o estádio ou maximizar a renda em decisões.
            </p>
          </div>
          <div className="flex flex-wrap gap-1.5">
            {(
              [
                { id: "low", label: "Baixo", hint: "+16% público" },
                { id: "normal", label: "Normal", hint: "Sugerido" },
                { id: "high", label: "Alto", hint: "+28% valor" },
                { id: "final", label: "Decisão", hint: "+45% valor" },
              ] as const
            ).map((opt) => {
              const active = (userClub.ticketPriceTier ?? "normal") === opt.id;
              return (
                <button
                  key={opt.id}
                  type="button"
                  onClick={() =>
                    void dispatchCommand({ type: "set_ticket_price", tier: opt.id })
                  }
                  className={`rounded-xl border px-3 py-1.5 text-left text-[11px] font-bold transition ${
                    active
                      ? "border-[var(--accent-primary)] bg-[var(--accent-primary)] text-slate-950"
                      : "border-[var(--border-subtle)] bg-[var(--bg-elevated)] text-[var(--text-primary)] hover:border-[var(--accent-primary)]"
                  }`}
                >
                  <span className="block">{opt.label}</span>
                  <span className="block text-[9px] font-normal opacity-80">{opt.hint}</span>
                </button>
              );
            })}
          </div>
        </div>
      </section>

      {/* Organic Club Momentum */}
      <section className="space-y-4">
        <div className="space-y-3 rounded-2xl border border-[var(--border-subtle)] bg-[var(--bg-surface)] p-5 shadow">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div>
              <p className="text-[11px] font-bold uppercase tracking-wider text-[var(--text-secondary)]">
                Momento Comercial &amp; Fase do Clube
              </p>
              <div className="mt-1 flex items-center gap-2">
                <span
                  className={`inline-flex items-center gap-1 rounded-full border px-2.5 py-0.5 text-xs font-bold ${statusStyle}`}
                >
                  {momentum.status === "hot" ? (
                    <Flame className="h-3.5 w-3.5" />
                  ) : momentum.status === "cold" ? (
                    <TrendingDown className="h-3.5 w-3.5" />
                  ) : (
                    <TrendingUp className="h-3.5 w-3.5" />
                  )}
                  {momentum.statusLabel} (
                  {Math.round((momentum.offerMultiplier - 1) * 100) >= 0 ? "+" : ""}
                  {Math.round((momentum.offerMultiplier - 1) * 100)}% nas propostas)
                </span>
              </div>
            </div>
            <div className="text-right">
              <p className="text-[10px] text-[var(--text-secondary)]">Apelo Comercial</p>
              <p className="text-3xl font-black text-[var(--accent-primary)]">
                {momentum.commercialAppeal}
              </p>
            </div>
          </div>

          <div className="space-y-1.5">
            <div className="flex items-center justify-between text-[11px]">
              <span>
                Nível de Marcas {momentum.sponsorTier.level}:{" "}
                <strong>{momentum.sponsorTier.label}</strong>
              </span>
              <span className="text-[var(--text-secondary)]">
                {momentum.sponsorTier.nextAppeal
                  ? `Próximo: ${momentum.sponsorTier.nextAppeal} apelo`
                  : "Nível máximo!"}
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
                <span
                  key={r}
                  className="rounded-md border border-[var(--border-subtle)] bg-[var(--bg-elevated)] px-2 py-0.5 text-[10px] text-[var(--text-secondary)]"
                >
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

        {/* Complete Stadium Renovation, Shops, Contractors & Temporary Venue Panel */}
        <StadiumRenovationPanel
          club={userClub}
          stadiumLevel={momentum.stadiumTier.level}
          stadiumTierLabel={momentum.stadiumTier.label}
          profile={financesView.stadiumProfile}
          temporaryVenueOffers={financesView.temporaryVenueOffers}
          activeProjectProgress={financesView.activeProjectProgress}
          pitchRepairCost={repairCost}
        />
      </section>

      {/* Financial Health Strip */}
      <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
        <div className="rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-surface)] px-4 py-3 text-xs shadow">
          <span className="text-[var(--text-secondary)]">Saldo em Caixa</span>
          <p className="text-lg font-black text-[var(--accent-primary)]">
            {formatMoney(userClub.finances.balance)}
          </p>
        </div>
        <div className="rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-surface)] px-4 py-3 text-xs shadow">
          <span className="text-[var(--text-secondary)]">Orçamento Anual Oficial</span>
          <p className="text-base font-black text-[var(--accent-secondary)]">
            {userClub.finances.officialAnnualRevenue
              ? formatMoney(userClub.finances.officialAnnualRevenue)
              : "—"}
          </p>
          {userClub.finances.budgetSourceNote && (
            <p className="truncate text-[10px] text-[var(--text-secondary)]" title={userClub.finances.budgetSourceNote}>
              {userClub.finances.budgetSourceNote}
            </p>
          )}
        </div>
        <div className="rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-surface)] px-4 py-3 text-xs shadow">
          <span className="text-[var(--text-secondary)]">Dívida / Folha Mensal</span>
          <p className="text-sm font-bold text-amber-400">
            {formatMoney(userClub.finances.totalDebt)} ·{" "}
            {formatMoney(userClub.finances.monthlyWageBill)}/mês
          </p>
        </div>
        <div className="rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-surface)] px-4 py-3 text-xs shadow">
          <span className="text-[var(--text-secondary)]">Fair Play / Transferban</span>
          <p className="mt-0.5 flex items-center gap-1.5 font-bold">
            {transferbanActive ? (
              <>
                <AlertTriangle className="h-4 w-4 text-rose-400" />
                <span className="text-rose-400">
                  Bloqueado até {formatDatePtBr(userClub.finances.transferbanUntil ?? "")}
                </span>
              </>
            ) : (
              <>
                <CheckCircle2 className="h-4 w-4 text-emerald-400" />
                <span className="text-emerald-400">
                  Regular ({userClub.finances.missedPayments} atrasos)
                </span>
              </>
            )}
          </p>
        </div>
      </div>

      {/* Email-Driven Dynamic Sponsors */}
      <section className="space-y-4 rounded-2xl border border-[var(--border-subtle)] bg-[var(--bg-surface)] p-5 shadow">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div className="flex items-center gap-2">
            <Handshake className="h-4 w-4 text-[var(--accent-primary)]" />
            <h2 className="text-sm font-bold">
              Patrocínios Ativos ({activeSponsors.length}/5) &amp; Propostas via E-mail
            </h2>
          </div>
          <button
            type="button"
            onClick={() => setActiveTab("inbox")}
            className="inline-flex items-center gap-1.5 rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-elevated)] px-3 py-1.5 text-[11px] font-bold hover:border-[var(--accent-primary)]"
          >
            <Mail className="h-3.5 w-3.5 text-[var(--accent-primary)]" />
            Abrir Caixa de Entrada
          </button>
        </div>

        {/* Active Slots Overview */}
        <div className="grid gap-2 sm:grid-cols-2 lg:grid-cols-5">
          {ALL_SLOTS.map((slot) => {
            const active = activeSponsors.find((sp) => sp.slot === slot);
            return (
              <div
                key={slot}
                className={`rounded-xl border p-3 text-xs ${
                  active
                    ? "border-emerald-500/40 bg-emerald-500/10"
                    : "border-dashed border-[var(--border-subtle)] bg-[var(--bg-elevated)]/30"
                }`}
              >
                <p className="text-[10px] font-bold uppercase tracking-wider text-[var(--text-secondary)]">
                  {SPONSOR_SLOT_LABELS_PT[slot]}
                </p>
                {active ? (
                  <>
                    <p className="mt-1 truncate font-black text-emerald-300">
                      {active.sponsorName}
                    </p>
                    <p className="text-[11px] font-bold">
                      {formatMoney(active.annualValue)}/ano
                    </p>
                    {active.goal && (
                      <p
                        className="mt-1 flex items-center gap-1 text-[10px] font-semibold text-amber-300"
                        title={active.goal.description}
                      >
                        <Target className="h-3 w-3 shrink-0" />
                        <span className="truncate">{active.goal.title}</span>
                      </p>
                    )}
                    <p className="text-[10px] text-[var(--text-secondary)]">
                      Até {formatDatePtBr(active.endDate)}
                    </p>
                  </>
                ) : (
                  <p className="mt-1 text-[11px] text-[var(--text-secondary)]">
                    Sem patrocinador
                  </p>
                )}
              </div>
            );
          })}
        </div>

        {/* Pending Email Proposals */}
        <div className="space-y-2 border-t border-[var(--border-subtle)] pt-3">
          <p className="text-[11px] font-bold uppercase tracking-wider text-[var(--text-secondary)]">
            Propostas Abertas na Caixa de Entrada ({financesView.pendingSponsorEmails.length})
          </p>
          {financesView.pendingSponsorEmails.length === 0 ? (
            <div className="rounded-xl border border-dashed border-[var(--border-subtle)] bg-[var(--bg-elevated)]/30 p-5 text-center text-xs text-[var(--text-secondary)]">
              <p className="font-semibold text-[var(--text-primary)]">
                Nenhuma marca procurou o clube ainda.
              </p>
              <p className="mt-1 text-[11px]">
                Conquiste vitórias, ganhe visibilidade e acompanhe sua Caixa de Entrada! Clubes
                pequenos começam sem patrocínio e atraem empresas conforme evoluem.
              </p>
            </div>
          ) : (
            <div className="grid gap-3 md:grid-cols-3">
              {financesView.pendingSponsorEmails.map((mail) => {
                const offer = mail.sponsorOffer;
                if (!offer) return null;
                return (
                  <div
                    key={mail.id}
                    className="flex flex-col justify-between gap-3 rounded-xl border border-emerald-500/35 bg-emerald-500/10 p-4 text-xs"
                  >
                    <div>
                      <div className="flex items-center justify-between">
                        <span className="rounded-full bg-[var(--bg-surface)] px-2 py-0.5 text-[10px] font-bold text-emerald-300">
                          {SPONSOR_SLOT_LABELS_PT[offer.slot]}
                        </span>
                        <span className="text-[10px] text-[var(--text-secondary)]">
                          {offer.durationYears} ano(s)
                        </span>
                      </div>
                      <h3 className="mt-2 text-sm font-black">{offer.sponsorName}</h3>
                      <p className="text-[10px] text-[var(--text-secondary)]">
                        {offer.tierLabel} · {offer.profileLabel}
                      </p>
                      <p className="mt-1 text-lg font-black text-[var(--accent-primary)]">
                        {formatMoney(offer.annualValue)}
                        <span className="text-[10px] font-normal text-[var(--text-secondary)]">
                          /ano
                        </span>
                      </p>
                      <p className="text-[11px] text-[var(--text-secondary)]">
                        Bônus por meta: {formatMoney(offer.performanceBonus)}
                      </p>
                      {offer.goal && (
                        <div className="mt-2 rounded-lg border border-amber-400/30 bg-amber-500/10 p-2 text-[10px]">
                          <p className="inline-flex items-center gap-1 font-bold uppercase tracking-wider text-amber-300">
                            <Target className="h-3 w-3" />
                            Meta: {offer.goal.title}
                          </p>
                          <p className="mt-0.5 text-[var(--text-secondary)]">
                            {offer.goal.description}
                          </p>
                        </div>
                      )}
                    </div>
                    <div className="flex gap-2">
                      <button
                        type="button"
                        onClick={() =>
                          void dispatchCommand({
                            type: "respond_inbox_offer",
                            emailId: mail.id,
                            decision: "accept",
                          })
                        }
                        className="flex-1 rounded-lg bg-emerald-500 py-2 text-xs font-bold text-slate-950 hover:opacity-90"
                      >
                        Aceitar
                      </button>
                      <button
                        type="button"
                        onClick={() =>
                          void dispatchCommand({
                            type: "respond_inbox_offer",
                            emailId: mail.id,
                            decision: "decline",
                          })
                        }
                        className="rounded-lg border border-rose-500/40 bg-rose-500/15 px-3 py-2 text-xs font-bold text-rose-300"
                      >
                        Recusar
                      </button>
                    </div>
                  </div>
                );
              })}
            </div>
          )}
        </div>
      </section>

      {/* Bank Relationship & Credit Score Progression */}
      <section className="space-y-4 rounded-2xl border border-[var(--border-subtle)] bg-[var(--bg-surface)] p-5 shadow">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div className="flex items-center gap-2">
            <Landmark className="h-4 w-4 text-[var(--accent-secondary)]" />
            <div>
              <h2 className="text-sm font-bold">
                Relacionamento Bancário &amp; Crédito ({activeLoans.length}/{creditProfile.maxActiveLoans} ativos)
              </h2>
              <p className="text-[11px] text-[var(--text-secondary)]">
                {creditProfile.tier.summary}
              </p>
            </div>
          </div>
          <div className="text-right">
            <p className="text-[10px] font-bold uppercase tracking-wider text-[var(--text-secondary)]">
              Nível {creditProfile.tier.level}/5 · {creditProfile.tier.label}
            </p>
            <p className="text-2xl font-black text-[var(--accent-secondary)]">
              {creditProfile.score}
              <span className="text-xs font-normal text-[var(--text-secondary)]">/1000</span>
            </p>
          </div>
        </div>

        <div className="space-y-1.5">
          <div className="h-2.5 w-full overflow-hidden rounded-full bg-[var(--bg-elevated)]">
            <div
              className="h-full bg-gradient-to-r from-amber-400 via-sky-400 to-emerald-400 transition-all"
              style={{ width: `${Math.min(100, Math.round(creditProfile.score / 10))}%` }}
            />
          </div>
          <div className="flex flex-wrap justify-between gap-2 text-[10px] text-[var(--text-secondary)]">
            <span>
              Quitados: <strong className="text-[var(--text-primary)]">{creditProfile.loansRepaidCount}</strong> ·
              Parcelas em dia: <strong className="text-emerald-400">{creditProfile.installmentsPaidOnTime}</strong> ·
              Atrasos: <strong className="text-rose-400">{creditProfile.missedLoanPayments}</strong>
            </span>
            <span>
              {creditProfile.tier.nextScoreThreshold
                ? `Próximo nível em ${creditProfile.tier.nextScoreThreshold} pts`
                : "Crédito máximo global atingido!"}
            </span>
          </div>
        </div>

        <div className="grid gap-3 md:grid-cols-3">
          {creditProfile.unlockedOffers.map((offer) => (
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
                  {offer.months}x de {formatMoney(offer.monthlyPayment)} (
                  {(offer.monthlyInterestRate * 100).toFixed(2)}% a.m.)
                </p>
              </div>
              <button
                type="button"
                disabled={activeLoans.length >= creditProfile.maxActiveLoans}
                onClick={() => void dispatchCommand({ type: "take_loan", offer })}
                className="w-full rounded-lg border border-[var(--accent-secondary)] bg-[var(--accent-secondary)]/15 py-2 text-xs font-bold text-[var(--accent-secondary)] hover:bg-[var(--accent-secondary)]/25 disabled:opacity-40"
              >
                {activeLoans.length >= creditProfile.maxActiveLoans
                  ? "Limite de contratos atingido"
                  : "Contratar"}
              </button>
            </div>
          ))}
        </div>

        {creditProfile.lockedOffers.length > 0 && (
          <div className="space-y-2 border-t border-[var(--border-subtle)] pt-3">
            <p className="text-[11px] font-bold uppercase tracking-wider text-[var(--text-secondary)]">
              Próximos Bancos Bloqueados
            </p>
            <div className="grid gap-2 sm:grid-cols-2 lg:grid-cols-4">
              {creditProfile.lockedOffers.map((offer) => (
                <div
                  key={offer.id}
                  className="rounded-xl border border-dashed border-[var(--border-subtle)] bg-[var(--bg-elevated)]/30 p-3 text-[11px] opacity-75"
                >
                  <p className="flex items-center gap-1.5 font-bold">
                    <Lock className="h-3 w-3 text-[var(--text-secondary)]" />
                    {offer.bankName}
                  </p>
                  <p className="mt-1 text-xs font-black text-[var(--text-secondary)]">
                    Até {formatMoney(offer.principal)} ({(offer.monthlyInterestRate * 100).toFixed(2)}% a.m.)
                  </p>
                  <p className="mt-0.5 text-[10px] text-[var(--text-secondary)]">
                    Requer Score {offer.requiredScore}+ ({offer.requiredTierLabel})
                  </p>
                </div>
              ))}
            </div>
          </div>
        )}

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
                  onClick={() => void dispatchCommand({ type: "repay_loan", loanId: loan.id })}
                  className="rounded-md bg-emerald-500/20 px-3 py-1 text-[10px] font-bold text-emerald-300 disabled:opacity-40"
                >
                  Quitar (+65 pts)
                </button>
              </div>
            ))}
          </div>
        )}
      </section>

      {/* Dynamic Stadium Events (Promoter Proposals + Self-Booking when unlocked) */}
      <section className="space-y-4 rounded-2xl border border-[var(--border-subtle)] bg-[var(--bg-surface)] p-5 shadow">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div className="flex items-center gap-2">
            <Building2 className="h-4 w-4 text-amber-400" />
            <h2 className="text-sm font-bold">
              Eventos no Estádio (Arena Nível {momentum.stadiumTier.level})
            </h2>
          </div>
          <span className="text-[11px] text-[var(--text-secondary)]">
            Aumente o estádio e melhore a fase para liberar produtoras maiores
          </span>
        </div>

        {/* Pending Promoter Proposals via E-mail */}
        {financesView.pendingEventEmails.length > 0 && (
          <div className="grid gap-3 md:grid-cols-2">
            {financesView.pendingEventEmails.map((mail) => {
              const ev = mail.eventOffer;
              if (!ev) return null;
              return (
                <div
                  key={mail.id}
                  className="flex flex-col justify-between gap-3 rounded-xl border border-amber-500/40 bg-amber-500/10 p-4 text-xs"
                >
                  <div>
                    <div className="flex items-center justify-between">
                      <span className="rounded-full bg-amber-500/20 px-2 py-0.5 text-[10px] font-bold text-amber-200">
                        Proposta via E-mail · {ev.promoterName}
                      </span>
                      <span className="text-[10px] text-rose-300">-{ev.pitchWear}% gramado</span>
                    </div>
                    <h3 className="mt-2 text-sm font-black">{ev.eventName}</h3>
                    <p className="mt-1 text-base font-black text-emerald-400">
                      +{formatMoney(ev.revenue)} · {formatDatePtBr(ev.suggestedDate)}
                    </p>
                  </div>
                  <div className="flex gap-2">
                    <button
                      type="button"
                      onClick={() =>
                        void dispatchCommand({
                          type: "respond_inbox_offer",
                          emailId: mail.id,
                          decision: "accept",
                        })
                      }
                      className="flex-1 rounded-lg bg-amber-400 py-2 text-xs font-bold text-slate-950 hover:opacity-90"
                    >
                      Aceitar &amp; Agendar
                    </button>
                    <button
                      type="button"
                      onClick={() =>
                        void dispatchCommand({
                          type: "respond_inbox_offer",
                          emailId: mail.id,
                          decision: "decline",
                        })
                      }
                      className="rounded-lg border border-rose-500/40 bg-rose-500/15 px-3 py-2 text-xs font-bold text-rose-300"
                    >
                      Recusar
                    </button>
                  </div>
                </div>
              );
            })}
          </div>
        )}

        {financesView.canSelfScheduleEvents ? (
          <>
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
                      <span className="text-[10px] font-bold text-rose-300">
                        -{preset.pitchWear}% gramado
                      </span>
                    </div>
                    <p className="mt-1 text-sm font-black text-emerald-400">
                      +{formatMoney(financesView.estimatedEventRevenueById[preset.id] ?? 0)}
                    </p>
                    <p className="mt-1 text-[10px] text-[var(--text-secondary)]">
                      {preset.description}
                    </p>
                  </button>
                );
              })}
            </div>

            <div className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-elevated)]/50 p-3">
              <div className="flex flex-wrap items-center gap-1.5 text-xs">
                <span className="mr-1 font-semibold text-[var(--text-secondary)]">
                  Datas livres:
                </span>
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
          </>
        ) : (
          <div className="rounded-xl border border-dashed border-[var(--border-subtle)] bg-[var(--bg-elevated)]/30 p-5 text-center text-xs text-[var(--text-secondary)]">
            <p className="font-semibold text-[var(--text-primary)]">
              Agenda comercial sob demanda bloqueada para estádios iniciais.
            </p>
            <p className="mt-1 text-[11px]">
              Produtoras locais enviarão propostas pela <strong>Caixa de Entrada</strong> conforme o
              clube jogar partidas. Amplie o estádio (12.000+ lugares) ou alcance apelo 28+ para
              liberar agendamento direto!
            </p>
          </div>
        )}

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
                    Requer: {preset.minCapacity.toLocaleString("pt-BR")}+ lugares · Apelo{" "}
                    {preset.minAppeal}+
                  </p>
                </div>
              ))}
            </div>
          </div>
        )}

        {stadiumEvents.length > 0 && (
          <div className="grid gap-2 sm:grid-cols-2 lg:grid-cols-3">
            {stadiumEvents.map((ev) => (
              <div
                key={ev.id}
                className="rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-elevated)]/60 p-3 text-xs"
              >
                <div className="flex items-center justify-between">
                  <strong className="truncate">{ev.eventName}</strong>
                  <span
                    className={`text-[10px] font-bold ${
                      ev.processed ? "text-emerald-400" : "text-amber-400"
                    }`}
                  >
                    {ev.processed ? "Realizado" : "Agendado"}
                  </span>
                </div>
                <p className="mt-1 text-[11px] text-[var(--text-secondary)]">
                  {formatDatePtBr(ev.eventDate)} · +{formatMoney(ev.revenue)} · -{ev.pitchWear}%
                  gramado
                </p>
              </div>
            ))}
          </div>
        )}
      </section>
    </div>
  );
}
