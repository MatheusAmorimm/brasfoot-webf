"use client";

import { useMemo, useState } from "react";
import { Binoculars, Send } from "lucide-react";
import type { MarketPlayerListingDto } from "@/application/dtos/game-view.dto";
import type { Player } from "@/domain/entities/player";
import type { GameSave } from "@/domain/entities/save";
import { ALL_POSITIONS, type Position } from "@/domain/types/enums";
import { PlayerProfileModal } from "@/presentation/components/game/player-profile-modal";
import { TransferNegotiationModal } from "@/presentation/components/game/transfer-negotiation-modal";
import { CustomSelect } from "@/presentation/components/ui/custom-select";
import { formatDatePtBr, formatMoney, getPositionBadgeClass } from "@/presentation/lib/format";
import { searchTransferMarketApi } from "@/presentation/lib/game-api-client";
import { useGameStore } from "@/presentation/stores/game-store";

export function ScoutingTab({ save }: { readonly save: GameSave }) {
  const dispatchCommand = useGameStore((s) => s.dispatchCommand);
  const gameView = useGameStore((s) => s.gameView);
  const cost14 = gameView?.scoutCosts.mission14 ?? 80_000;
  const cost30 = gameView?.scoutCosts.mission30 ?? 140_000;
  const cost60 = gameView?.scoutCosts.mission60 ?? 240_000;
  const missionCost = (d: 14 | 30 | 60) => (d === 14 ? cost14 : d === 30 ? cost30 : cost60);

  const sortedRegions = useMemo(
    () => [...save.world.regions].sort((a, b) => a.name.localeCompare(b.name, "pt-BR")),
    [save.world.regions],
  );
  const [countryCode, setCountryCode] = useState(sortedRegions[0]?.countryCode ?? "BRA");
  const [targetPosition, setTargetPosition] = useState<Position | "ALL">("ALL");
  const [durationDays, setDurationDays] = useState<14 | 30 | 60>(30);
  const [negotiatingListing, setNegotiatingListing] = useState<MarketPlayerListingDto | null>(null);
  const [profilePlayer, setProfilePlayer] = useState<Player | null>(null);

  const openNegotiation = async (player: Player) => {
    try {
      const res = await searchTransferMarketApi(save, {
        query: player.name,
        position: player.primaryPosition,
        limit: 20,
      });
      const match = res.listings.find((l) => l.playerId === player.id);
      if (match) setNegotiatingListing(match);
    } catch {
      // Ignore transient network errors; market tab remains available
    }
  };

  const clubById = useMemo(
    () => new Map(save.world.clubs.map((c) => [c.id, c])),
    [save.world.clubs],
  );
  const missions = [...(save.world.scoutMissions ?? [])].reverse();
  const scoutedSet = useMemo(
    () => new Set(save.world.scoutedPlayerIds ?? []),
    [save.world.scoutedPlayerIds],
  );

  const scoutedPlayers = useMemo(
    () =>
      save.world.players
        .filter((p) => p.clubId !== save.userClubId && scoutedSet.has(p.id))
        .sort((a, b) => b.overall - a.overall),
    [save.world.players, save.userClubId, scoutedSet],
  );

  const handleDispatch = async (e: React.FormEvent) => {
    e.preventDefault();
    await dispatchCommand({
      type: "dispatch_scout",
      input: { countryCode, targetPosition, durationDays },
    });
  };

  return (
    <div className="space-y-5">
      <div className="grid gap-5 lg:grid-cols-3">
        {/* Dispatch scout form */}
        <form
          onSubmit={(e) => void handleDispatch(e)}
          className="space-y-3 rounded-2xl border border-[var(--border-subtle)] bg-[var(--bg-surface)] p-5 shadow"
        >
          <div className="flex items-center gap-2">
            <Binoculars className="h-4 w-4 text-[var(--accent-primary)]" />
            <h2 className="text-sm font-bold">Enviar Olheiro</h2>
          </div>

          <div>
            <label className="text-xs text-[var(--text-secondary)]">Região / País</label>
            <CustomSelect
              value={countryCode}
              onChange={setCountryCode}
              searchable
              className="mt-1 w-full"
              options={sortedRegions.map((r) => ({ value: r.countryCode, label: r.name }))}
            />
          </div>

          <div>
            <label className="text-xs text-[var(--text-secondary)]">Posição Alvo</label>
            <CustomSelect
              value={targetPosition}
              onChange={(v) => setTargetPosition(v as Position | "ALL")}
              className="mt-1 w-full"
              options={[
                { value: "ALL", label: "Todas as posições" },
                ...ALL_POSITIONS.map((pos) => ({ value: pos, label: pos })),
              ]}
            />
          </div>

          <div>
            <label className="text-xs text-[var(--text-secondary)]">Duração da Missão</label>
            <CustomSelect
              value={String(durationDays)}
              onChange={(v) => setDurationDays(Number(v) as 14 | 30 | 60)}
              className="mt-1 w-full"
              options={[
                { value: "14", label: `14 dias (${formatMoney(cost14)})` },
                { value: "30", label: `30 dias (${formatMoney(cost30)})` },
                { value: "60", label: `60 dias (${formatMoney(cost60)})` },
              ]}
            />
          </div>

          <button
            type="submit"
            className="inline-flex w-full items-center justify-center gap-1.5 rounded-xl bg-[var(--accent-primary)] py-2.5 text-xs font-bold text-slate-950 hover:opacity-90"
          >
            <Send className="h-3.5 w-3.5" />
            Despachar ({formatMoney(missionCost(durationDays))})
          </button>
        </form>

        {/* Missions list */}
        <div className="lg:col-span-2 rounded-2xl border border-[var(--border-subtle)] bg-[var(--bg-surface)] p-5 shadow">
          <h2 className="mb-3 text-sm font-bold">Missões de Scouting ({missions.length})</h2>
          {missions.length === 0 ? (
            <p className="py-8 text-center text-xs text-[var(--text-secondary)]">
              Nenhuma missão enviada ainda. Jogadores não observados aparecem com faixa aproximada no mercado.
            </p>
          ) : (
            <div className="grid gap-2 sm:grid-cols-2">
              {missions.map((m) => (
                <div
                  key={m.id}
                  className="rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-elevated)]/60 p-3 text-xs"
                >
                  <div className="flex items-center justify-between">
                    <strong>
                      {save.world.regions.find((r) => r.countryCode === m.countryCode)?.name ?? m.countryCode}
                    </strong>
                    <span
                      className={`rounded-full px-2 py-0.5 text-[10px] font-bold ${
                        m.status === "completed"
                          ? "bg-emerald-500/20 text-emerald-300"
                          : "bg-amber-500/20 text-amber-300"
                      }`}
                    >
                      {m.status === "completed" ? "Concluída" : "Em campo"}
                    </span>
                  </div>
                  <p className="mt-1 text-[11px] text-[var(--text-secondary)]">
                    Posição: {m.targetPosition === "ALL" ? "Todas" : m.targetPosition} · Retorno: {formatDatePtBr(m.endDate)}
                  </p>
                  {m.status === "completed" && (
                    <p className="mt-1 text-[11px] font-semibold text-emerald-400">
                      {m.discoveredPlayerIds.length} jogador(es) revelado(s)
                    </p>
                  )}
                </div>
              ))}
            </div>
          )}
        </div>
      </div>

      {/* Discovered Players */}
      <div className="rounded-2xl border border-[var(--border-subtle)] bg-[var(--bg-surface)] p-5 shadow">
        <h2 className="mb-3 text-sm font-bold">
          Jogadores com Relatório Completo ({scoutedPlayers.length})
        </h2>
        {scoutedPlayers.length === 0 ? (
          <p className="py-6 text-center text-xs text-[var(--text-secondary)]">
            Aguarde a conclusão de uma missão ou use o botão &ldquo;Observar&rdquo; no Mercado.
          </p>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-left text-xs">
              <thead className="border-b border-[var(--border-subtle)] text-[var(--text-secondary)]">
                <tr>
                  <th className="py-2">Pos</th>
                  <th className="py-2">Jogador</th>
                  <th className="py-2">Clube</th>
                  <th className="py-2 text-center">Idade</th>
                  <th className="py-2 text-center">OVR Exato</th>
                  <th className="py-2 text-center">POT Exato</th>
                  <th className="py-2">Valor</th>
                  <th className="py-2 text-right">Ação</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[var(--border-subtle)]/50">
                {scoutedPlayers.map((p) => (
                  <tr key={p.id} className="hover:bg-[var(--bg-elevated)]/40">
                    <td className="py-2">
                      <span className={`inline-block rounded border px-1.5 py-0.5 text-[10px] font-bold ${getPositionBadgeClass(p.primaryPosition)}`}>
                        {p.primaryPosition}
                      </span>
                    </td>
                    <td className="py-2 font-semibold">
                      <button
                        type="button"
                        onClick={() => setProfilePlayer(p)}
                        className="text-left hover:text-[var(--accent-primary)] hover:underline"
                      >
                        {p.name}
                      </button>
                    </td>
                    <td className="py-2 text-[var(--text-secondary)]">
                      {clubById.get(p.clubId ?? "")?.name ?? "Livre"}
                    </td>
                    <td className="py-2 text-center">{p.age}</td>
                    <td className="py-2 text-center font-black text-[var(--accent-primary)]">{p.overall}</td>
                    <td className="py-2 text-center font-semibold text-sky-400">{p.potential}</td>
                    <td className="py-2">{formatMoney(p.marketValue)}</td>
                    <td className="py-2 text-right">
                      <button
                        type="button"
                        onClick={() => void openNegotiation(p)}
                        className="rounded-md bg-[var(--accent-primary)] px-2.5 py-1 text-[10px] font-bold text-slate-950"
                      >
                        Negociar
                      </button>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </div>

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

