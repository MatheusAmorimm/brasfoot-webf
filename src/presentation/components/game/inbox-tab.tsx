"use client";

import { useEffect, useMemo, useRef, useState } from "react";
import {
  Building2,
  CheckCheck,
  CheckCircle2,
  Clock,
  Handshake,
  Landmark,
  Mail,
  MailOpen,
  Shield,
  Sparkles,
  Target,
  XCircle,
} from "lucide-react";
import type {
  ManagerEmail,
  ManagerEmailCategory,
} from "@/domain/entities/inbox";
import type { GameSave } from "@/domain/entities/save";
import {
  formatDatePtBr,
  formatMoney,
  SPONSOR_SLOT_LABELS_PT,
} from "@/presentation/lib/format";
import { useGameStore } from "@/presentation/stores/game-store";

type FilterKey = "all" | "sponsor_offer" | "stadium_event_offer" | "bank_credit" | "board";

const CATEGORY_LABELS: Readonly<Record<ManagerEmailCategory, string>> = {
  welcome: "Diretoria",
  sponsor_offer: "Patrocínio",
  stadium_event_offer: "Evento",
  bank_credit: "Banco",
  board: "Diretoria",
  press: "Imprensa",
};

const FILTER_OPTIONS: ReadonlyArray<{ id: FilterKey; label: string }> = [
  { id: "all", label: "Todos" },
  { id: "sponsor_offer", label: "Patrocínios" },
  { id: "stadium_event_offer", label: "Eventos" },
  { id: "bank_credit", label: "Bancos" },
  { id: "board", label: "Diretoria" },
];

function CategoryIcon({ category }: { readonly category: ManagerEmailCategory }) {
  switch (category) {
    case "sponsor_offer":
      return <Handshake className="h-4 w-4 text-emerald-400" />;
    case "stadium_event_offer":
      return <Building2 className="h-4 w-4 text-amber-400" />;
    case "bank_credit":
      return <Landmark className="h-4 w-4 text-sky-400" />;
    default:
      return <Shield className="h-4 w-4 text-[var(--accent-primary)]" />;
  }
}

function StatusBadge({ email }: { readonly email: ManagerEmail }) {
  if (email.actionStatus === "pending") {
    return (
      <span className="inline-flex items-center gap-1 rounded-full bg-amber-500/20 px-2 py-0.5 text-[10px] font-bold text-amber-300">
        <Clock className="h-3 w-3" />
        Pendente
      </span>
    );
  }
  if (email.actionStatus === "accepted") {
    return (
      <span className="inline-flex items-center gap-1 rounded-full bg-emerald-500/20 px-2 py-0.5 text-[10px] font-bold text-emerald-300">
        <CheckCircle2 className="h-3 w-3" />
        Aceito
      </span>
    );
  }
  if (email.actionStatus === "declined") {
    return (
      <span className="inline-flex items-center gap-1 rounded-full bg-rose-500/20 px-2 py-0.5 text-[10px] font-bold text-rose-300">
        <XCircle className="h-3 w-3" />
        Recusado
      </span>
    );
  }
  if (email.actionStatus === "expired") {
    return (
      <span className="rounded-full bg-[var(--bg-elevated)] px-2 py-0.5 text-[10px] font-semibold text-[var(--text-secondary)]">
        Expirado
      </span>
    );
  }
  return null;
}

export function InboxTab({ save }: { readonly save: GameSave }) {
  const dispatchCommand = useGameStore((s) => s.dispatchCommand);
  const setActiveTab = useGameStore((s) => s.setActiveTab);

  const [filter, setFilter] = useState<FilterKey>("all");
  const emails = useMemo(() => [...(save.world.inbox ?? [])].reverse(), [save.world.inbox]);

  const filtered = useMemo(() => {
    if (filter === "all") return emails;
    if (filter === "board") {
      return emails.filter((e) => e.category === "welcome" || e.category === "board" || e.category === "press");
    }
    return emails.filter((e) => e.category === filter);
  }, [emails, filter]);

  const [selectedId, setSelectedId] = useState<string | null>(emails[0]?.id ?? null);
  const selected = filtered.find((e) => e.id === selectedId) ?? filtered[0] ?? null;
  const markedIdsRef = useRef<Set<string>>(new Set());

  const unreadCount = emails.filter((e) => !e.read).length;
  const pendingCount = emails.filter((e) => e.actionStatus === "pending").length;

  useEffect(() => {
    if (selected && !selected.read && !markedIdsRef.current.has(selected.id)) {
      markedIdsRef.current.add(selected.id);
      void dispatchCommand({ type: "mark_email_read", emailId: selected.id });
    }
  }, [selected, dispatchCommand]);

  const handleSelect = (email: ManagerEmail) => {
    setSelectedId(email.id);
    if (!email.read && !markedIdsRef.current.has(email.id)) {
      markedIdsRef.current.add(email.id);
      void dispatchCommand({ type: "mark_email_read", emailId: email.id });
    }
  };

  return (
    <div className="space-y-5">
      {/* Header Banner */}
      <div className="relative overflow-hidden rounded-2xl border border-white/10 bg-[var(--bg-surface)] px-6 py-5 shadow-lg">
        <div
          className="pointer-events-none absolute inset-0 bg-cover bg-center opacity-20"
          style={{ backgroundImage: "url('/assets/backgrounds/hero-stadium.jpg')" }}
        />
        <div className="pointer-events-none absolute inset-0 bg-gradient-to-r from-[var(--bg-surface)] via-[var(--bg-surface)]/85 to-transparent" />
        <div className="relative z-10 flex flex-wrap items-center justify-between gap-4">
          <div>
            <p className="text-[10px] font-bold uppercase tracking-widest text-[var(--accent-primary)]">
              Central de Comunicações
            </p>
            <h2 className="mt-0.5 text-xl font-black">Caixa de Entrada do Treinador</h2>
            <p className="text-xs text-[var(--text-secondary)]">
              Propostas comerciais, eventos de estádio, avisos bancários e recados da diretoria.
            </p>
          </div>
          <div className="flex items-center gap-3 text-xs">
            <div className="rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-elevated)]/90 px-3.5 py-2 text-center">
              <p className="text-lg font-black text-[var(--accent-primary)]">{unreadCount}</p>
              <p className="text-[10px] text-[var(--text-secondary)]">Não lidos</p>
            </div>
            <div className="rounded-xl border border-amber-500/30 bg-amber-500/10 px-3.5 py-2 text-center">
              <p className="text-lg font-black text-amber-300">{pendingCount}</p>
              <p className="text-[10px] text-amber-200/80">Propostas</p>
            </div>
          </div>
        </div>
      </div>

      {/* Category Filter Bar */}
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="flex flex-wrap gap-2">
          {FILTER_OPTIONS.map((opt) => (
            <button
              key={opt.id}
              type="button"
              onClick={() => setFilter(opt.id)}
              className={`rounded-xl border px-3.5 py-1.5 text-xs font-bold transition ${
                filter === opt.id
                  ? "border-[var(--accent-primary)] bg-[var(--accent-primary)] text-[var(--accent-contrast)]"
                  : "border-[var(--border-subtle)] bg-[var(--bg-surface)] text-[var(--text-secondary)] hover:text-[var(--text-primary)]"
              }`}
            >
              {opt.label}
            </button>
          ))}
        </div>
        {unreadCount > 0 && (
          <button
            type="button"
            onClick={() => void dispatchCommand({ type: "mark_all_emails_read" })}
            className="inline-flex items-center gap-1.5 rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-surface)] px-3 py-1.5 text-xs font-semibold text-[var(--text-secondary)] transition hover:border-[var(--accent-primary)] hover:text-[var(--text-primary)]"
          >
            <CheckCheck className="h-3.5 w-3.5 text-[var(--accent-primary)]" />
            Marcar tudo como lido
          </button>
        )}
      </div>

      {/* 2-Pane PES/FIFA Inbox Layout */}
      <div className="grid gap-4 lg:grid-cols-12">
        {/* Message List */}
        <div className="space-y-2 rounded-2xl border border-[var(--border-subtle)] bg-[var(--bg-surface)] p-3 shadow lg:col-span-5">
          {filtered.length === 0 ? (
            <div className="flex flex-col items-center justify-center gap-2 py-12 text-center text-xs text-[var(--text-secondary)]">
              <MailOpen className="h-8 w-8 opacity-40" />
              <p className="font-semibold">Nenhuma mensagem nesta categoria.</p>
              <p className="max-w-xs text-[11px]">
                Avance rodadas e vença jogos para receber propostas de patrocinadores e eventos.
              </p>
            </div>
          ) : (
            <div className="max-h-[560px] space-y-1.5 overflow-y-auto pr-1">
              {filtered.map((mail) => {
                const active = selected?.id === mail.id;
                return (
                  <button
                    key={mail.id}
                    type="button"
                    onClick={() => handleSelect(mail)}
                    className={`flex w-full items-start gap-3 rounded-xl border p-3 text-left transition ${
                      active
                        ? "border-[var(--accent-primary)] bg-[var(--accent-primary)]/12"
                        : "border-[var(--border-subtle)] bg-[var(--bg-elevated)]/40 hover:border-[var(--border-strong)]"
                    }`}
                  >
                    <div className="mt-0.5 flex h-8 w-8 shrink-0 items-center justify-center rounded-lg bg-[var(--bg-surface)]">
                      <CategoryIcon category={mail.category} />
                    </div>
                    <div className="min-w-0 flex-1">
                      <div className="flex items-center justify-between gap-2">
                        <span className="inline-flex items-center gap-1.5 truncate text-[10px] font-bold uppercase tracking-wider text-[var(--text-secondary)]">
                          {!mail.read && (
                            <span className="h-2 w-2 shrink-0 rounded-full bg-[var(--accent-primary)]" />
                          )}
                          {CATEGORY_LABELS[mail.category]} · {mail.senderName}
                        </span>
                        <span className="shrink-0 text-[10px] text-[var(--text-secondary)]">
                          {formatDatePtBr(mail.date)}
                        </span>
                      </div>
                      <p className={`mt-0.5 truncate text-xs ${mail.read ? "font-semibold" : "font-black text-[var(--text-primary)]"}`}>
                        {mail.subject}
                      </p>
                      <div className="mt-1.5 flex items-center justify-between gap-2">
                        <span className="truncate text-[10px] text-[var(--text-secondary)]">
                          {mail.senderRole}
                        </span>
                        <StatusBadge email={mail} />
                      </div>
                    </div>
                  </button>
                );
              })}
            </div>
          )}
        </div>

        {/* Message Viewer */}
        <div className="rounded-2xl border border-[var(--border-subtle)] bg-[var(--bg-surface)] p-6 shadow lg:col-span-7">
          {!selected ? (
            <div className="flex h-full min-h-[320px] flex-col items-center justify-center gap-2 text-center text-xs text-[var(--text-secondary)]">
              <Mail className="h-10 w-10 opacity-30" />
              <p>Selecione uma mensagem para ler os detalhes.</p>
            </div>
          ) : (
            <div className="space-y-5">
              <div className="flex flex-wrap items-start justify-between gap-3 border-b border-[var(--border-subtle)] pb-4">
                <div className="flex items-start gap-3">
                  <div className="flex h-11 w-11 shrink-0 items-center justify-center rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-elevated)]">
                    <CategoryIcon category={selected.category} />
                  </div>
                  <div>
                    <p className="text-[10px] font-bold uppercase tracking-wider text-[var(--accent-secondary)]">
                      {CATEGORY_LABELS[selected.category]} · {formatDatePtBr(selected.date)}
                    </p>
                    <h3 className="mt-0.5 text-lg font-black leading-snug">{selected.subject}</h3>
                    <p className="text-xs text-[var(--text-secondary)]">
                      De: <strong className="text-[var(--text-primary)]">{selected.senderName}</strong> ({selected.senderRole})
                    </p>
                  </div>
                </div>
                <StatusBadge email={selected} />
              </div>

              <p className="whitespace-pre-line text-sm leading-relaxed text-[var(--text-primary)]/90">
                {selected.body}
              </p>

              {/* Sponsor Offer Card */}
              {selected.sponsorOffer && (
                <div className="space-y-4 rounded-2xl border border-emerald-500/35 bg-emerald-500/10 p-5">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <span className="inline-flex items-center gap-1.5 text-xs font-black uppercase tracking-wider text-emerald-300">
                      <Sparkles className="h-4 w-4" />
                      Proposta de Patrocínio
                    </span>
                    <span className="rounded-full bg-emerald-500/20 px-2.5 py-0.5 text-[10px] font-bold text-emerald-200">
                      {selected.sponsorOffer.tierLabel} · {selected.sponsorOffer.profileLabel}
                    </span>
                  </div>

                  <div className="grid gap-3 sm:grid-cols-3 text-xs">
                    <div className="rounded-xl bg-[var(--bg-surface)]/80 p-3">
                      <p className="text-[10px] text-[var(--text-secondary)]">Espaço</p>
                      <p className="mt-0.5 font-bold">{SPONSOR_SLOT_LABELS_PT[selected.sponsorOffer.slot]}</p>
                    </div>
                    <div className="rounded-xl bg-[var(--bg-surface)]/80 p-3">
                      <p className="text-[10px] text-[var(--text-secondary)]">Valor Anual Fixo</p>
                      <p className="mt-0.5 text-base font-black text-emerald-400">
                        {formatMoney(selected.sponsorOffer.annualValue)}
                      </p>
                    </div>
                    <div className="rounded-xl bg-[var(--bg-surface)]/80 p-3">
                      <p className="text-[10px] text-[var(--text-secondary)]">Bônus por Meta</p>
                      <p className="mt-0.5 font-bold text-amber-300">
                        +{formatMoney(selected.sponsorOffer.performanceBonus)}
                      </p>
                    </div>
                  </div>

                  {selected.sponsorOffer.goal && (
                    <div className="flex items-start gap-2.5 rounded-xl border border-amber-400/35 bg-amber-500/10 p-3 text-xs">
                      <Target className="mt-0.5 h-4 w-4 shrink-0 text-amber-300" />
                      <div className="min-w-0">
                        <p className="text-[10px] font-bold uppercase tracking-wider text-amber-300">
                          Meta exigida pelo patrocinador
                        </p>
                        <p className="font-bold text-[var(--text-primary)]">
                          {selected.sponsorOffer.goal.title}
                        </p>
                        <p className="text-[11px] text-[var(--text-secondary)]">
                          {selected.sponsorOffer.goal.description}
                        </p>
                      </div>
                    </div>
                  )}

                  <p className="text-[11px] text-[var(--text-secondary)]">
                    Duração: <strong>{selected.sponsorOffer.durationYears} ano(s)</strong>
                    {selected.expiresOnDate ? ` · Válida até ${formatDatePtBr(selected.expiresOnDate)}` : ""}
                  </p>

                  {selected.actionStatus === "pending" && (
                    <div className="flex flex-wrap gap-2.5">
                      <button
                        type="button"
                        onClick={() =>
                          void dispatchCommand({
                            type: "respond_inbox_offer",
                            emailId: selected.id,
                            decision: "accept",
                          })
                        }
                        className="flex-1 rounded-xl bg-emerald-500 py-2.5 text-xs font-black text-slate-950 transition hover:opacity-90"
                      >
                        Aceitar e Assinar Contrato
                      </button>
                      <button
                        type="button"
                        onClick={() =>
                          void dispatchCommand({
                            type: "respond_inbox_offer",
                            emailId: selected.id,
                            decision: "decline",
                          })
                        }
                        className="rounded-xl border border-rose-500/40 bg-rose-500/15 px-5 py-2.5 text-xs font-bold text-rose-300 hover:bg-rose-500/25"
                      >
                        Recusar
                      </button>
                    </div>
                  )}
                </div>
              )}

              {/* Stadium Event Offer Card */}
              {selected.eventOffer && (
                <div className="space-y-4 rounded-2xl border border-amber-500/35 bg-amber-500/10 p-5">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <span className="inline-flex items-center gap-1.5 text-xs font-black uppercase tracking-wider text-amber-300">
                      <Building2 className="h-4 w-4" />
                      Proposta de Evento no Estádio
                    </span>
                    <span className="rounded-full bg-amber-500/20 px-2.5 py-0.5 text-[10px] font-bold text-amber-200">
                      {selected.eventOffer.promoterName}
                    </span>
                  </div>

                  <div className="grid gap-3 sm:grid-cols-3 text-xs">
                    <div className="rounded-xl bg-[var(--bg-surface)]/80 p-3">
                      <p className="text-[10px] text-[var(--text-secondary)]">Data Sugerida</p>
                      <p className="mt-0.5 font-bold">{formatDatePtBr(selected.eventOffer.suggestedDate)}</p>
                    </div>
                    <div className="rounded-xl bg-[var(--bg-surface)]/80 p-3">
                      <p className="text-[10px] text-[var(--text-secondary)]">Receita Garantida</p>
                      <p className="mt-0.5 text-base font-black text-emerald-400">
                        +{formatMoney(selected.eventOffer.revenue)}
                      </p>
                    </div>
                    <div className="rounded-xl bg-[var(--bg-surface)]/80 p-3">
                      <p className="text-[10px] text-[var(--text-secondary)]">Desgaste do Gramado</p>
                      <p className="mt-0.5 font-bold text-rose-300">-{selected.eventOffer.pitchWear}%</p>
                    </div>
                  </div>

                  {selected.actionStatus === "pending" && (
                    <div className="flex flex-wrap gap-2.5">
                      <button
                        type="button"
                        onClick={() =>
                          void dispatchCommand({
                            type: "respond_inbox_offer",
                            emailId: selected.id,
                            decision: "accept",
                          })
                        }
                        className="flex-1 rounded-xl bg-amber-400 py-2.5 text-xs font-black text-slate-950 transition hover:opacity-90"
                      >
                        Aceitar e Agendar Evento
                      </button>
                      <button
                        type="button"
                        onClick={() =>
                          void dispatchCommand({
                            type: "respond_inbox_offer",
                            emailId: selected.id,
                            decision: "decline",
                          })
                        }
                        className="rounded-xl border border-rose-500/40 bg-rose-500/15 px-5 py-2.5 text-xs font-bold text-rose-300 hover:bg-rose-500/25"
                      >
                        Recusar
                      </button>
                    </div>
                  )}
                </div>
              )}

              {selected.category === "bank_credit" && save.gameMode === "realistic" && (
                <button
                  type="button"
                  onClick={() => setActiveTab("finances")}
                  className="inline-flex items-center gap-2 rounded-xl border border-sky-500/40 bg-sky-500/15 px-4 py-2 text-xs font-bold text-sky-300 hover:bg-sky-500/25"
                >
                  <Landmark className="h-4 w-4" />
                  Ver Relacionamento Bancário em Finanças
                </button>
              )}
            </div>
          )}
        </div>
      </div>
    </div>
  );
}

