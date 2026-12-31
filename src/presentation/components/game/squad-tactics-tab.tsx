"use client";

import { useMemo, useState } from "react";
import {
  ArrowLeftRight,
  Flag,
  LayoutGrid,
  List,
  Pencil,
  Shield,
  Sparkles,
  Target,
  UserPlus,
} from "lucide-react";
import type { SquadPitchSlotDto } from "@/application/dtos/game-view.dto";
import type { Player } from "@/domain/entities/player";
import type { GameSave } from "@/domain/entities/save";
import type { Position, TacticalFormation, TacticalMentality } from "@/domain/types/enums";
import { ContractRenewalModal } from "@/presentation/components/game/contract-renewal-modal";
import { PlayerEditorModal } from "@/presentation/components/game/player-editor-modal";
import { ClubJerseyGraphic } from "@/presentation/components/game/player-jersey-token";
import { PlayerProfileModal } from "@/presentation/components/game/player-profile-modal";
import { SquadPitchBoard } from "@/presentation/components/game/squad-pitch-board";
import { CustomSelect } from "@/presentation/components/ui/custom-select";
import {
  formatDatePtBr,
  formatMoney,
  getPositionBadgeClass,
  PLAY_STYLE_LABELS_PT,
} from "@/presentation/lib/format";
import { useGameStore } from "@/presentation/stores/game-store";

const FORMATIONS: readonly TacticalFormation[] = [
  "4-4-2",
  "4-3-3",
  "3-5-2",
  "4-2-3-1",
  "5-3-2",
  "4-1-4-1",
];

const MENTALITIES: ReadonlyArray<{ id: TacticalMentality; label: string }> = [
  { id: "defensive", label: "Defensiva" },
  { id: "balanced", label: "Equilibrada" },
  { id: "attacking", label: "Ofensiva" },
];

type SectorFilter = "ALL" | "GK" | "DEF" | "MID" | "ATT";

const SECTOR_BUTTONS: ReadonlyArray<{ id: SectorFilter; label: string }> = [
  { id: "ALL", label: "Todos" },
  { id: "GK", label: "GOL" },
  { id: "DEF", label: "DEF" },
  { id: "MID", label: "MEI" },
  { id: "ATT", label: "ATA" },
];

function getUiSector(pos: Position): Exclude<SectorFilter, "ALL"> {
  if (pos === "GOL") return "GK";
  if (pos === "ZAG" || pos === "LD" || pos === "LE" || pos === "ALA") return "DEF";
  if (pos === "PD" || pos === "PE" || pos === "SA" || pos === "ATA") return "ATT";
  return "MID";
}

export function SquadTacticsTab({ save }: { readonly save: GameSave }) {
  const updateTactics = useGameStore((s) => s.updateTactics);
  const dispatchCommand = useGameStore((s) => s.dispatchCommand);
  const gameView = useGameStore((s) => s.gameView);

  const [viewMode, setViewMode] = useState<"pitch" | "table">("pitch");
  const [listScope, setListScope] = useState<"bench" | "all">("bench");
  const [sectorFilter, setSectorFilter] = useState<SectorFilter>("ALL");
  const [selectedSlotIndex, setSelectedSlotIndex] = useState<number | null>(null);
  const [selectedReserveId, setSelectedReserveId] = useState<string | null>(null);
  const [editorTarget, setEditorTarget] = useState<{ open: boolean; player: Player | null }>({
    open: false,
    player: null,
  });
  const [profilePlayer, setProfilePlayer] = useState<Player | null>(null);
  const [renewPlayer, setRenewPlayer] = useState<Player | null>(null);

  const isRealistic = save.gameMode === "realistic";
  const userClub = save.world.clubs.find((c) => c.id === save.userClubId);

  const squad = useMemo(() => {
    if (!userClub) return [];
    return save.world.players
      .filter((p) => p.clubId === userClub.id && !p.isYouth)
      .sort((a, b) => b.overall - a.overall);
  }, [save.world.players, userClub]);

  const playerById = useMemo(() => new Map(squad.map((p) => [p.id, p])), [squad]);

  if (!userClub) return null;

  const lineup = gameView?.squadLineup ?? null;
  const orderedStarterIds = lineup?.orderedStarterIds ?? userClub.tactics.starterIds;
  const starterSet = new Set(orderedStarterIds);
  const shirtNumbers = lineup?.shirtNumbersByPlayerId ?? {};
  const chemistry = gameView?.chemistry ?? 0;

  const clearSelection = () => {
    setSelectedSlotIndex(null);
    setSelectedReserveId(null);
  };

  const applySwapOrReplace = (targetSlotIndex: number, sourcePlayerId: string) => {
    const next = [...orderedStarterIds];
    const existingIdx = next.indexOf(sourcePlayerId);

    if (existingIdx !== -1) {
      if (existingIdx === targetSlotIndex) return;
      const targetId = next[targetSlotIndex];
      const sourceId = next[existingIdx];
      if (!targetId || !sourceId) return;
      next[targetSlotIndex] = sourceId;
      next[existingIdx] = targetId;
    } else if (targetSlotIndex < next.length) {
      next[targetSlotIndex] = sourcePlayerId;
    } else {
      next.push(sourcePlayerId);
    }

    clearSelection();
    void updateTactics(userClub.tactics.formation, userClub.tactics.mentality, next);
  };

  const handleSlotClick = (slot: SquadPitchSlotDto) => {
    if (selectedReserveId) {
      applySwapOrReplace(slot.index, selectedReserveId);
      return;
    }
    if (selectedSlotIndex === null) {
      setSelectedSlotIndex(slot.index);
      return;
    }
    if (selectedSlotIndex === slot.index) {
      setSelectedSlotIndex(null);
      return;
    }
    const sourceId = orderedStarterIds[selectedSlotIndex];
    if (sourceId) {
      applySwapOrReplace(slot.index, sourceId);
    } else {
      setSelectedSlotIndex(slot.index);
    }
  };

  const handleReserveClick = (player: Player) => {
    if (selectedSlotIndex !== null) {
      applySwapOrReplace(selectedSlotIndex, player.id);
      return;
    }
    if (starterSet.has(player.id)) {
      const idx = orderedStarterIds.indexOf(player.id);
      setSelectedSlotIndex(idx === selectedSlotIndex ? null : idx);
      setSelectedReserveId(null);
      return;
    }
    setSelectedReserveId(selectedReserveId === player.id ? null : player.id);
  };

  const toggleStarterTable = (playerId: string) => {
    let next = [...orderedStarterIds];
    if (next.includes(playerId)) {
      next = next.filter((id) => id !== playerId);
    } else if (next.length < 11) {
      next.push(playerId);
    } else {
      next[next.length - 1] = playerId;
    }
    clearSelection();
    void updateTactics(userClub.tactics.formation, userClub.tactics.mentality, next);
  };

  const filteredSideList = squad.filter((p) => {
    if (listScope === "bench" && starterSet.has(p.id)) return false;
    if (sectorFilter !== "ALL" && getUiSector(p.primaryPosition) !== sectorFilter) return false;
    return true;
  });

  const benchCount = squad.filter((p) => !starterSet.has(p.id)).length;
  const starterPlayers = orderedStarterIds
    .map((id) => playerById.get(id))
    .filter((p): p is Player => p !== undefined);
  const effectiveRoles = lineup?.roles ?? {
    captainId: userClub.tactics.captainId,
    freeKickTakerId: userClub.tactics.freeKickTakerId ?? null,
    cornerTakerId: userClub.tactics.cornerTakerId ?? null,
  };

  const buildRoleHint = (p: Player, role: "captain" | "fk" | "ck"): string => {
    const num = shirtNumbers[p.id] ?? "-";
    if (role === "captain") {
      const tag = p.playStyles.includes("leader") ? " · Líder" : "";
      return `#${num} ${p.primaryPosition} · ${p.name}${tag}`;
    }
    if (role === "fk") {
      const fin = p.attributes.kind === "outfield" ? p.attributes.shooting : 20;
      const tag = p.playStyles.includes("dead_ball") ? " · Bola Parada" : "";
      return `#${num} ${p.primaryPosition} · ${p.name} (FIN ${fin}${tag})`;
    }
    const pas = p.attributes.kind === "outfield" ? p.attributes.passing : 20;
    const tag =
      p.playStyles.includes("dead_ball")
        ? " · Bola Parada"
        : p.playStyles.includes("playmaker")
          ? " · Armador"
          : "";
    return `#${num} ${p.primaryPosition} · ${p.name} (PAS ${pas}${tag})`;
  };

  const updateRoles = (next: {
    captainId?: string | null;
    freeKickTakerId?: string | null;
    cornerTakerId?: string | null;
  }) => {
    void dispatchCommand({
      type: "update_roles",
      captainId: next.captainId !== undefined ? next.captainId : effectiveRoles.captainId,
      freeKickTakerId:
        next.freeKickTakerId !== undefined
          ? next.freeKickTakerId
          : effectiveRoles.freeKickTakerId,
      cornerTakerId:
        next.cornerTakerId !== undefined ? next.cornerTakerId : effectiveRoles.cornerTakerId,
    });
  };

  return (
    <div className="space-y-4">
      {/* Top FIFA/PES Tactical Controls Bar */}
      <div className="flex flex-wrap items-center justify-between gap-4 rounded-2xl border border-[var(--border-subtle)] bg-[var(--bg-surface)] p-4 shadow">
        <div className="flex flex-wrap items-center gap-4">
          <div>
            <p className="text-[11px] font-semibold uppercase text-[var(--text-secondary)]">
              Formação
            </p>
            <div className="mt-1 flex flex-wrap gap-1">
              {FORMATIONS.map((f) => (
                <button
                  key={f}
                  type="button"
                  onClick={() => {
                    clearSelection();
                    void updateTactics(f, userClub.tactics.mentality, orderedStarterIds);
                  }}
                  className={`rounded-md border px-2.5 py-1 text-xs font-semibold transition ${
                    userClub.tactics.formation === f
                      ? "border-[var(--accent-primary)] bg-[var(--accent-primary)] text-slate-950"
                      : "border-[var(--border-subtle)] bg-[var(--bg-elevated)] hover:border-[var(--text-secondary)]"
                  }`}
                >
                  {f}
                </button>
              ))}
            </div>
          </div>

          <div>
            <p className="text-[11px] font-semibold uppercase text-[var(--text-secondary)]">
              Postura
            </p>
            <div className="mt-1 flex gap-1">
              {MENTALITIES.map((m) => (
                <button
                  key={m.id}
                  type="button"
                  onClick={() =>
                    void updateTactics(userClub.tactics.formation, m.id, orderedStarterIds)
                  }
                  className={`rounded-md border px-2.5 py-1 text-xs font-semibold transition ${
                    userClub.tactics.mentality === m.id
                      ? "border-[var(--accent-secondary)] bg-[var(--accent-secondary)] text-slate-950"
                      : "border-[var(--border-subtle)] bg-[var(--bg-elevated)] hover:border-[var(--text-secondary)]"
                  }`}
                >
                  {m.label}
                </button>
              ))}
            </div>
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-3">
          <div className="text-right">
            <p className="text-[10px] font-semibold uppercase text-[var(--text-secondary)]">
              Química
            </p>
            <p className="text-xl font-black leading-tight text-[var(--accent-primary)]">
              {chemistry}/100
            </p>
          </div>

          <button
            type="button"
            onClick={() => {
              clearSelection();
              void dispatchCommand({
                type: "auto_pick_lineup",
                formation: userClub.tactics.formation,
              });
            }}
            className="inline-flex items-center gap-1.5 rounded-lg border border-[var(--accent-secondary)]/60 bg-[var(--accent-secondary)]/15 px-3 py-2 text-xs font-bold text-[var(--accent-secondary)] transition hover:bg-[var(--accent-secondary)]/25"
            title="Escalar os melhores jogadores disponíveis para cada posição"
          >
            <Sparkles className="h-3.5 w-3.5" />
            Auto-Escalar
          </button>

          <button
            type="button"
            onClick={() => setEditorTarget({ open: true, player: null })}
            className="inline-flex items-center gap-1.5 rounded-lg bg-[var(--accent-primary)] px-3 py-2 text-xs font-bold text-slate-950 transition hover:opacity-90"
          >
            <UserPlus className="h-3.5 w-3.5" />
            Criar Jogador
          </button>

          <div className="flex items-center overflow-hidden rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-elevated)] p-0.5 text-xs">
            <button
              type="button"
              onClick={() => setViewMode("pitch")}
              className={`inline-flex items-center gap-1 rounded-md px-2.5 py-1.5 font-semibold transition ${
                viewMode === "pitch"
                  ? "bg-[var(--accent-primary)] text-slate-950"
                  : "text-[var(--text-secondary)] hover:text-[var(--text-primary)]"
              }`}
            >
              <LayoutGrid className="h-3.5 w-3.5" />
              Campo &amp; Elenco
            </button>
            <button
              type="button"
              onClick={() => setViewMode("table")}
              className={`inline-flex items-center gap-1 rounded-md px-2.5 py-1.5 font-semibold transition ${
                viewMode === "table"
                  ? "bg-[var(--accent-primary)] text-slate-950"
                  : "text-[var(--text-secondary)] hover:text-[var(--text-primary)]"
              }`}
            >
              <List className="h-3.5 w-3.5" />
              Tabela &amp; Contratos
            </button>
          </div>
        </div>
      </div>

      {/* Set-Piece Roles Bar (Captain, Free-Kick, Corner + Live Penalty note) */}
      {starterPlayers.length > 0 && (
        <div className="rounded-2xl border border-[var(--border-subtle)] bg-[var(--bg-surface)] p-4 shadow">
          <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
            <p className="text-[11px] font-black uppercase tracking-wider text-[var(--text-secondary)]">
              Funções em Campo
            </p>
            <span className="inline-flex items-center gap-1.5 rounded-full border border-amber-400/40 bg-amber-500/10 px-2.5 py-0.5 text-[10px] font-bold text-amber-300">
              <Target className="h-3 w-3" />
              Pênaltis: escolhido ao vivo na hora da cobrança durante a partida!
            </span>
          </div>

          <div className="grid gap-3 md:grid-cols-3">
            <div className="space-y-1">
              <label className="inline-flex items-center gap-1.5 text-[11px] font-bold text-amber-300">
                <Shield className="h-3.5 w-3.5" />
                Capitão (C)
              </label>
              <CustomSelect
                value={effectiveRoles.captainId ?? ""}
                onChange={(v) => updateRoles({ captainId: v || null })}
                options={starterPlayers.map((p) => ({
                  value: p.id,
                  label: buildRoleHint(p, "captain"),
                }))}
              />
            </div>

            <div className="space-y-1">
              <label className="inline-flex items-center gap-1.5 text-[11px] font-bold text-sky-300">
                <Target className="h-3.5 w-3.5" />
                Batedor de Falta (F)
              </label>
              <CustomSelect
                value={effectiveRoles.freeKickTakerId ?? ""}
                onChange={(v) => updateRoles({ freeKickTakerId: v || null })}
                options={starterPlayers
                  .filter((p) => p.primaryPosition !== "GOL")
                  .map((p) => ({
                    value: p.id,
                    label: buildRoleHint(p, "fk"),
                  }))}
              />
            </div>

            <div className="space-y-1">
              <label className="inline-flex items-center gap-1.5 text-[11px] font-bold text-emerald-300">
                <Flag className="h-3.5 w-3.5" />
                Batedor de Escanteio (E)
              </label>
              <CustomSelect
                value={effectiveRoles.cornerTakerId ?? ""}
                onChange={(v) => updateRoles({ cornerTakerId: v || null })}
                options={starterPlayers
                  .filter((p) => p.primaryPosition !== "GOL")
                  .map((p) => ({
                    value: p.id,
                    label: buildRoleHint(p, "ck"),
                  }))}
              />
            </div>
          </div>
        </div>
      )}

      {/* Main View: FIFA/PES Pitch + Interactive Bench OR Detailed Table */}
      {viewMode === "pitch" && lineup ? (
        <div className="grid gap-4 xl:grid-cols-12">
          <div className="xl:col-span-7">
            <SquadPitchBoard
              club={userClub}
              lineup={lineup}
              playerById={playerById}
              currentDate={save.currentDate}
              selectedSlotIndex={selectedSlotIndex}
              selectedReserveId={selectedReserveId}
              onSlotClick={handleSlotClick}
              onSlotDoubleClick={(p) => setProfilePlayer(p)}
              onDropIntoSlot={applySwapOrReplace}
              onClearSelection={clearSelection}
            />
          </div>

          {/* Right Panel: Bench & Full Squad Cards */}
          <div className="flex flex-col overflow-hidden rounded-2xl border border-[var(--border-subtle)] bg-[var(--bg-surface)] shadow">
            <div className="space-y-2.5 border-b border-[var(--border-subtle)] bg-[var(--bg-elevated)]/60 p-3.5">
              <div className="flex items-center justify-between gap-2">
                <div>
                  <h3 className="text-sm font-black">Banco &amp; Elenco</h3>
                  <p className="text-[11px] text-[var(--text-secondary)]">
                    Clique ou arraste um reserva até o campo para substituir.
                  </p>
                </div>
                <span className="rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-surface)] px-2.5 py-1 font-mono text-xs font-bold">
                  {starterSet.size}/11 titulares
                </span>
              </div>

              <div className="flex flex-wrap items-center justify-between gap-2">
                <div className="flex items-center overflow-hidden rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-surface)] p-0.5 text-[11px] font-bold">
                  <button
                    type="button"
                    onClick={() => setListScope("bench")}
                    className={`rounded-md px-2.5 py-1 transition ${
                      listScope === "bench"
                        ? "bg-[var(--accent-primary)] text-slate-950"
                        : "text-[var(--text-secondary)] hover:text-[var(--text-primary)]"
                    }`}
                  >
                    Reservas ({benchCount})
                  </button>
                  <button
                    type="button"
                    onClick={() => setListScope("all")}
                    className={`rounded-md px-2.5 py-1 transition ${
                      listScope === "all"
                        ? "bg-[var(--accent-primary)] text-slate-950"
                        : "text-[var(--text-secondary)] hover:text-[var(--text-primary)]"
                    }`}
                  >
                    Todos ({squad.length})
                  </button>
                </div>

                <div className="flex flex-wrap gap-1">
                  {SECTOR_BUTTONS.map((sec) => (
                    <button
                      key={sec.id}
                      type="button"
                      onClick={() => setSectorFilter(sec.id)}
                      className={`rounded-md border px-2 py-0.5 text-[10px] font-bold transition ${
                        sectorFilter === sec.id
                          ? "border-[var(--accent-secondary)] bg-[var(--accent-secondary)]/20 text-[var(--accent-secondary)]"
                          : "border-[var(--border-subtle)] bg-[var(--bg-surface)] text-[var(--text-secondary)] hover:text-[var(--text-primary)]"
                      }`}
                    >
                      {sec.label}
                    </button>
                  ))}
                </div>
              </div>
            </div>

            <div className="max-h-[600px] flex-1 space-y-2 overflow-y-auto p-3">
              {filteredSideList.length === 0 ? (
                <div className="rounded-xl border border-dashed border-[var(--border-subtle)] bg-[var(--bg-elevated)]/30 px-4 py-10 text-center text-xs text-[var(--text-secondary)]">
                  Nenhum jogador encontrado nesse filtro.
                </div>
              ) : (
                filteredSideList.map((p) => {
                  const isStarter = starterSet.has(p.id);
                  const isSelected = selectedReserveId === p.id;
                  const shirtNum = shirtNumbers[p.id] ?? "-";
                  const isInjured = Boolean(p.injuredUntil && p.injuredUntil > save.currentDate);
                  const isSuspended = p.suspendedMatches > 0;
                  const isSwapReady = selectedSlotIndex !== null && !isStarter;
                  const staminaColor =
                    p.stamina >= 68
                      ? "bg-emerald-400"
                      : p.stamina >= 45
                        ? "bg-amber-400"
                        : "bg-rose-400";

                  return (
                    <div
                      key={p.id}
                      draggable
                      onDragStart={(e) => {
                        e.dataTransfer.setData("text/plain", p.id);
                        e.dataTransfer.effectAllowed = "move";
                      }}
                      onClick={() => handleReserveClick(p)}
                      className={`group flex cursor-pointer items-center justify-between gap-2.5 rounded-xl border p-2.5 transition ${
                        isSelected
                          ? "border-amber-400 bg-amber-500/15 ring-1 ring-amber-400/50"
                          : isSwapReady
                            ? "border-emerald-400/50 bg-emerald-500/10 hover:border-emerald-400 hover:bg-emerald-500/20"
                            : isStarter
                              ? "border-[var(--accent-primary)]/40 bg-[var(--accent-primary)]/10"
                              : "border-[var(--border-subtle)] bg-[var(--bg-elevated)]/50 hover:border-[var(--accent-primary)]/60"
                      }`}
                    >
                      <div className="flex min-w-0 flex-1 items-center gap-2.5">
                        {/* Mini Club Jersey + Shirt Number */}
                        <div className="relative flex h-10 w-10 shrink-0 items-center justify-center">
                          <ClubJerseyGraphic
                            club={userClub}
                            isGoalkeeper={p.primaryPosition === "GOL"}
                            size={38}
                          />
                          <span className="pointer-events-none absolute left-1/2 top-[54%] -translate-x-1/2 -translate-y-1/2 rounded border border-white/50 bg-slate-950/90 px-1 py-px font-mono text-[9px] font-black leading-none text-white">
                            {shirtNum}
                          </span>
                        </div>

                        <div className="min-w-0 flex-1">
                          <div className="flex items-center gap-1.5">
                            <span
                              className={`shrink-0 rounded border px-1.5 py-px text-[9px] font-bold ${getPositionBadgeClass(p.primaryPosition)}`}
                            >
                              {p.primaryPosition}
                            </span>
                            <button
                              type="button"
                              onClick={(e) => {
                                e.stopPropagation();
                                setProfilePlayer(p);
                              }}
                              className="truncate text-left text-xs font-bold hover:text-[var(--accent-primary)] hover:underline"
                            >
                              {p.name}
                            </button>
                            {isStarter && (
                              <span className="shrink-0 rounded bg-[var(--accent-primary)] px-1 py-px text-[8px] font-black uppercase text-slate-950">
                                Titular
                              </span>
                            )}
                            {isInjured && (
                              <span className="shrink-0 text-[10px] font-black text-rose-400" title="Lesionado">
                                ✚
                              </span>
                            )}
                            {isSuspended && (
                              <span className="shrink-0 rounded bg-rose-600 px-1 text-[8px] font-black text-white" title="Suspenso">
                                S
                              </span>
                            )}
                          </div>

                          <div className="mt-1 flex flex-wrap items-center gap-2 text-[10px] text-[var(--text-secondary)]">
                            <span>{p.age}a</span>
                            <span>POT <strong className="text-[var(--text-primary)]">{p.potential}</strong></span>
                            <div className="flex items-center gap-1">
                              <div className="h-1.5 w-12 overflow-hidden rounded-full bg-[var(--bg-surface)]">
                                <div
                                  className={`h-full ${staminaColor}`}
                                  style={{ width: `${p.stamina}%` }}
                                />
                              </div>
                              <span>{p.stamina}%</span>
                            </div>
                            <span>Moral {p.morale}</span>
                          </div>
                        </div>
                      </div>

                      <div className="flex shrink-0 items-center gap-2">
                        <div className="text-right">
                          <span className="block font-mono text-sm font-black leading-none text-[var(--text-primary)]">
                            {p.overall}
                          </span>
                          <span className="text-[8px] font-bold uppercase text-[var(--text-secondary)]">
                            OVR
                          </span>
                        </div>

                        {isSwapReady && (
                          <ArrowLeftRight className="h-4 w-4 text-emerald-400" />
                        )}

                        <div
                          className="flex flex-col gap-1"
                          onClick={(e) => e.stopPropagation()}
                        >
                          <button
                            type="button"
                            onClick={() => setEditorTarget({ open: true, player: p })}
                            title="Editar jogador"
                            className="rounded border border-[var(--border-subtle)] bg-[var(--bg-surface)] p-1 text-[var(--text-secondary)] hover:border-[var(--accent-secondary)] hover:text-[var(--text-primary)]"
                          >
                            <Pencil className="h-3 w-3" />
                          </button>
                          <button
                            type="button"
                            onClick={() =>
                              isRealistic
                                ? setRenewPlayer(p)
                                : void dispatchCommand({
                                    type: "renew_contract_classic",
                                    playerId: p.id,
                                  })
                            }
                            className="rounded border border-[var(--border-subtle)] bg-[var(--bg-surface)] px-1.5 py-0.5 text-[9px] font-bold hover:border-[var(--accent-primary)]"
                            title={isRealistic ? "Renovar contrato" : "Renovar +3 anos"}
                          >
                            Ren.
                          </button>
                        </div>
                      </div>
                    </div>
                  );
                })
              )}
            </div>
          </div>
        </div>
      ) : (
        <div className="overflow-x-auto rounded-2xl border border-[var(--border-subtle)] bg-[var(--bg-surface)] p-4 shadow">
          <table className="w-full text-left text-xs">
            <thead className="border-b border-[var(--border-subtle)] text-[var(--text-secondary)]">
              <tr>
                <th className="py-2">Status</th>
                <th className="py-2 text-center">#</th>
                <th className="py-2">Pos</th>
                <th className="py-2">Jogador</th>
                <th className="py-2 text-center">Idade</th>
                <th className="py-2 text-center">OVR</th>
                <th className="py-2 text-center">POT</th>
                <th className="py-2 text-center">Fôlego</th>
                <th className="py-2 text-center">Moral</th>
                <th className="py-2">Especialidades</th>
                <th className="py-2">Salário</th>
                <th className="py-2">Contrato</th>
                <th className="py-2 text-right">Ações</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-[var(--border-subtle)]/50">
              {squad.map((p) => {
                const isStarter = starterSet.has(p.id);
                return (
                  <tr
                    key={p.id}
                    className={
                      isStarter ? "bg-[var(--accent-primary)]/8" : "hover:bg-[var(--bg-elevated)]/40"
                    }
                  >
                    <td className="py-2">
                      <button
                        type="button"
                        onClick={() => toggleStarterTable(p.id)}
                        className={`rounded-md px-2 py-0.5 text-[10px] font-bold uppercase ${
                          isStarter
                            ? "bg-[var(--accent-primary)] text-slate-950"
                            : "bg-[var(--bg-elevated)] text-[var(--text-secondary)] hover:text-[var(--text-primary)]"
                        }`}
                      >
                        {isStarter ? "Titular" : "Reserva"}
                      </button>
                    </td>
                    <td className="py-2 text-center font-mono font-bold text-[var(--text-secondary)]">
                      {shirtNumbers[p.id] ?? "-"}
                    </td>
                    <td className="py-2">
                      <span
                        className={`inline-block rounded border px-1.5 py-0.5 text-[10px] font-bold ${getPositionBadgeClass(p.primaryPosition)}`}
                      >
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
                    <td className="py-2 text-center">{p.age}</td>
                    <td className="py-2 text-center font-black">{p.overall}</td>
                    <td className="py-2 text-center text-[var(--text-secondary)]">{p.potential}</td>
                    <td className="py-2 text-center">
                      <span className={p.stamina < 60 ? "text-amber-400" : "text-emerald-400"}>
                        {p.stamina}%
                      </span>
                    </td>
                    <td className="py-2 text-center">{p.morale}</td>
                    <td className="py-2">
                      <div className="flex flex-wrap gap-1">
                        {p.playStyles.map((ps) => (
                          <span key={ps} className="rounded bg-[var(--bg-elevated)] px-1.5 py-0.5 text-[10px]">
                            {PLAY_STYLE_LABELS_PT[ps] ?? ps}
                          </span>
                        ))}
                      </div>
                    </td>
                    <td className="py-2">{formatMoney(p.wage)}</td>
                    <td className="py-2 text-[var(--text-secondary)]">
                      {formatDatePtBr(p.contractEndDate)}
                    </td>
                    <td className="py-2 text-right">
                      <div className="inline-flex items-center gap-1">
                        <button
                          type="button"
                          onClick={() => setEditorTarget({ open: true, player: p })}
                          title="Editar jogador"
                          className="rounded-md border border-[var(--border-subtle)] bg-[var(--bg-elevated)] p-1 text-[var(--text-secondary)] hover:border-[var(--accent-secondary)] hover:text-[var(--text-primary)]"
                        >
                          <Pencil className="h-3 w-3" />
                        </button>
                        <button
                          type="button"
                          onClick={() =>
                            isRealistic
                              ? setRenewPlayer(p)
                              : void dispatchCommand({
                                  type: "renew_contract_classic",
                                  playerId: p.id,
                                })
                          }
                          className="rounded-md border border-[var(--border-subtle)] bg-[var(--bg-elevated)] px-2 py-1 text-[10px] font-semibold hover:border-[var(--accent-primary)]"
                        >
                          {isRealistic ? "Renovar" : "Renovar +3a"}
                        </button>
                      </div>
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      )}

      {editorTarget.open && (
        <PlayerEditorModal
          clubId={userClub.id}
          player={editorTarget.player}
          onClose={() => setEditorTarget({ open: false, player: null })}
        />
      )}

      {profilePlayer && (
        <PlayerProfileModal
          save={save}
          player={profilePlayer}
          onClose={() => setProfilePlayer(null)}
        />
      )}

      {renewPlayer && (
        <ContractRenewalModal
          player={renewPlayer}
          onClose={() => setRenewPlayer(null)}
        />
      )}
    </div>
  );
}
