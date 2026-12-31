"use client";

import { useMemo, useState } from "react";
import { AlertTriangle, Eye, Handshake, Search, ShoppingCart } from "lucide-react";
import type { Player } from "@/domain/entities/player";
import type { GameSave } from "@/domain/entities/save";
import { ALL_POSITIONS } from "@/domain/types/enums";
import { PlayerProfileModal } from "@/presentation/components/game/player-profile-modal";
import { TransferNegotiationModal } from "@/presentation/components/game/transfer-negotiation-modal";
import { CustomSelect } from "@/presentation/components/ui/custom-select";
import { formatMoney, getPositionBadgeClass } from "@/presentation/lib/format";
import { useGameStore } from "@/presentation/stores/game-store";

export function MarketTab({ save }: { readonly save: GameSave }) {
  const dispatchCommand = useGameStore((s) => s.dispatchCommand);
  const gameView = useGameStore((s) => s.gameView);

  const [query, setQuery] = useState("");
  const [posFilter, setPosFilter] = useState("ALL");
  const [minOvr, setMinOvr] = useState(65);
  const [maxPrice, setMaxPrice] = useState(100_000_000);
  const [negotiatingPlayer, setNegotiatingPlayer] = useState<Player | null>(null);
  const [profilePlayer, setProfilePlayer] = useState<Player | null>(null);

  const isRealistic = save.gameMode === "realistic";
  const userClub = save.world.clubs.find((c) => c.id === save.userClubId);
  const clubById = useMemo(
    () => new Map(save.world.clubs.map((c) => [c.id, c])),
    [save.world.clubs],
  );
  const playerById = useMemo(
    () => new Map(save.world.players.map((p) => [p.id, p])),
    [save.world.players],
  );

  const transferbanActive =
    isRealistic &&
    userClub?.finances.transferbanUntil !== null &&
    userClub?.finances.transferbanUntil !== undefined &&
    userClub.finances.transferbanUntil >= save.currentDate;

  const marketPlayers = useMemo(() => {
    const q = query.trim().toLowerCase();
    return save.world.players
      .filter((p) => {
        if (p.clubId === save.userClubId) return false;
        if (posFilter !== "ALL" && p.primaryPosition !== posFilter) return false;
        if (p.overall < minOvr) return false;
        if (p.marketValue > maxPrice) return false;
        if (q && !p.name.toLowerCase().includes(q)) return false;
        return true;
      })
      .sort((a, b) => b.overall - a.overall)
      .slice(0, 40);
  }, [save.world.players, save.userClubId, query, posFilter, minOvr, maxPrice]);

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
      {transferbanActive && (
        <div className="flex items-center gap-2 rounded-xl border border-rose-500/40 bg-rose-950/60 px-4 py-3 text-xs text-rose-200">
          <AlertTriangle className="h-4 w-4 shrink-0 text-rose-400" />
          Clube sob Transferban até {userClub.finances.transferbanUntil}. Novas contratações bloqueadas.
        </div>
      )}

      <div className="grid gap-5 lg:grid-cols-3">
        <div className="lg:col-span-2 space-y-3 rounded-2xl border border-[var(--border-subtle)] bg-[var(--bg-surface)] p-4 shadow">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <h2 className="text-base font-bold">
              {isRealistic ? "Mercado Avançado (Parcelas & Gatilhos)" : "Mercado de Jogadores"}
            </h2>
            <span className="text-xs text-[var(--text-secondary)]">
              Caixa: <strong className="text-[var(--accent-primary)]">{formatMoney(userClub.finances.balance)}</strong>
            </span>
          </div>

          <div className="flex flex-wrap gap-2">
            <div className="relative flex-1 min-w-[180px]">
              <Search className="pointer-events-none absolute left-3 top-2.5 h-3.5 w-3.5 text-[var(--text-secondary)]" />
              <input
                type="text"
                placeholder="Buscar jogador..."
                value={query}
                onChange={(e) => setQuery(e.target.value)}
                className="w-full rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-elevated)] py-2 pl-8 pr-3 text-xs outline-none focus:border-[var(--accent-primary)]"
              />
            </div>
            <CustomSelect
              value={posFilter}
              onChange={setPosFilter}
              className="w-40"
              options={[
                { value: "ALL", label: "Todas posições" },
                ...ALL_POSITIONS.map((pos) => ({ value: pos, label: pos })),
              ]}
            />
            <input
              type="number"
              min={40}
              max={99}
              value={minOvr}
              onChange={(e) => setMinOvr(Number(e.target.value) || 40)}
              className="w-20 rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-elevated)] px-2.5 py-2 text-xs"
              title="OVR mínimo"
            />
            <CustomSelect
              value={String(maxPrice)}
              onChange={(v) => setMaxPrice(Number(v))}
              className="w-36"
              options={[
                { value: "5000000", label: "Até R$ 5M" },
                { value: "15000000", label: "Até R$ 15M" },
                { value: "40000000", label: "Até R$ 40M" },
                { value: "100000000", label: "Até R$ 100M" },
                { value: "500000000", label: "Sem limite" },
              ]}
            />
          </div>

          <div className="max-h-[460px] overflow-y-auto">
            <table className="w-full text-left text-xs">
              <thead className="sticky top-0 bg-[var(--bg-surface)] text-[var(--text-secondary)]">
                <tr className="border-b border-[var(--border-subtle)]">
                  <th className="py-2">Pos</th>
                  <th className="py-2">Jogador</th>
                  <th className="py-2">Clube</th>
                  <th className="py-2 text-center">OVR</th>
                  <th className="py-2">Valor</th>
                  <th className="py-2 text-right">Ação</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[var(--border-subtle)]/50">
                {marketPlayers.map((p) => {
                  const scoutView = gameView?.scoutedPlayers[p.id];
                  const known = !isRealistic || !scoutView || scoutView.known;
                  const ovrText = known ? String(p.overall) : scoutView.ovrLabel;
                  const potText = known ? String(p.potential) : scoutView.potLabel;
                  const canAfford = userClub.finances.balance >= p.marketValue && !transferbanActive;

                  return (
                    <tr key={p.id} className="hover:bg-[var(--bg-elevated)]/40">
                      <td className="py-2">
                        <span className={`inline-block rounded border px-1.5 py-0.5 text-[10px] font-bold ${getPositionBadgeClass(p.primaryPosition)}`}>
                          {p.primaryPosition}
                        </span>
                      </td>
                      <td className="py-2">
                        <button
                          type="button"
                          onClick={() => setProfilePlayer(p)}
                          className="text-left font-semibold hover:text-[var(--accent-primary)] hover:underline"
                        >
                          {p.name}
                        </button>
                        <p className="text-[10px] text-[var(--text-secondary)]">
                          {p.age} anos · POT {potText}
                        </p>
                      </td>
                      <td className="py-2 text-[var(--text-secondary)]">
                        {clubById.get(p.clubId ?? "")?.name ?? "Livre"}
                      </td>
                      <td className={`py-2 text-center font-black ${known ? "" : "text-amber-300"}`}>
                        {ovrText}
                      </td>
                      <td className="py-2 font-medium">{formatMoney(p.marketValue)}</td>
                      <td className="py-2 text-right">
                        <div className="inline-flex items-center gap-1">
                          {isRealistic && !known && (
                            <button
                              type="button"
                              onClick={() => void dispatchCommand({ type: "quick_scout_player", playerId: p.id })}
                              title={`Relatório rápido (${formatMoney(gameView?.scoutCosts.quickScoutCost ?? 50_000)})`}
                              className="rounded-md border border-amber-500/40 bg-amber-500/15 p-1.5 text-amber-300 hover:bg-amber-500/25"
                            >
                              <Eye className="h-3 w-3" />
                            </button>
                          )}
                          {isRealistic ? (
                            <button
                              type="button"
                              disabled={transferbanActive}
                              onClick={() => setNegotiatingPlayer(p)}
                              className="inline-flex items-center gap-1 rounded-md bg-[var(--accent-secondary)] px-2.5 py-1 text-[11px] font-bold text-slate-950 disabled:opacity-35"
                            >
                              <Handshake className="h-3 w-3" />
                              Negociar
                            </button>
                          ) : (
                            <button
                              type="button"
                              disabled={!canAfford}
                              onClick={() =>
                                void dispatchCommand({
                                  type: "negotiate_transfer",
                                  input: {
                                    playerId: p.id,
                                    toClubId: userClub.id,
                                    contractType: "permanent",
                                    fee: p.marketValue,
                                  },
                                })
                              }
                              className="inline-flex items-center gap-1 rounded-md bg-[var(--accent-primary)] px-2.5 py-1 text-[11px] font-bold text-slate-950 disabled:opacity-35"
                            >
                              <ShoppingCart className="h-3 w-3" />
                              Comprar
                            </button>
                          )}
                        </div>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        </div>

        {/* Sell panel */}
        <div className="space-y-3 rounded-2xl border border-[var(--border-subtle)] bg-[var(--bg-surface)] p-4 shadow">
          <h3 className="text-sm font-bold">Vender do Elenco (90% do valor)</h3>
          <div className="max-h-[480px] space-y-2 overflow-y-auto pr-1">
            {ownPlayers.map((p) => (
              <div
                key={p.id}
                className="flex items-center justify-between gap-2 rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-elevated)]/60 p-2.5 text-xs"
              >
                <div className="min-w-0">
                  <p className="truncate font-semibold">{p.name}</p>
                  <p className="text-[10px] text-[var(--text-secondary)]">
                    {p.primaryPosition} · OVR {p.overall} · {formatMoney(Math.round(p.marketValue * 0.9))}
                  </p>
                </div>
                <button
                  type="button"
                  onClick={() => void dispatchCommand({ type: "sell_player", playerId: p.id })}
                  className="shrink-0 rounded-md border border-rose-500/40 bg-rose-500/15 px-2.5 py-1 text-[10px] font-bold text-rose-300 hover:bg-rose-500/25"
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
        <section className="rounded-2xl border border-[var(--border-subtle)] bg-[var(--bg-surface)] p-4 shadow">
          <h3 className="mb-3 text-sm font-bold">Acordos, Parcelas &amp; Gatilhos Ativos</h3>
          <div className="grid gap-2 sm:grid-cols-2 lg:grid-cols-3">
            {activeContracts.map((c) => (
              <div
                key={c.id}
                className="rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-elevated)]/60 p-3 text-xs"
              >
                <div className="flex items-center justify-between">
                  <strong className="truncate">{playerById.get(c.playerId)?.name ?? "Jogador"}</strong>
                  <span
                    className={`rounded-full px-2 py-0.5 text-[10px] font-bold ${
                      c.status === "triggered"
                        ? "bg-emerald-500/20 text-emerald-300"
                        : "bg-sky-500/20 text-sky-300"
                    }`}
                  >
                    {c.status === "triggered" ? "Gatilho Ativado" : c.contractType === "loan" ? "Empréstimo" : "Parcelado"}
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
                      onClick={() => void dispatchCommand({ type: "exercise_loan_option", contractId: c.id })}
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

      {negotiatingPlayer && (
        <TransferNegotiationModal
          save={save}
          player={negotiatingPlayer}
          onClose={() => setNegotiatingPlayer(null)}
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
