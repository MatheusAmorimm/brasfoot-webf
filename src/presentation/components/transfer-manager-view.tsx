"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import { ArrowLeft, ArrowLeftRight, FlaskConical, Lock, Plus, RefreshCw, Search, ShieldAlert, ShieldCheck, Trash2, UserPlus } from "lucide-react";
import type {
  CatalogClubSummary,
  CatalogPlayerSummary,
  CatalogRegionSummary,
} from "@/application/dtos/catalog.dto";
import type { TransferOverride } from "@/domain/entities/save";
import { trimPlainText } from "@/presentation/lib/ui-validation";
import { AdminCreatePlayerForm } from "@/presentation/components/admin/admin-create-player-form";
import { AppToast } from "@/presentation/components/app-toast";
import { AuthBar } from "@/presentation/components/auth-bar";
import { AuthGate } from "@/presentation/components/auth-gate";
import { ClubBadge } from "@/presentation/components/club-badge";
import { ThemeSwitcher } from "@/presentation/components/theme-switcher";
import { CustomSelect } from "@/presentation/components/ui/custom-select";
import {
  getAdminSecurityTelemetryApi,
  type AdminSecurityTelemetryResponseDto,
} from "@/presentation/lib/backend-api-client";
import { formatDatePtBr, formatMoney, getPositionBadgeClass } from "@/presentation/lib/format";
import { useGameStore } from "@/presentation/stores/game-store";

export function TransferManagerView() {
  const initApp = useGameStore((s) => s.initApp);
  const initialized = useGameStore((s) => s.initialized);
  const authUser = useGameStore((s) => s.authUser);
  const transferOverrides = useGameStore((s) => s.transferOverrides);
  const addOverride = useGameStore((s) => s.addOverride);
  const removeOverride = useGameStore((s) => s.removeOverride);
  const isAdmin = Boolean(authUser?.isAdmin);

  const [activeSection, setActiveSection] = useState<"transfers" | "create" | "security">("transfers");
  const [securityData, setSecurityData] = useState<AdminSecurityTelemetryResponseDto | null>(null);
  const [securityLoading, setSecurityLoading] = useState(false);
  const [securityError, setSecurityError] = useState<string | null>(null);
  const [regions, setRegions] = useState<readonly CatalogRegionSummary[]>([]);
  const [country, setCountry] = useState("BRA");
  const [query, setQuery] = useState("");
  const [players, setPlayers] = useState<readonly CatalogPlayerSummary[]>([]);
  const [selectedPlayer, setSelectedPlayer] = useState<CatalogPlayerSummary | null>(null);

  const [overrideType, setOverrideType] = useState<TransferOverride["overrideType"]>("transfer");
  const [targetClubQuery, setTargetClubQuery] = useState("");
  const [targetClubs, setTargetClubs] = useState<readonly CatalogClubSummary[]>([]);
  const [targetClub, setTargetClub] = useState<CatalogClubSummary | null>(null);
  const [fee, setFee] = useState(0);
  const [notes, setNotes] = useState("");
  const [patchOverall, setPatchOverall] = useState(80);
  const [patchAge, setPatchAge] = useState(24);
  const [patchPotential, setPatchPotential] = useState(84);

  useEffect(() => {
    void initApp();
  }, [initApp]);

  useEffect(() => {
    if (!initialized || !isAdmin) return;
    fetch("/api/catalog/regions")
      .then((r) => r.json())
      .then((d: { regions?: CatalogRegionSummary[] }) => {
        if (d.regions) setRegions(d.regions);
      })
      .catch(() => {});
  }, [initialized, isAdmin]);

  useEffect(() => {
    if (!initialized || !isAdmin) return;
    const params = new URLSearchParams({ country, limit: "40" });
    if (query.trim()) params.set("q", query.trim());
    fetch(`/api/catalog/players?${params.toString()}`)
      .then((r) => r.json())
      .then((d: { players?: CatalogPlayerSummary[] }) => setPlayers(d.players ?? []))
      .catch(() => {});
  }, [initialized, isAdmin, country, query]);

  useEffect(() => {
    if (!initialized || !isAdmin || overrideType !== "transfer") return;
    const params = new URLSearchParams({ limit: "24" });
    if (targetClubQuery.trim()) params.set("q", targetClubQuery.trim());
    else params.set("country", country);
    fetch(`/api/catalog/clubs?${params.toString()}`)
      .then((r) => r.json())
      .then((d: { clubs?: CatalogClubSummary[] }) => setTargetClubs(d.clubs ?? []))
      .catch(() => {});
  }, [initialized, isAdmin, overrideType, targetClubQuery, country]);

  const loadSecurityTelemetry = async () => {
    setSecurityLoading(true);
    setSecurityError(null);
    const res = await getAdminSecurityTelemetryApi();
    if (!res.ok) {
      setSecurityError(res.error);
      setSecurityLoading(false);
      return;
    }
    setSecurityData(res.data);
    setSecurityLoading(false);
  };

  useEffect(() => {
    if (!initialized || !isAdmin || activeSection !== "security") return;
    void loadSecurityTelemetry();
  }, [initialized, isAdmin, activeSection]);

  const handleSelectPlayer = (p: CatalogPlayerSummary) => {
    setSelectedPlayer(p);
    setPatchOverall(p.overall);
    setPatchAge(p.age);
    setPatchPotential(p.potential);
    setFee(p.marketValue);
  };

  async function handleSaveOverride(e: React.FormEvent) {
    e.preventDefault();
    if (!selectedPlayer) return;
    if (overrideType === "transfer" && !targetClub) return;

    const cleanNotes = trimPlainText(notes, 160);

    const override: TransferOverride = {
      id: crypto.randomUUID(),
      playerId: selectedPlayer.id,
      playerName: selectedPlayer.name,
      fromClubId: selectedPlayer.clubId,
      toClubId: overrideType === "transfer" ? (targetClub?.id ?? null) : null,
      overrideType,
      fee,
      notes: cleanNotes || null,
      effectiveDate: new Date().toISOString().slice(0, 10),
      patch:
        overrideType === "attribute_update" || overrideType === "contract_update"
          ? { overall: patchOverall, age: patchAge, potential: patchPotential }
          : undefined,
    };

    await addOverride(override);
    setNotes("");
  }

  if (!initialized) {
    return (
      <AuthGate>
        <div className="flex min-h-screen items-center justify-center bg-[var(--bg-canvas)] text-sm text-[var(--text-secondary)]">
          Carregando permissões...
        </div>
      </AuthGate>
    );
  }

  if (!isAdmin) {
    return (
      <AuthGate>
        <div className="flex min-h-screen flex-col items-center justify-center gap-4 bg-[var(--bg-canvas)] p-6 text-center text-[var(--text-primary)]">
          <div className="flex h-14 w-14 items-center justify-center rounded-2xl border border-amber-500/40 bg-amber-500/15 text-amber-300">
            <Lock className="h-7 w-7" />
          </div>
          <h1 className="text-xl font-black">Acesso Restrito</h1>
          <p className="max-w-sm text-sm text-[var(--text-secondary)]">
            A atualização da base oficial está disponível apenas para contas administradoras.
          </p>
          <Link
            href="/"
            className="inline-flex items-center gap-2 rounded-xl bg-[var(--accent-primary)] px-5 py-2.5 text-sm font-bold text-[var(--accent-contrast)] transition hover:opacity-90"
          >
            <ArrowLeft className="h-4 w-4" />
            Voltar à Central
          </Link>
          <AppToast />
        </div>
      </AuthGate>
    );
  }

  return (
    <AuthGate>
    <div className="min-h-screen bg-[var(--bg-canvas)] text-[var(--text-primary)]">
      <header className="relative overflow-hidden border-b border-[var(--border-subtle)] bg-[var(--bg-surface)]">
        <div
          className="pointer-events-none absolute inset-0 bg-cover bg-center opacity-35"
          style={{ backgroundImage: "url('/assets/backgrounds/transfer-room.jpg')" }}
        />
        <div className="pointer-events-none absolute inset-0 bg-gradient-to-r from-[var(--bg-surface)] via-[var(--bg-surface)]/80 to-[var(--bg-surface)]/95" />
        <div className="relative z-10 mx-auto flex max-w-7xl flex-wrap items-center justify-between gap-3 px-6 py-5">
          <div className="flex items-center gap-3">
            <Link
              href="/"
              className="rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-elevated)] p-2 hover:border-[var(--accent-primary)]"
            >
              <ArrowLeft className="h-4 w-4" />
            </Link>
            <div>
              <h1 className="flex items-center gap-2 text-lg font-bold">
                <ShieldCheck className="h-5 w-5 text-[var(--accent-primary)]" />
                Painel Administrativo
              </h1>
              <p className="text-[11px] text-[var(--text-secondary)]">
                Configuração da base oficial: transferências, ajustes e criação de jogadores.
              </p>
            </div>
          </div>
          <div className="flex flex-wrap items-center gap-3">
            {process.env.NODE_ENV === "development" && (
              <Link
                href="/qa-lab"
                className="inline-flex items-center gap-1.5 rounded-xl border border-[var(--accent-primary)]/40 bg-[var(--accent-primary)]/15 px-3 py-2 text-xs font-bold text-[var(--accent-primary)] transition hover:bg-[var(--accent-primary)]/25"
              >
                <FlaskConical className="h-3.5 w-3.5" />
                Laboratório QA
              </Link>
            )}
            <ThemeSwitcher />
            <AuthBar />
          </div>
        </div>
      </header>

      <main className="mx-auto max-w-7xl space-y-4 px-6 py-6">
        {/* Admin Panel Section Tabs */}
        <div className="flex flex-wrap items-center gap-2 rounded-2xl border border-[var(--border-subtle)] bg-[var(--bg-surface)] p-2 shadow">
          <button
            type="button"
            onClick={() => setActiveSection("transfers")}
            className={`inline-flex items-center gap-2 rounded-xl px-4 py-2 text-xs font-bold transition ${
              activeSection === "transfers"
                ? "bg-[var(--accent-primary)] text-slate-950"
                : "text-[var(--text-secondary)] hover:bg-[var(--bg-elevated)] hover:text-[var(--text-primary)]"
            }`}
          >
            <ArrowLeftRight className="h-3.5 w-3.5" />
            Transferências &amp; Ajustes
          </button>
          <button
            type="button"
            onClick={() => setActiveSection("create")}
            className={`inline-flex items-center gap-2 rounded-xl px-4 py-2 text-xs font-bold transition ${
              activeSection === "create"
                ? "bg-[var(--accent-primary)] text-slate-950"
                : "text-[var(--text-secondary)] hover:bg-[var(--bg-elevated)] hover:text-[var(--text-primary)]"
            }`}
          >
            <UserPlus className="h-3.5 w-3.5" />
            Criar Jogador na Base
          </button>
          <button
            type="button"
            onClick={() => setActiveSection("security")}
            className={`inline-flex items-center gap-2 rounded-xl px-4 py-2 text-xs font-bold transition ${
              activeSection === "security"
                ? "bg-[var(--accent-primary)] text-slate-950"
                : "text-[var(--text-secondary)] hover:bg-[var(--bg-elevated)] hover:text-[var(--text-primary)]"
            }`}
          >
            <ShieldAlert className="h-3.5 w-3.5" />
            Segurança &amp; Honeypots
          </button>
        </div>

        {activeSection === "security" ? (
          <section className="space-y-4 rounded-2xl border border-[var(--border-subtle)] bg-[var(--bg-surface)] p-5 shadow">
            <div className="flex flex-wrap items-center justify-between gap-3">
              <div>
                <h2 className="flex items-center gap-2 text-sm font-bold">
                  <ShieldAlert className="h-4 w-4 text-[var(--accent-primary)]" />
                  Telemetria de Segurança &amp; Honeypots
                </h2>
                <p className="text-[11px] text-[var(--text-secondary)]">
                  Alertas sanitizados de scanners, armadilhas de formulário e RPCs chamariz (zero IPs crus, zero e-mails).
                </p>
              </div>
              <button
                type="button"
                onClick={() => void loadSecurityTelemetry()}
                disabled={securityLoading}
                className="inline-flex items-center gap-1.5 rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-elevated)] px-3 py-1.5 text-xs font-semibold hover:border-[var(--accent-primary)] disabled:opacity-50"
              >
                <RefreshCw className={`h-3.5 w-3.5 ${securityLoading ? "animate-spin" : ""}`} />
                Atualizar
              </button>
            </div>

            {securityError && (
              <p className="rounded-lg border border-rose-500/40 bg-rose-500/15 px-3 py-2 text-xs text-rose-200">
                {securityError}
              </p>
            )}

            {securityData?.migrationPending && (
              <p className="rounded-lg border border-amber-500/40 bg-amber-500/15 px-3 py-2 text-xs text-amber-200">
                A migration de segurança ainda não foi aplicada neste banco Supabase. Execute{" "}
                <code>supabase/migrations/20270102000000_security_hardening_lgpd_honeypots.sql</code>{" "}
                no SQL Editor para ativar a coleta de alertas.
              </p>
            )}

            <div className="grid gap-3 sm:grid-cols-3">
              <div className="rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-elevated)]/70 p-4">
                <p className="text-[11px] font-semibold uppercase text-[var(--text-secondary)]">
                  Últimas 24h
                </p>
                <p className="mt-1 text-2xl font-black text-[var(--accent-primary)]">
                  {securityData?.telemetry.hits_24h ?? 0}
                </p>
              </div>
              <div className="rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-elevated)]/70 p-4">
                <p className="text-[11px] font-semibold uppercase text-[var(--text-secondary)]">
                  Últimos 7 dias
                </p>
                <p className="mt-1 text-2xl font-black text-amber-400">
                  {securityData?.telemetry.hits_7d ?? 0}
                </p>
              </div>
              <div className="rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-elevated)]/70 p-4">
                <p className="text-[11px] font-semibold uppercase text-[var(--text-secondary)]">
                  Total registrado
                </p>
                <p className="mt-1 text-2xl font-black text-[var(--text-primary)]">
                  {securityData?.telemetry.total_events ?? 0}
                </p>
              </div>
            </div>

            <div className="overflow-x-auto rounded-xl border border-[var(--border-subtle)]">
              <table className="w-full text-left text-xs">
                <thead className="border-b border-[var(--border-subtle)] bg-[var(--bg-elevated)]/70 text-[10px] uppercase tracking-wider text-[var(--text-secondary)]">
                  <tr>
                    <th className="px-3 py-2">Tipo de evento</th>
                    <th className="px-3 py-2">Detalhe</th>
                    <th className="px-3 py-2">Data / Hora</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-[var(--border-subtle)]">
                  {(securityData?.telemetry.recent_events ?? []).length === 0 ? (
                    <tr>
                      <td
                        colSpan={3}
                        className="px-3 py-8 text-center text-[var(--text-secondary)]"
                      >
                        Nenhum evento de segurança registrado ainda.
                      </td>
                    </tr>
                  ) : (
                    (securityData?.telemetry.recent_events ?? []).map((ev, idx) => (
                      <tr key={`${ev.created_at}-${idx}`} className="hover:bg-[var(--bg-elevated)]/40">
                        <td className="px-3 py-2 font-mono font-semibold text-amber-300">
                          {ev.event_type}
                        </td>
                        <td className="px-3 py-2 text-[var(--text-secondary)]">
                          {ev.detail || "—"}
                        </td>
                        <td className="whitespace-nowrap px-3 py-2 text-[var(--text-secondary)]">
                          {new Date(ev.created_at).toLocaleString("pt-BR")}
                        </td>
                      </tr>
                    ))
                  )}
                </tbody>
              </table>
            </div>
          </section>
        ) : (
        <div className="grid gap-5 lg:grid-cols-3">
        {activeSection === "create" ? (
          <AdminCreatePlayerForm regions={regions} onSave={addOverride} />
        ) : (
        <>
        {/* Catalog player search */}
        <div className="space-y-3 rounded-2xl border border-[var(--border-subtle)] bg-[var(--bg-surface)] p-4 shadow">
          <h2 className="text-sm font-bold">1. Selecionar Jogador (103k na base)</h2>
          <div className="flex gap-2">
            <CustomSelect
              value={country}
              onChange={setCountry}
              searchable
              className="w-40"
              options={[
                { value: "ALL", label: "Todos" },
                ...regions.map((r) => ({ value: r.countryCode, label: r.name })),
              ]}
            />
            <div className="relative flex-1">
              <Search className="pointer-events-none absolute left-2.5 top-2.5 h-3.5 w-3.5 text-[var(--text-secondary)]" />
              <input
                type="text"
                placeholder="Nome ou clube..."
                value={query}
                onChange={(e) => setQuery(e.target.value)}
                className="w-full rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-elevated)] py-2 pl-8 pr-2 text-xs outline-none focus:border-[var(--accent-primary)]"
              />
            </div>
          </div>

          <div className="max-h-[480px] space-y-1.5 overflow-y-auto pr-1">
            {players.map((p) => {
              const selected = selectedPlayer?.id === p.id;
              return (
                <button
                  key={p.id}
                  type="button"
                  onClick={() => handleSelectPlayer(p)}
                  className={`flex w-full items-center gap-2.5 rounded-lg border p-2 text-left text-xs transition ${
                    selected
                      ? "border-[var(--accent-primary)] bg-[var(--accent-primary)]/15"
                      : "border-[var(--border-subtle)] bg-[var(--bg-elevated)]/60 hover:border-[var(--text-secondary)]"
                  }`}
                >
                  <ClubBadge assetKey={p.clubAssetKey} name={p.clubName} size={26} />
                  <div className="min-w-0 flex-1">
                    <p className="truncate font-semibold">{p.name}</p>
                    <p className="truncate text-[10px] text-[var(--text-secondary)]">
                      {p.clubName} · {p.age}a
                    </p>
                  </div>
                  <span className={`rounded border px-1.5 py-0.5 text-[10px] font-bold ${getPositionBadgeClass(p.primaryPosition)}`}>
                    {p.primaryPosition} {p.overall}
                  </span>
                </button>
              );
            })}
          </div>
        </div>

        {/* Override form */}
        <form
          onSubmit={(e) => void handleSaveOverride(e)}
          className="space-y-4 rounded-2xl border border-[var(--border-subtle)] bg-[var(--bg-surface)] p-4 shadow"
        >
          <h2 className="text-sm font-bold">2. Registrar Atualização Manual</h2>
          {!selectedPlayer ? (
            <p className="py-12 text-center text-xs text-[var(--text-secondary)]">
              Escolha um jogador na lista à esquerda para registrar uma transferência ou ajuste.
            </p>
          ) : (
            <>
              <div className="rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-elevated)] p-3 text-xs">
                <p className="font-bold text-sm">{selectedPlayer.name}</p>
                <p className="text-[var(--text-secondary)]">
                  Clube atual: {selectedPlayer.clubName} · OVR {selectedPlayer.overall} · POT {selectedPlayer.potential}
                </p>
              </div>

              <div>
                <label className="text-xs font-medium text-[var(--text-secondary)]">Tipo de Operação</label>
                <CustomSelect
                  value={overrideType}
                  onChange={(v) => setOverrideType(v as TransferOverride["overrideType"])}
                  className="mt-1 w-full"
                  options={[
                    { value: "transfer", label: "Transferir para outro clube" },
                    { value: "free_agent", label: "Tornar Agente Livre" },
                    { value: "attribute_update", label: "Atualizar Overall / Idade / Potencial" },
                  ]}
                />
              </div>

              {overrideType === "transfer" && (
                <div className="space-y-2">
                  <label className="text-xs font-medium text-[var(--text-secondary)]">Clube de Destino</label>
                  <input
                    type="text"
                    placeholder="Buscar clube destino..."
                    value={targetClubQuery}
                    onChange={(e) => setTargetClubQuery(e.target.value)}
                    className="w-full rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-elevated)] px-3 py-2 text-xs outline-none focus:border-[var(--accent-primary)]"
                  />
                  <div className="grid max-h-40 gap-1.5 overflow-y-auto">
                    {targetClubs.map((c) => (
                      <button
                        key={c.id}
                        type="button"
                        onClick={() => setTargetClub(c)}
                        className={`flex items-center gap-2 rounded-lg border px-2.5 py-1.5 text-left text-xs ${
                          targetClub?.id === c.id
                            ? "border-[var(--accent-primary)] bg-[var(--accent-primary)]/15"
                            : "border-[var(--border-subtle)] bg-[var(--bg-elevated)]/60"
                        }`}
                      >
                        <ClubBadge assetKey={c.assetKey} name={c.name} primaryColor={c.primaryColor} secondaryColor={c.secondaryColor} size={20} />
                        <span className="truncate flex-1">{c.name}</span>
                        <span className="text-[10px] text-[var(--text-secondary)]">{c.countryCode}</span>
                      </button>
                    ))}
                  </div>
                </div>
              )}

              {overrideType === "attribute_update" && (
                <div className="grid grid-cols-3 gap-2">
                  <div>
                    <label className="text-[10px] text-[var(--text-secondary)]">Overall</label>
                    <input
                      type="number"
                      min={1}
                      max={99}
                      value={patchOverall}
                      onChange={(e) => setPatchOverall(Number(e.target.value))}
                      className="mt-1 w-full rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-elevated)] px-2 py-1.5 text-xs"
                    />
                  </div>
                  <div>
                    <label className="text-[10px] text-[var(--text-secondary)]">Idade</label>
                    <input
                      type="number"
                      min={15}
                      max={50}
                      value={patchAge}
                      onChange={(e) => setPatchAge(Number(e.target.value))}
                      className="mt-1 w-full rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-elevated)] px-2 py-1.5 text-xs"
                    />
                  </div>
                  <div>
                    <label className="text-[10px] text-[var(--text-secondary)]">Potencial</label>
                    <input
                      type="number"
                      min={1}
                      max={99}
                      value={patchPotential}
                      onChange={(e) => setPatchPotential(Number(e.target.value))}
                      className="mt-1 w-full rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-elevated)] px-2 py-1.5 text-xs"
                    />
                  </div>
                </div>
              )}

              <div>
                <label className="text-xs font-medium text-[var(--text-secondary)]">Valor (R$)</label>
                <input
                  type="number"
                  min={0}
                  value={fee}
                  onChange={(e) => setFee(Math.max(0, Number(e.target.value) || 0))}
                  className="mt-1 w-full rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-elevated)] px-3 py-2 text-xs"
                />
              </div>

              <div>
                <label className="text-xs font-medium text-[var(--text-secondary)]">Observações</label>
                <input
                  type="text"
                  placeholder="Ex: Janela de inverno 2027"
                  value={notes}
                  onChange={(e) => setNotes(e.target.value)}
                  className="mt-1 w-full rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-elevated)] px-3 py-2 text-xs"
                />
              </div>

              <button
                type="submit"
                disabled={overrideType === "transfer" && !targetClub}
                className="inline-flex w-full items-center justify-center gap-1.5 rounded-xl bg-[var(--accent-primary)] py-2.5 text-xs font-bold text-slate-950 hover:opacity-90 disabled:opacity-40"
              >
                <Plus className="h-4 w-4" />
                Salvar Atualização
              </button>
            </>
          )}
        </form>
        </>
        )}

        {/* Active overrides list */}
        <div className="space-y-3 rounded-2xl border border-[var(--border-subtle)] bg-[var(--bg-surface)] p-4 shadow">
          <h2 className="text-sm font-bold">
            3. Atualizações Ativas ({transferOverrides.length})
          </h2>
          <p className="text-[11px] text-[var(--text-secondary)]">
            Aplicadas automaticamente sempre que você criar um novo save.
          </p>
          <div className="max-h-[480px] space-y-2 overflow-y-auto pr-1">
            {transferOverrides.length === 0 ? (
              <p className="py-8 text-center text-xs text-[var(--text-secondary)]">
                Nenhuma atualização manual registrada ainda.
              </p>
            ) : (
              transferOverrides.map((ov) => (
                <div
                  key={ov.id}
                  className="flex items-start justify-between gap-2 rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-elevated)]/60 p-2.5 text-xs"
                >
                  <div className="min-w-0">
                    <p className="truncate font-bold">{ov.playerName}</p>
                    <p className="text-[10px] text-[var(--text-secondary)]">
                      {ov.patch?.createPlayer
                        ? `Novo Jogador · ${ov.patch.createPlayer.primaryPosition} · OVR ${ov.patch.overall ?? "—"}${ov.patch.createPlayer.clubName ? ` (${ov.patch.createPlayer.clubName})` : ""}`
                        : ov.overrideType === "transfer"
                          ? `Transferência · ${formatMoney(ov.fee)}`
                          : ov.overrideType === "free_agent"
                            ? "Agente Livre"
                            : `Atributos (OVR ${ov.patch?.overall ?? "—"})`}
                      {" · "}
                      {formatDatePtBr(ov.effectiveDate)}
                    </p>
                    {ov.notes && <p className="mt-0.5 text-[10px] italic text-[var(--text-secondary)]">{ov.notes}</p>}
                  </div>
                  <button
                    type="button"
                    onClick={() => void removeOverride(ov.id)}
                    aria-label={`Remover ${ov.playerName}`}
                    className="rounded p-1 text-[var(--text-secondary)] hover:text-rose-400"
                  >
                    <Trash2 className="h-3.5 w-3.5" />
                  </button>
                </div>
              ))
            )}
          </div>
        </div>
        </div>
        )}
      </main>

      <AppToast />
    </div>
    </AuthGate>
  );
}

