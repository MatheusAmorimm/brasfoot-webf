"use client";

import { useEffect, useMemo, useState } from "react";
import {
  AlertTriangle,
  Eye,
  Filter,
  Handshake,
  Search,
  Wallet,
} from "lucide-react";
import type {
  MarketPlayerListingDto,
  MarketSearchFiltersDto,
} from "@/application/dtos/game-view.dto";
import type { Player } from "@/domain/entities/player";
import type { GameSave } from "@/domain/entities/save";
import { ALL_POSITIONS } from "@/domain/types/enums";
import { ClubBadge } from "@/presentation/components/club-badge";
import { PlayerProfileModal } from "@/presentation/components/game/player-profile-modal";
import { TransferNegotiationModal } from "@/presentation/components/game/transfer-negotiation-modal";
import { CustomSelect } from "@/presentation/components/ui/custom-select";
import { formatMoney, getPositionBadgeClass } from "@/presentation/lib/format";
import { searchTransferMarketApi } from "@/presentation/lib/game-api-client";
import { useGameStore } from "@/presentation/stores/game-store";

const LISTING_BADGE: Readonly<
  Record<MarketPlayerListingDto["listingStatus"], { label: string; cls: string }>
> = {
  transfer_listed: {
    label: "À Venda",
    cls: "border-emerald-400/50 bg-emerald-500/15 text-emerald-300",
  },
  loan_listed: {
    label: "Empréstimo",
    cls: "border-sky-400/50 bg-sky-500/15 text-sky-300",
  },
  free_agent: {
    label: "Agente Livre",
    cls: "border-amber-400/50 bg-amber-500/15 text-amber-300",
  },
  not_listed: {
    label: "Intocável",
    cls: "border-slate-500/40 bg-slate-800/70 text-slate-300",
  },
};

const WILLINGNESS_META: Readonly<
  Record<
    MarketPlayerListingDto["willingnessLevel"],
    { label: string; textCls: string; barCls: string }
  >
> = {
  eager: {
    label: "Quer sair",
    textCls: "text-emerald-300",
    barCls: "bg-emerald-400",
  },
  open: {
    label: "Aberto",
    textCls: "text-sky-300",
    barCls: "bg-sky-400",
  },
  hesitant: {
    label: "Hesitante",
    textCls: "text-amber-300",
    barCls: "bg-amber-400",
  },
  reluctant: {
    label: "Fiel",
    textCls: "text-rose-300",
    barCls: "bg-rose-400",
  },
};

export function MarketTab({ save }: { readonly save: GameSave }) {
  const dispatchCommand = useGameStore((s) => s.dispatchCommand);
  const gameView = useGameStore((s) => s.gameView);

  const [query, setQuery] = useState("");
  const [posFilter, setPosFilter] = useState("ALL");
  const [listingFilter, setListingFilter] =
    useState<NonNullable<MarketSearchFiltersDto["listingStatus"]>>("all");
  const [willingnessFilter, setWillingnessFilter] =
    useState<NonNullable<MarketSearchFiltersDto["willingness"]>>("all");
  const [natFilter, setNatFilter] = useState("ALL");
  const [ageBracket, setAgeBracket] =
    useState<NonNullable<MarketSearchFiltersDto["ageBracket"]>>("all");
  const [minOvr, setMinOvr] = useState(55);
  const [maxPrice, setMaxPrice] = useState(100_000_000);
  const [sortBy, setSortBy] =
    useState<NonNullable<MarketSearchFiltersDto["sortBy"]>>("ovr");

  const [listings, setListings] = useState<readonly MarketPlayerListingDto[]>([]);
  const [countries, setCountries] = useState<readonly string[]>([]);
  const [totalMatches, setTotalMatches] = useState(0);
  const [searching, setSearching] = useState(false);

  const [negotiatingListing, setNegotiatingListing] =
    useState<MarketPlayerListingDto | null>(null);
  const [profilePlayer, setProfilePlayer] = useState<Player | null>(null);

  const isRealistic = save.gameMode === "realistic";
  const userClub = save.world.clubs.find((c) => c.id === save.userClubId);
  const playerById = useMemo(
    () => new Map(save.world.players.map((p) => [p.id, p])),
    [save.world.players],
  );

  const transferbanActive =
    isRealistic &&
    userClub?.finances.transferbanUntil !== null &&
    userClub?.finances.transferbanUntil !== undefined &&
    userClub.finances.transferbanUntil >= save.currentDate;

  useEffect(() => {
    let cancelled = false;
    const timer = setTimeout(() => {
      setSearching(true);
      void searchTransferMarketApi(save, {
        query,
        position: posFilter,
        listingStatus: listingFilter,
        willingness: willingnessFilter,
        nationality: natFilter,
        ageBracket,
        minOvr,
        maxPrice,
        sortBy,
        limit: 50,
      })
        .then((res) => {
          if (cancelled) return;
          setListings(res.listings);
          setCountries(res.countries);
          setTotalMatches(res.totalMatches);
        })
        .catch(() => {
          if (!cancelled) setListings([]);
        })
        .finally(() => {
          if (!cancelled) setSearching(false);
        });
    }, query.trim() ? 180 : 0);

    return () => {
      cancelled = true;
      clearTimeout(timer);
    };
  }, [
    save,
    query,
    posFilter,
    listingFilter,
    willingnessFilter,
    natFilter,
    ageBracket,
    minOvr,
    maxPrice,
    sortBy,
  ]);

  const ownPlayers = useMemo(
    () =>
      save.world.players
        .filter((p) => p.clubId === save.userClubId)
        .sort((a, b) => b.marketValue - a.marketValue),
    [save.world.players, save.userClubId],
  );

  const activeContracts = useMemo(
    () =>
      save.world.contracts.filter(
        (c) =>
          (c.toClubId === save.userClubId || c.fromClubId === save.userClubId) &&
          (c.status === "active" || c.status === "triggered"),
      ),
    [save.world.contracts, save.userClubId],
  );

  if (!userClub) return null;

  return (
    <div className="space-y-4">
      {/* FIFA / PES Market Hero Banner */}
      <section className="relative overflow-hidden rounded-2xl border border-white/10 shadow-xl">
        <div
          className="absolute inset-0 bg-cover bg-center"
          style={{ backgroundImage: "url('/assets/backgrounds/transfer-room.jpg')" }}
        />
        <div className="absolute inset-0 bg-gradient-to-r from-slate-950/95 via-slate-950/82 to-slate-950/55" />
        <div className="relative z-10 flex flex-wrap items-center justify-between gap-4 p-5">
          <div className="flex items-center gap-3.5">
            <ClubBadge
              assetKey={userClub.assetKey}
              name={userClub.name}
              primaryColor={userClub.primaryColor}
              secondaryColor={userClub.secondaryColor}
              size={46}
            />
            <div>
              <p className="text-[10px] font-bold uppercase tracking-widest text-amber-300">
                Central de Transferências
              </p>
              <h2 className="text-xl font-black text-white">
                {isRealistic
                  ? "Mercado Global · Negociação Avançada"
                  : "Mercado de Transferências & Empréstimos"}
              </h2>
              <p className="text-xs text-slate-300">
                Filtre por disponibilidade, vontade do jogador e negocie taxas, salários e luvas.
              </p>
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-2.5">
            <div className="rounded-xl border border-white/15 bg-black/50 px-3.5 py-2 backdrop-blur">
              <p className="inline-flex items-center gap-1 text-[9px] font-bold uppercase text-slate-300">
                <Wallet className="h-3 w-3 text-emerald-400" />
                Orçamento
              </p>
              <p className="font-mono text-sm font-black text-emerald-300">
                {formatMoney(userClub.finances.balance)}
              </p>
            </div>
            <div className="rounded-xl border border-white/15 bg-black/50 px-3.5 py-2 backdrop-blur">
              <p className="text-[9px] font-bold uppercase text-slate-300">Folha Mensal</p>
              <p className="font-mono text-sm font-black text-white">
                {formatMoney(userClub.finances.monthlyWageBill)}
              </p>
            </div>
          </div>
        </div>
      </section>

      {transferbanActive && (
        <div className="flex items-center gap-2 rounded-xl border border-rose-500/40 bg-rose-950/60 px-4 py-3 text-xs text-rose-200">
          <AlertTriangle className="h-4 w-4 shrink-0 text-rose-400" />
          Clube sob Transferban até {userClub.finances.transferbanUntil}. Novas contratações bloqueadas.
        </div>
      )}

      {/* Main Split: Market Finder + Squad Sales */}
      <div className="grid gap-4 xl:grid-cols-12">
        <div className="space-y-3 rounded-2xl border border-[var(--border-subtle)] bg-[var(--bg-surface)]/95 p-4 shadow backdrop-blur xl:col-span-8">
          {/* Quick Status Filter Pills */}
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div className="flex flex-wrap gap-1.5 text-[11px] font-bold">
              {(
                [
                  { id: "all", label: "Todos" },
                  { id: "transfer_listed", label: "À Venda" },
                  { id: "loan_listed", label: "Para Empréstimo" },
                  { id: "free_agent", label: "Agentes Livres" },
                  { id: "expiring", label: "Contrato Curto" },
                ] as const
              ).map((pill) => (
                <button
                  key={pill.id}
                  type="button"
                  onClick={() => setListingFilter(pill.id)}
                  className={`rounded-full border px-3 py-1 transition ${
                    listingFilter === pill.id
                      ? "border-[var(--accent-primary)] bg-[var(--accent-primary)] text-slate-950"
                      : "border-[var(--border-subtle)] bg-[var(--bg-elevated)] text-[var(--text-secondary)] hover:text-[var(--text-primary)]"
                  }`}
                >
                  {pill.label}
                </button>
              ))}
            </div>

            <span className="text-[11px] font-semibold text-[var(--text-secondary)]">
              {searching ? "Buscando..." : `${totalMatches} jogador(es) encontrado(s)`}
            </span>
          </div>

          {/* Detailed Multi-Filter Toolbar */}
          <div className="grid gap-2 rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-elevated)]/60 p-2.5 sm:grid-cols-2 lg:grid-cols-4">
            <div className="relative sm:col-span-2 lg:col-span-2">
              <Search className="pointer-events-none absolute left-2.5 top-2.5 h-3.5 w-3.5 text-[var(--text-secondary)]" />
              <input
                type="text"
                placeholder="Buscar jogador ou clube..."
                value={query}
                onChange={(e) => setQuery(e.target.value)}
                className="w-full rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-surface)] py-2 pl-8 pr-3 text-xs outline-none focus:border-[var(--accent-primary)]"
              />
            </div>

            <CustomSelect
              value={posFilter}
              onChange={setPosFilter}
              options={[
                { value: "ALL", label: "Posição: Todas" },
                ...ALL_POSITIONS.map((pos) => ({ value: pos, label: pos })),
              ]}
            />

            <CustomSelect
              value={willingnessFilter}
              onChange={(v) =>
                setWillingnessFilter(v as NonNullable<MarketSearchFiltersDto["willingness"]>)
              }
              options={[
                { value: "all", label: "Vontade: Qualquer" },
                { value: "interested", label: "Interessado em vir" },
              ]}
            />

            <CustomSelect
              value={natFilter}
              onChange={setNatFilter}
              searchable
              options={[
                { value: "ALL", label: "Nacionalidade: Todas" },
                ...countries.map((code) => ({ value: code, label: code })),
              ]}
            />

            <CustomSelect
              value={ageBracket}
              onChange={(v) =>
                setAgeBracket(v as NonNullable<MarketSearchFiltersDto["ageBracket"]>)
              }
              options={[
                { value: "all", label: "Idade: Todas" },
                { value: "u21", label: "Promessas (até 21)" },
                { value: "prime", label: "Auge (22–28)" },
                { value: "veteran", label: "Experientes (29+)" },
              ]}
            />

            <div className="flex items-center gap-1.5">
              <Filter className="h-3.5 w-3.5 shrink-0 text-[var(--text-secondary)]" />
              <input
                type="number"
                min={40}
                max={99}
                value={minOvr}
                onChange={(e) => setMinOvr(Number(e.target.value) || 40)}
                className="w-full rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-surface)] px-2.5 py-2 text-xs"
                title="OVR mínimo"
                placeholder="OVR mín"
              />
            </div>

            <div className="grid grid-cols-2 gap-1.5">
              <CustomSelect
                value={String(maxPrice)}
                onChange={(v) => setMaxPrice(Number(v))}
                options={[
                  { value: "2000000", label: "≤ R$ 2M" },
                  { value: "5000000", label: "≤ R$ 5M" },
                  { value: "15000000", label: "≤ R$ 15M" },
                  { value: "40000000", label: "≤ R$ 40M" },
                  { value: "100000000", label: "≤ R$ 100M" },
                  { value: "500000000", label: "Livre" },
                ]}
              />
              <CustomSelect
                value={sortBy}
                onChange={(v) =>
                  setSortBy(v as NonNullable<MarketSearchFiltersDto["sortBy"]>)
                }
                options={[
                  { value: "ovr", label: "OVR" },
                  { value: "potential", label: "POT" },
                  { value: "willingness", label: "Vontade" },
                  { value: "price_asc", label: "Preço ↑" },
                  { value: "age_asc", label: "Idade ↑" },
                ]}
              />
            </div>
          </div>

          {/* FIFA / PES Market Table */}
          <div className="max-h-[500px] overflow-y-auto">
            <table className="w-full text-left text-xs">
              <thead className="sticky top-0 z-10 bg-[var(--bg-surface)] text-[var(--text-secondary)]">
                <tr className="border-b border-[var(--border-subtle)] text-[10px] uppercase tracking-wider">
                  <th className="py-2">Jogador</th>
                  <th className="py-2">Clube / Situação</th>
                  <th className="py-2">Vontade</th>
                  <th className="py-2 text-center">OVR</th>
                  <th className="py-2">Pedida / Salário</th>
                  <th className="py-2 text-right">Ação</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[var(--border-subtle)]/50">
                {listings.length === 0 ? (
                  <tr>
                    <td
                      colSpan={6}
                      className="py-10 text-center text-xs text-[var(--text-secondary)]"
                    >
                      {searching
                        ? "Consultando o mercado..."
                        : "Nenhum jogador encontrado com esses filtros."}
                    </td>
                  </tr>
                ) : (
                  listings.map((item) => {
                    const statusMeta = LISTING_BADGE[item.listingStatus];
                    const willMeta = WILLINGNESS_META[item.willingnessLevel];
                    const rawPlayer = playerById.get(item.playerId) ?? null;

                    return (
                      <tr key={item.playerId} className="hover:bg-[var(--bg-elevated)]/40">
                        <td className="py-2.5 pr-2">
                          <div className="flex items-center gap-2">
                            <span
                              className={`inline-block shrink-0 rounded border px-1.5 py-0.5 text-[9px] font-bold ${getPositionBadgeClass(item.primaryPosition)}`}
                            >
                              {item.primaryPosition}
                            </span>
                            <div className="min-w-0">
                              <button
                                type="button"
                                onClick={() => rawPlayer && setProfilePlayer(rawPlayer)}
                                className="truncate text-left font-bold hover:text-[var(--accent-primary)] hover:underline"
                              >
                                {item.name}
                              </button>
                              <p className="text-[10px] text-[var(--text-secondary)]">
                                {item.age}a · {item.nationalityCode} · POT {item.potLabel}
                              </p>
                            </div>
                          </div>
                        </td>

                        <td className="py-2.5 pr-2">
                          <div className="flex items-center gap-1.5">
                            <ClubBadge
                              assetKey={item.clubAssetKey}
                              name={item.clubName}
                              primaryColor={item.clubPrimaryColor}
                              secondaryColor={item.clubSecondaryColor}
                              size={18}
                            />
                            <span className="truncate text-[11px] font-medium">
                              {item.clubName}
                            </span>
                          </div>
                          <span
                            className={`mt-1 inline-block rounded-full border px-1.5 py-px text-[9px] font-bold ${statusMeta.cls}`}
                          >
                            {statusMeta.label}
                          </span>
                        </td>

                        <td
                          className="py-2.5 pr-2"
                          title={item.willingnessReasons.join(" · ")}
                        >
                          <div className="flex items-center justify-between gap-1 text-[10px] font-bold">
                            <span className={willMeta.textCls}>{willMeta.label}</span>
                            <span className="font-mono text-[var(--text-secondary)]">
                              {item.willingnessScore}%
                            </span>
                          </div>
                          <div className="mt-1 h-1.5 w-20 overflow-hidden rounded-full bg-[var(--bg-elevated)]">
                            <div
                              className={`h-full ${willMeta.barCls}`}
                              style={{ width: `${item.willingnessScore}%` }}
                            />
                          </div>
                        </td>

                        <td
                          className={`py-2.5 text-center font-mono text-sm font-black ${
                            item.known ? "" : "text-amber-300"
                          }`}
                        >
                          {item.ovrLabel}
                        </td>

                        <td className="py-2.5 pr-2">
                          <p className="font-mono font-bold text-[var(--text-primary)]">
                            {item.listingStatus === "free_agent"
                              ? "Sem taxa"
                              : formatMoney(item.askingFeeFair)}
                          </p>
                          <p className="text-[10px] text-[var(--text-secondary)]">
                            Salário ~{formatMoney(item.demandedWage)}
                          </p>
                        </td>

                        <td className="py-2.5 text-right">
                          <div className="inline-flex items-center gap-1">
                            {isRealistic && !item.known && (
                              <button
                                type="button"
                                onClick={() =>
                                  void dispatchCommand({
                                    type: "quick_scout_player",
                                    playerId: item.playerId,
                                  })
                                }
                                title={`Relatório rápido (${formatMoney(gameView?.scoutCosts.quickScoutCost ?? 50_000)})`}
                                className="rounded-md border border-amber-500/40 bg-amber-500/15 p-1.5 text-amber-300 hover:bg-amber-500/25"
                              >
                                <Eye className="h-3 w-3" />
                              </button>
                            )}
                            <button
                              type="button"
                              disabled={transferbanActive}
                              onClick={() => setNegotiatingListing(item)}
                              className="inline-flex items-center gap-1 rounded-lg bg-[var(--accent-primary)] px-2.5 py-1.5 text-[11px] font-bold text-slate-950 transition hover:opacity-90 disabled:opacity-35"
                            >
                              <Handshake className="h-3.5 w-3.5" />
                              Negociar
                            </button>
                          </div>
                        </td>
                      </tr>
                    );
                  })
                )}
              </tbody>
            </table>
          </div>
        </div>

        {/* Sell panel */}
        <div className="space-y-3 rounded-2xl border border-[var(--border-subtle)] bg-[var(--bg-surface)]/95 p-4 shadow backdrop-blur xl:col-span-4">
          <div className="flex items-center justify-between">
            <h3 className="text-sm font-bold">Vender do Elenco</h3>
            <span className="text-[10px] text-[var(--text-secondary)]">90% do valor</span>
          </div>
          <div className="max-h-[540px] space-y-2 overflow-y-auto pr-1">
            {ownPlayers.map((p) => (
              <div
                key={p.id}
                className="flex items-center justify-between gap-2 rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-elevated)]/60 p-2.5 text-xs"
              >
                <div className="min-w-0">
                  <p className="truncate font-bold">{p.name}</p>
                  <p className="text-[10px] text-[var(--text-secondary)]">
                    {p.primaryPosition} · OVR {p.overall} · {formatMoney(Math.round(p.marketValue * 0.9))}
                  </p>
                </div>
                <button
                  type="button"
                  onClick={() => void dispatchCommand({ type: "sell_player", playerId: p.id })}
                  className="shrink-0 rounded-lg border border-rose-500/40 bg-rose-500/15 px-2.5 py-1 text-[10px] font-bold text-rose-300 hover:bg-rose-500/25"
                >
                  Vender
                </button>
              </div>
            ))}
          </div>
        </div>
      </div>

      {/* Active Installments & Mandatory Buy Triggers */}
      {isRealistic && activeContracts.length > 0 && (
        <section className="rounded-2xl border border-[var(--border-subtle)] bg-[var(--bg-surface)]/95 p-4 shadow backdrop-blur">
          <h3 className="mb-3 text-sm font-bold">Acordos, Parcelas &amp; Gatilhos Ativos</h3>
          <div className="grid gap-2 sm:grid-cols-2 lg:grid-cols-3">
            {activeContracts.map((c) => (
              <div
                key={c.id}
                className="rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-elevated)]/60 p-3 text-xs"
              >
                <div className="flex items-center justify-between">
                  <strong className="truncate">
                    {playerById.get(c.playerId)?.name ?? "Jogador"}
                  </strong>
                  <span
                    className={`rounded-full px-2 py-0.5 text-[10px] font-bold ${
                      c.status === "triggered"
                        ? "bg-emerald-500/20 text-emerald-300"
                        : "bg-sky-500/20 text-sky-300"
                    }`}
                  >
                    {c.status === "triggered"
                      ? "Gatilho Ativado"
                      : c.contractType === "loan"
                        ? "Empréstimo"
                        : "Parcelado"}
                  </span>
                </div>
                {c.remainingInstallments > 0 && (
                  <p className="mt-1 text-[11px] text-[var(--text-secondary)]">
                    Restam {c.remainingInstallments}x de {formatMoney(c.installmentAmount)}
                  </p>
                )}
                {c.mandatoryBuyTrigger && (
                  <p className="mt-1 text-[11px] text-amber-300">
                    Gatilho ({formatMoney(c.mandatoryBuyTrigger.triggerFee)}):{" "}
                    {c.mandatoryBuyTrigger.minAppearances !== undefined &&
                      `${c.mandatoryBuyTrigger.currentAppearances}/${c.mandatoryBuyTrigger.minAppearances} jogos `}
                    {c.mandatoryBuyTrigger.minGoals !== undefined &&
                      `· ${c.mandatoryBuyTrigger.currentGoals}/${c.mandatoryBuyTrigger.minGoals} gols`}
                  </p>
                )}
                {c.sellOnPercentage > 0 && (
                  <p className="mt-1 text-[11px] text-[var(--text-secondary)]">
                    Revenda futura: {c.sellOnPercentage}%
                  </p>
                )}
                {c.performanceBonus && (
                  <p
                    className={`mt-1 text-[11px] ${c.performanceBonus.paid ? "text-emerald-400" : "text-sky-300"}`}
                  >
                    Bônus meta: {formatMoney(c.performanceBonus.bonusFee)}{" "}
                    {c.performanceBonus.paid ? "(Pago)" : "(Pendente)"}
                  </p>
                )}
                {c.contractType === "loan" &&
                  c.status === "active" &&
                  c.toClubId === save.userClubId &&
                  c.buyOptionFee !== null &&
                  c.buyOptionFee > 0 && (
                    <button
                      type="button"
                      disabled={transferbanActive || userClub.finances.balance < c.buyOptionFee}
                      onClick={() =>
                        void dispatchCommand({ type: "exercise_loan_option", contractId: c.id })
                      }
                      className="mt-2 w-full rounded-lg bg-emerald-500/20 px-2.5 py-1.5 text-[11px] font-bold text-emerald-300 hover:bg-emerald-500/30 disabled:opacity-40"
                    >
                      Exercer Compra ({formatMoney(c.buyOptionFee)})
                    </button>
                  )}
              </div>
            ))}
          </div>
        </section>
      )}

      {negotiatingListing && (
        <TransferNegotiationModal
          save={save}
          listing={negotiatingListing}
          onClose={() => setNegotiatingListing(null)}
        />
      )}

      {profilePlayer && (
        <PlayerProfileModal
          save={save}
          player={profilePlayer}
          onClose={() => setProfilePlayer(null)}
        />
      )}
    </div>
  );
}
