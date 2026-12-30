"use client";

import { useMemo, useState } from "react";
import { AlertTriangle, Search, ShoppingCart } from "lucide-react";
import type { GameSave } from "@/domain/entities/save";
import { ALL_POSITIONS } from "@/domain/types/enums";
import { formatMoney, getPositionBadgeClass } from "@/presentation/lib/format";
import { useGameStore } from "@/presentation/stores/game-store";

export function MarketTab({ save }: { readonly save: GameSave }) {
  const executeTransfer = useGameStore((s) => s.executeTransfer);
  const sellPlayer = useGameStore((s) => s.sellPlayer);

  const [query, setQuery] = useState("");
  const [posFilter, setPosFilter] = useState("ALL");
  const [minOvr, setMinOvr] = useState(65);
  const [maxPrice, setMaxPrice] = useState(100_000_000);

  const userClub = save.world.clubs.find((c) => c.id === save.userClubId);
  const clubById = useMemo(
    () => new Map(save.world.clubs.map((c) => [c.id, c])),
    [save.world.clubs],
  );

  const transferbanActive =
    save.gameMode === "realistic" &&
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
            <h2 className="text-base font-bold">Mercado de Jogadores</h2>
            <span className="text-xs text-[var(--text-secondary)]">
              Caixa disponível: <strong className="text-[var(--accent-primary)]">{formatMoney(userClub.finances.balance)}</strong>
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
            <select
              value={posFilter}
              onChange={(e) => setPosFilter(e.target.value)}
              className="rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-elevated)] px-2.5 py-2 text-xs"
            >
              <option value="ALL">Todas posições</option>
              {ALL_POSITIONS.map((pos) => (
                <option key={pos} value={pos}>{pos}</option>
              ))}
            </select>
            <input
              type="number"
              min={40}
              max={99}
              value={minOvr}
              onChange={(e) => setMinOvr(Number(e.target.value) || 40)}
              className="w-20 rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-elevated)] px-2.5 py-2 text-xs"
              title="OVR mínimo"
            />
            <select
              value={maxPrice}
              onChange={(e) => setMaxPrice(Number(e.target.value))}
              className="rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-elevated)] px-2.5 py-2 text-xs"
            >
              <option value={5_000_000}>Até R$ 5M</option>
              <option value={15_000_000}>Até R$ 15M</option>
              <option value={40_000_000}>Até R$ 40M</option>
              <option value={100_000_000}>Até R$ 100M</option>
              <option value={500_000_000}>Sem limite</option>
            </select>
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
                  const canAfford = userClub.finances.balance >= p.marketValue && !transferbanActive;
                  return (
                    <tr key={p.id} className="hover:bg-[var(--bg-elevated)]/40">
                      <td className="py-2">
                        <span className={`inline-block rounded border px-1.5 py-0.5 text-[10px] font-bold ${getPositionBadgeClass(p.primaryPosition)}`}>
                          {p.primaryPosition}
                        </span>
                      </td>
                      <td className="py-2">
                        <p className="font-semibold">{p.name}</p>
                        <p className="text-[10px] text-[var(--text-secondary)]">{p.age} anos · POT {p.potential}</p>
                      </td>
                      <td className="py-2 text-[var(--text-secondary)]">
                        {clubById.get(p.clubId ?? "")?.name ?? "Livre"}
                      </td>
                      <td className="py-2 text-center font-black">{p.overall}</td>
                      <td className="py-2 font-medium">{formatMoney(p.marketValue)}</td>
                      <td className="py-2 text-right">
                        <button
                          type="button"
                          disabled={!canAfford}
                          onClick={() => void executeTransfer(p.id, userClub.id, p.marketValue)}
                          className="inline-flex items-center gap-1 rounded-md bg-[var(--accent-primary)] px-2.5 py-1 text-[11px] font-bold text-slate-950 disabled:opacity-35"
                        >
                          <ShoppingCart className="h-3 w-3" />
                          Comprar
                        </button>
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
                  onClick={() => void sellPlayer(p.id)}
                  className="shrink-0 rounded-md border border-rose-500/40 bg-rose-500/15 px-2.5 py-1 text-[10px] font-bold text-rose-300 hover:bg-rose-500/25"
                >
                  Vender
                </button>
              </div>
            ))}
          </div>
        </div>
      </div>
    </div>
  );
}

