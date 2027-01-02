"use client";

import { useMemo, useState } from "react";
import {
  BookmarkPlus,
  Dumbbell,
  LayoutGrid,
  List,
  Sparkles,
  Target,
  Trash2,
} from "lucide-react";
import type { SquadPitchSlotDto } from "@/application/dtos/game-view.dto";
import type { Club } from "@/domain/entities/club";
import type { Player } from "@/domain/entities/player";
import type { GameSave } from "@/domain/entities/save";
import type {
  AttackFocus,
  MarkingStyle,
  TacticalFormation,
  TacticalMentality,
} from "@/domain/types/enums";
import { ClubBadge } from "@/presentation/components/club-badge";
import { ContractRenewalModal } from "@/presentation/components/game/contract-renewal-modal";
import {
  CaptainArmbandIcon,
  ClubJerseyGraphic,
  CornerFlagIcon,
  FreeKickIcon,
  getJerseyNumberColor,
  getShortPlayerName,
} from "@/presentation/components/game/player-jersey-token";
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
  "5-4-1",
  "5-3-2",
  "4-5-1",
  "4-4-2",
  "4-3-3",
  "3-5-2",
  "3-4-3",
  "4-2-3-1",
  "4-1-4-1",
];

const PLAYING_STYLES: ReadonlyArray<{ id: TacticalMentality; label: string }> = [
  { id: "balanced", label: "Equilibrado" },
  { id: "attacking", label: "Ataque total" },
  { id: "defensive", label: "Contra-ataque" },
];

const MARKING_OPTIONS: ReadonlyArray<{ id: MarkingStyle; label: string }> = [
  { id: "light", label: "Leve" },
  { id: "heavy", label: "Pesada" },
  { id: "very_heavy", label: "Muito pesada" },
];

const ATTACK_FOCUS_OPTIONS: ReadonlyArray<{ id: AttackFocus; label: string }> = [
  { id: "center", label: "Pelo meio" },
  { id: "wings", label: "Pelas laterais" },
];

function getPitchConditionLabel(condition: number): { label: string; cls: string } {
  if (condition >= 85) return { label: "Excelente", cls: "text-emerald-400" };
  if (condition >= 65) return { label: "Boa", cls: "text-lime-400" };
  if (condition >= 45) return { label: "Regular", cls: "text-amber-400" };
  return { label: "Precária", cls: "text-rose-400" };
}

function ReserveJerseyTile({
  club,
  player,
  shirtNumber,
  currentDate,
  layer,
  benchFull,
  isSelected,
  isSwapReady,
  isRealistic,
  onClick,
  onDoubleClick,
  onDropOnTile,
  onQuickMoveLayer,
  onRenew,
}: {
  readonly club: Club;
  readonly player: Player;
  readonly shirtNumber: number | string;
  readonly currentDate: string;
  readonly layer: "bench" | "unlisted";
  readonly benchFull: boolean;
  readonly isSelected: boolean;
  readonly isSwapReady: boolean;
  readonly isRealistic: boolean;
  readonly onClick: () => void;
  readonly onDoubleClick: () => void;
  readonly onDropOnTile: (sourcePlayerId: string) => void;
  readonly onQuickMoveLayer: () => void;
  readonly onRenew: () => void;
}) {
  const [isDragOver, setIsDragOver] = useState(false);
  const isInjured = Boolean(player.injuredUntil && player.injuredUntil > currentDate);
  const isSuspended = player.suspendedMatches > 0;
  const isGk = player.primaryPosition === "GOL";
  const numberInk = getJerseyNumberColor(club, isGk);
  const staminaBar =
    player.stamina >= 68 ? "bg-emerald-400" : player.stamina >= 45 ? "bg-amber-400" : "bg-rose-400";

  const moveTitle =
    layer === "bench"
      ? "Mover para Não relacionados"
      : benchFull
        ? "Banco cheio (12/12) — clique ou arraste sobre um reserva para trocar"
        : "Colocar no Banco de reservas";

  return (
    <div
      draggable
      onDragStart={(e) => {
        e.dataTransfer.setData("text/plain", player.id);
        e.dataTransfer.effectAllowed = "move";
      }}
      onDragOver={(e) => {
        e.preventDefault();
        e.stopPropagation();
        e.dataTransfer.dropEffect = "move";
        if (!isDragOver) setIsDragOver(true);
      }}
      onDragLeave={() => {
        if (isDragOver) setIsDragOver(false);
      }}
      onDrop={(e) => {
        e.preventDefault();
        e.stopPropagation();
        setIsDragOver(false);
        const sourceId = e.dataTransfer.getData("text/plain");
        if (sourceId && sourceId !== player.id) onDropOnTile(sourceId);
      }}
      onClick={onClick}
      onDoubleClick={onDoubleClick}
      title={`${player.name} (#${shirtNumber}) · ${player.primaryPosition} · OVR ${player.overall} · E:${player.stamina}% · POT:${player.potential}\nClique ou arraste entre Titulares, Banco e Não relacionados. Duplo clique abre o perfil.`}
      className={`group relative flex cursor-pointer flex-col items-center rounded-xl px-1.5 py-2 text-center transition ${
        isDragOver
          ? "bg-sky-500/25 ring-2 ring-inset ring-sky-400"
          : isSelected
            ? "bg-amber-500/20 ring-1 ring-inset ring-amber-400"
            : isSwapReady
              ? "bg-emerald-500/10 ring-1 ring-inset ring-emerald-400/60 hover:bg-emerald-500/20 hover:ring-emerald-400"
              : "bg-transparent hover:bg-[var(--bg-elevated)]/65 hover:ring-1 hover:ring-inset hover:ring-[var(--border-subtle)]"
      }`}
    >
      {/* Hover quick actions: move layer (↓/↑) + renew (R) */}
      <div
        className="pointer-events-none absolute right-1 top-1 flex gap-0.5 opacity-0 transition group-hover:pointer-events-auto group-hover:opacity-100"
        onClick={(e) => e.stopPropagation()}
      >
        <button
          type="button"
          onClick={onQuickMoveLayer}
          disabled={layer === "unlisted" && benchFull}
          title={moveTitle}
          className={`rounded border border-[var(--border-subtle)] bg-slate-950/90 px-1 py-px text-[8px] font-black disabled:cursor-not-allowed disabled:opacity-40 ${
            layer === "bench"
              ? "text-amber-300 hover:text-amber-200"
              : "text-sky-300 hover:text-sky-200"
          }`}
        >
          {layer === "bench" ? "↓" : "↑"}
        </button>
        <button
          type="button"
          onClick={onRenew}
          title={isRealistic ? "Renovar" : "Renovar +3a"}
          className="rounded border border-[var(--border-subtle)] bg-slate-950/90 px-1 py-px text-[8px] font-bold text-emerald-300 hover:text-emerald-200"
        >
          R
        </button>
      </div>

      {/* Jersey + Clean Printed Number */}
      <div className="relative flex h-12 w-12 items-center justify-center">
        <ClubJerseyGraphic club={club} isGoalkeeper={isGk} size={48} />
        <span
          className="pointer-events-none absolute font-mono font-black leading-none tracking-tight"
          style={{
            left: "50%",
            top: "56%",
            transform: "translate(-50%, -50%)",
            fontSize: 13,
            color: numberInk.color,
            textShadow: numberInk.textShadow,
          }}
        >
          {shirtNumber}
        </span>
        {(isInjured || isSuspended) && (
          <span className="pointer-events-none absolute -bottom-0.5 -right-0.5 flex h-3.5 min-w-3.5 items-center justify-center rounded-full border border-slate-950 bg-rose-600 px-0.5 text-[8px] font-black text-white">
            {isInjured ? "✚" : "S"}
          </span>
        )}
      </div>

      {/* Name + thin stamina bar + POS · OVR */}
      <p className="mt-1 w-full truncate text-[10px] font-bold leading-tight text-[var(--text-primary)]">
        {getShortPlayerName(player.name)}
      </p>
      <div
        className="mt-0.5 h-[2px] w-11 overflow-hidden rounded-full bg-slate-900"
        style={{ height: 2, width: 44 }}
      >
        <div
          className={`h-full ${staminaBar}`}
          style={{ width: `${Math.max(8, Math.min(100, player.stamina))}%` }}
        />
      </div>
      <p className="mt-0.5 font-mono text-[9px] font-bold text-[var(--text-secondary)]">
        {player.primaryPosition} · OVR {player.overall}
      </p>
    </div>
  );
}

export function SquadTacticsTab({ save }: { readonly save: GameSave }) {
  const updateTactics = useGameStore((s) => s.updateTactics);
  const dispatchCommand = useGameStore((s) => s.dispatchCommand);
  const showToast = useGameStore((s) => s.showToast);
  const savingStatus = useGameStore((s) => s.savingStatus);
  const gameView = useGameStore((s) => s.gameView);

  const [viewMode, setViewMode] = useState<"pitch" | "table">("pitch");
  const [selectedSlotIndex, setSelectedSlotIndex] = useState<number | null>(null);
  const [selectedReserveId, setSelectedReserveId] = useState<string | null>(null);
  const [profilePlayer, setProfilePlayer] = useState<Player | null>(null);
  const [renewPlayer, setRenewPlayer] = useState<Player | null>(null);
  const [showSavedTactics, setShowSavedTactics] = useState(false);
  const [presetName, setPresetName] = useState("");
  const [dragHoverZone, setDragHoverZone] = useState<"bench" | "unlisted" | null>(null);

  const isRealistic = save.gameMode === "realistic";
  const userClub = save.world.clubs.find((c) => c.id === save.userClubId);

  const squad = useMemo(() => {
    if (!userClub) return [];
    return save.world.players
      .filter((p) => p.clubId === userClub.id && !p.isYouth)
      .sort((a, b) => b.overall - a.overall);
  }, [save.world.players, userClub]);

  const playerById = useMemo(() => new Map(squad.map((p) => [p.id, p])), [squad]);

  const nextOpponent = useMemo(() => {
    if (!userClub) return null;
    const nextFix = save.world.fixtures
      .filter(
        (f) =>
          f.status === "scheduled" &&
          (f.homeClubId === userClub.id || f.awayClubId === userClub.id),
      )
      .sort((a, b) => a.matchDate.localeCompare(b.matchDate))[0];
    if (!nextFix) return null;
    const oppId = nextFix.homeClubId === userClub.id ? nextFix.awayClubId : nextFix.homeClubId;
    return save.world.clubs.find((c) => c.id === oppId) ?? null;
  }, [save.world.fixtures, save.world.clubs, userClub]);

  if (!userClub) return null;

  const lineup = gameView?.squadLineup ?? null;
  const orderedStarterIds = lineup?.orderedStarterIds ?? userClub.tactics.starterIds;
  const starterSet = new Set(orderedStarterIds);
  const shirtNumbers = lineup?.shirtNumbersByPlayerId ?? {};
  const chemistry = gameView?.chemistry ?? 0;

  const activeMarking: MarkingStyle = userClub.tactics.markingStyle ?? "heavy";
  const activeFocus: AttackFocus = userClub.tactics.attackFocus ?? "center";
  const pitchCond = getPitchConditionLabel(userClub.pitchCondition);

  const rawBenchIds =
    lineup?.orderedBenchIds ??
    userClub.tactics.benchIds ??
    squad
      .filter((p) => !starterSet.has(p.id))
      .slice(0, 12)
      .map((p) => p.id);
  const orderedBenchIds = rawBenchIds.filter(
    (id, idx, arr) => !starterSet.has(id) && playerById.has(id) && arr.indexOf(id) === idx,
  );
  const benchSet = new Set(orderedBenchIds);
  const benchList = orderedBenchIds
    .map((id) => playerById.get(id))
    .filter((p): p is Player => p !== undefined);
  const unlistedList = squad.filter((p) => !starterSet.has(p.id) && !benchSet.has(p.id));
  const benchFull = benchList.length >= 12;

  const selectedReserveLayer: "bench" | "unlisted" | null = selectedReserveId
    ? benchSet.has(selectedReserveId)
      ? "bench"
      : unlistedList.some((p) => p.id === selectedReserveId)
        ? "unlisted"
        : null
    : null;

  const starterPlayers = orderedStarterIds
    .map((id) => playerById.get(id))
    .filter((p): p is Player => p !== undefined);

  const effectiveRoles = lineup?.roles ?? {
    captainId: userClub.tactics.captainId,
    freeKickTakerId: userClub.tactics.freeKickTakerId ?? null,
    cornerTakerId: userClub.tactics.cornerTakerId ?? null,
  };

  const clearSelection = () => {
    setSelectedSlotIndex(null);
    setSelectedReserveId(null);
  };

  const saveTactics = (next: {
    formation?: TacticalFormation;
    mentality?: TacticalMentality;
    starterIds?: readonly string[];
    benchIds?: readonly string[];
    markingStyle?: MarkingStyle;
    attackFocus?: AttackFocus;
    clearCustomSlots?: boolean;
  }) => {
    void dispatchCommand({
      type: "update_tactics",
      formation: next.formation ?? userClub.tactics.formation,
      mentality: next.mentality ?? userClub.tactics.mentality,
      starterIds: next.starterIds ?? orderedStarterIds,
      benchIds: next.benchIds ?? orderedBenchIds,
      markingStyle: next.markingStyle ?? activeMarking,
      attackFocus: next.attackFocus ?? activeFocus,
      clearCustomSlots: next.clearCustomSlots,
    });
  };

  const saveBench = (nextBenchIds: readonly string[]) => {
    clearSelection();
    void dispatchCommand({
      type: "update_bench",
      benchIds: [...nextBenchIds],
    });
  };

  const moveBenchToUnlisted = (playerId: string) => {
    if (!benchSet.has(playerId)) return;
    saveBench(orderedBenchIds.filter((id) => id !== playerId));
  };

  const moveUnlistedToBench = (playerId: string) => {
    if (benchSet.has(playerId) || starterSet.has(playerId)) return;
    if (orderedBenchIds.length >= 12) {
      showToast("Banco cheio (12/12). Arraste ou clique sobre um reserva para trocar.");
      return;
    }
    saveBench([...orderedBenchIds, playerId]);
  };

  const applySwapOrReplace = (targetSlotIndex: number, sourcePlayerId: string) => {
    const nextStarters = [...orderedStarterIds];
    const nextBench = [...orderedBenchIds];
    const existingStarterIdx = nextStarters.indexOf(sourcePlayerId);

    if (existingStarterIdx !== -1) {
      // Titular ↔ Titular
      if (existingStarterIdx === targetSlotIndex) return;
      const targetId = nextStarters[targetSlotIndex];
      const sourceId = nextStarters[existingStarterIdx];
      if (!targetId || !sourceId) return;
      nextStarters[targetSlotIndex] = sourceId;
      nextStarters[existingStarterIdx] = targetId;
    } else if (targetSlotIndex < nextStarters.length) {
      const displacedStarterId = nextStarters[targetSlotIndex]!;
      nextStarters[targetSlotIndex] = sourcePlayerId;
      // Banco ↔ Titular keeps displaced starter in that exact bench slot;
      // Não relacionado ↔ Titular moves displaced starter directly to Não relacionados.
      const benchIdx = nextBench.indexOf(sourcePlayerId);
      if (benchIdx !== -1) {
        nextBench[benchIdx] = displacedStarterId;
      }
    } else {
      nextStarters.push(sourcePlayerId);
    }

    clearSelection();
    saveTactics({ starterIds: nextStarters, benchIds: nextBench });
  };

  const handleSwapBetweenPlayers = (targetPlayerId: string, sourcePlayerId: string) => {
    if (targetPlayerId === sourcePlayerId) return;
    const srcStarterIdx = orderedStarterIds.indexOf(sourcePlayerId);
    const tgtStarterIdx = orderedStarterIds.indexOf(targetPlayerId);
    const srcBenchIdx = orderedBenchIds.indexOf(sourcePlayerId);
    const tgtBenchIdx = orderedBenchIds.indexOf(targetPlayerId);

    // If either side is a starter, route through applySwapOrReplace
    if (tgtStarterIdx !== -1) {
      applySwapOrReplace(tgtStarterIdx, sourcePlayerId);
      return;
    }
    if (srcStarterIdx !== -1) {
      applySwapOrReplace(srcStarterIdx, targetPlayerId);
      return;
    }

    // Banco ↔ Banco (reorder/swap inside bench)
    if (srcBenchIdx !== -1 && tgtBenchIdx !== -1) {
      const next = [...orderedBenchIds];
      next[srcBenchIdx] = targetPlayerId;
      next[tgtBenchIdx] = sourcePlayerId;
      saveBench(next);
      return;
    }

    // Não relacionado ↔ Banco (swap exact bench slot)
    if (srcBenchIdx !== -1 && tgtBenchIdx === -1) {
      const next = [...orderedBenchIds];
      next[srcBenchIdx] = targetPlayerId;
      saveBench(next);
      return;
    }
    if (tgtBenchIdx !== -1 && srcBenchIdx === -1) {
      const next = [...orderedBenchIds];
      next[tgtBenchIdx] = sourcePlayerId;
      saveBench(next);
      return;
    }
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
    if (sourceId) applySwapOrReplace(slot.index, sourceId);
    else setSelectedSlotIndex(slot.index);
  };

  const handleReserveClick = (player: Player) => {
    if (selectedSlotIndex !== null) {
      applySwapOrReplace(selectedSlotIndex, player.id);
      return;
    }
    if (selectedReserveId === null) {
      setSelectedReserveId(player.id);
      return;
    }
    if (selectedReserveId === player.id) {
      setSelectedReserveId(null);
      return;
    }
    const selIsBench = benchSet.has(selectedReserveId);
    const tgtIsBench = benchSet.has(player.id);
    // Allow Banco ↔ Banco, Banco ↔ Não rel., Não rel. ↔ Banco swaps;
    // clicking another Não rel. when both are Não rel. just moves selection.
    if (selIsBench || tgtIsBench) {
      handleSwapBetweenPlayers(player.id, selectedReserveId);
    } else {
      setSelectedReserveId(player.id);
    }
  };

  const cyclePlayerLayerTable = (playerId: string) => {
    clearSelection();
    if (starterSet.has(playerId)) {
      // Titular → Banco (if room) else swap hint
      if (orderedBenchIds.length >= 12) {
        showToast("Banco cheio (12/12). Use o modo Campo ou libere uma vaga no banco.");
        return;
      }
      const nextStarters = orderedStarterIds.filter((id) => id !== playerId);
      saveTactics({ starterIds: nextStarters, benchIds: [...orderedBenchIds, playerId] });
      return;
    }
    if (benchSet.has(playerId)) {
      // Banco → Não relacionados
      moveBenchToUnlisted(playerId);
      return;
    }
    // Não relacionado → Banco (if room) else Titular swap hint
    if (orderedBenchIds.length < 12) {
      saveBench([...orderedBenchIds, playerId]);
    } else {
      showToast("Banco cheio (12/12). Mova alguém do banco para Não relacionados primeiro.");
    }
  };

  const buildRoleHint = (p: Player, role: "captain" | "fk" | "ck"): string => {
    const num = shirtNumbers[p.id] ?? "-";
    if (role === "captain") {
      const tag = p.playStyles.includes("leader") ? " · Líder" : "";
      return `#${num} ${p.primaryPosition} · ${p.name}${tag}`;
    }
    if (role === "fk") {
      const fin = p.attributes.kind === "outfield" ? p.attributes.shooting : 20;
      const tag = p.playStyles.includes("dead_ball") ? " · BP" : "";
      return `#${num} ${p.primaryPosition} · ${p.name} (${fin}${tag})`;
    }
    const pas = p.attributes.kind === "outfield" ? p.attributes.passing : 20;
    const tag = p.playStyles.includes("dead_ball") ? " · BP" : "";
    return `#${num} ${p.primaryPosition} · ${p.name} (${pas}${tag})`;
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

  const _unusedUpdateTactics = updateTactics;
  void _unusedUpdateTactics;
  const savedTactics = userClub.tactics.savedTactics ?? [];
  const trainingFocus = userClub.trainingFocus ?? "assistant";

  return (
    <div className="space-y-3">
      {/* Header matching Image 1: ESCALAÇÃO E TÁTICAS */}
      <div className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-surface)] px-4 py-2.5 shadow">
        <div className="flex items-center gap-3">
          <h2 className="text-base font-black uppercase tracking-wider text-[var(--text-primary)]">
            Escalação e Táticas
          </h2>
          <span className="rounded-md border border-[var(--border-subtle)] bg-[var(--bg-elevated)] px-2 py-0.5 text-[10px] font-bold text-[var(--accent-primary)]">
            Química {chemistry}/100
          </span>
          {savingStatus !== "idle" && (
            <span
              className={`rounded-md border px-2 py-0.5 text-[10px] font-bold ${
                savingStatus === "saving"
                  ? "border-sky-400/40 bg-sky-500/15 text-sky-300"
                  : savingStatus === "saved"
                    ? "border-emerald-400/40 bg-emerald-500/15 text-emerald-300"
                    : "border-amber-400/40 bg-amber-500/15 text-amber-300"
              }`}
            >
              {savingStatus === "saving"
                ? "Salvando..."
                : savingStatus === "saved"
                  ? "Salvo ✓"
                  : "Salvo local"}
            </span>
          )}
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            onClick={() => {
              clearSelection();
              void dispatchCommand({
                type: "auto_pick_lineup",
                formation: userClub.tactics.formation,
              });
            }}
            className="inline-flex items-center gap-1.5 rounded-lg border border-[var(--accent-secondary)]/60 bg-[var(--accent-secondary)]/15 px-3 py-1.5 text-xs font-bold text-[var(--accent-secondary)] hover:bg-[var(--accent-secondary)]/25"
          >
            <Sparkles className="h-3.5 w-3.5" />
            Auto-Escalar
          </button>

          <div className="flex items-center overflow-hidden rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-elevated)] p-0.5 text-xs">
            <button
              type="button"
              onClick={() => setViewMode("pitch")}
              className={`inline-flex items-center gap-1 rounded px-2.5 py-1 font-semibold transition ${
                viewMode === "pitch"
                  ? "bg-[var(--accent-primary)] text-slate-950"
                  : "text-[var(--text-secondary)] hover:text-[var(--text-primary)]"
              }`}
            >
              <LayoutGrid className="h-3.5 w-3.5" />
              Campo
            </button>
            <button
              type="button"
              onClick={() => setViewMode("table")}
              className={`inline-flex items-center gap-1 rounded px-2.5 py-1 font-semibold transition ${
                viewMode === "table"
                  ? "bg-[var(--accent-primary)] text-slate-950"
                  : "text-[var(--text-secondary)] hover:text-[var(--text-primary)]"
              }`}
            >
              <List className="h-3.5 w-3.5" />
              Contratos
            </button>
          </div>
        </div>
      </div>

      {viewMode === "pitch" && lineup ? (
        <>
          {/* Exact Image 1 3-Column Layout: Pitch | Bench + Available | Formação Sidebar */}
          <div className="grid gap-3 lg:grid-cols-[minmax(310px,385px)_1fr_148px] xl:grid-cols-[minmax(355px,415px)_1fr_165px]">
            {/* Left: Vertical Football Pitch */}
            <SquadPitchBoard
              club={userClub}
              lineup={lineup}
              playerById={playerById}
              currentDate={save.currentDate}
              selectedSlotIndex={selectedSlotIndex}
              selectedReserveId={selectedReserveId}
              hideHeader
              onSlotClick={handleSlotClick}
              onSlotDoubleClick={(p) => setProfilePlayer(p)}
              onDropIntoSlot={applySwapOrReplace}
              onMoveSlotToZone={(slotIndex, zoneId) => {
                clearSelection();
                void dispatchCommand({ type: "move_slot_zone", slotIndex, zoneId });
              }}
              useDefaultLineup={userClub.tactics.useDefaultLineup ?? true}
              onToggleDefaultLineup={(enabled) =>
                void dispatchCommand({ type: "toggle_default_lineup", enabled })
              }
              onClearSelection={clearSelection}
            />

            {/* Center: Banco de reservas + Não relacionados + Funções em Campo */}
            <div className="flex flex-col gap-3 rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-surface)] p-3 shadow">
              {/* Banco de reservas (drop target for Não relacionados when < 12) */}
              <div
                onDragOver={(e) => {
                  e.preventDefault();
                  e.dataTransfer.dropEffect = "move";
                  if (dragHoverZone !== "bench") setDragHoverZone("bench");
                }}
                onDragLeave={() => {
                  if (dragHoverZone === "bench") setDragHoverZone(null);
                }}
                onDrop={(e) => {
                  e.preventDefault();
                  setDragHoverZone(null);
                  const sourceId = e.dataTransfer.getData("text/plain");
                  if (!sourceId) return;
                  if (starterSet.has(sourceId)) {
                    showToast("Arraste o titular sobre um jogador do banco para trocar.");
                    return;
                  }
                  if (!benchSet.has(sourceId)) moveUnlistedToBench(sourceId);
                }}
                className={`rounded-lg border p-2 transition ${
                  dragHoverZone === "bench"
                    ? "border-sky-400 bg-sky-500/10"
                    : "border-transparent"
                }`}
              >
                <div className="mb-2 flex flex-wrap items-center justify-between gap-2 rounded bg-[var(--bg-elevated)] px-2.5 py-1.5">
                  <div>
                    <span className="text-xs font-black text-[var(--text-primary)]">
                      Banco de reservas ({benchList.length}/12)
                    </span>
                    <p className="text-[10px] text-[var(--text-secondary)]">
                      Opções de substituição durante o jogo
                    </p>
                  </div>
                  {selectedReserveLayer === "unlisted" && selectedReserveId ? (
                    <button
                      type="button"
                      disabled={benchFull}
                      onClick={() => moveUnlistedToBench(selectedReserveId)}
                      className="rounded border border-sky-400/60 bg-sky-500/20 px-2 py-0.5 text-[10px] font-bold text-sky-200 hover:bg-sky-500/30 disabled:opacity-40"
                    >
                      ↑ Colocar selecionado no Banco
                    </button>
                  ) : (
                    <span className="text-[10px] text-[var(--text-secondary)]">
                      Arraste ou clique para mover
                    </span>
                  )}
                </div>

                {benchList.length === 0 ? (
                  <p className="rounded-lg border border-dashed border-[var(--border-subtle)] py-6 text-center text-xs text-[var(--text-secondary)]">
                    Nenhum reserva relacionado. Arraste ou clique em &ldquo;↑&rdquo; em um jogador abaixo.
                  </p>
                ) : (
                  <div className="grid grid-cols-3 gap-1.5 sm:grid-cols-4 md:grid-cols-5 lg:grid-cols-6">
                    {benchList.map((p) => (
                      <ReserveJerseyTile
                        key={p.id}
                        club={userClub}
                        player={p}
                        shirtNumber={shirtNumbers[p.id] ?? "-"}
                        currentDate={save.currentDate}
                        layer="bench"
                        benchFull={benchFull}
                        isSelected={selectedReserveId === p.id}
                        isSwapReady={
                          selectedSlotIndex !== null ||
                          (selectedReserveId !== null && selectedReserveId !== p.id)
                        }
                        isRealistic={isRealistic}
                        onClick={() => handleReserveClick(p)}
                        onDoubleClick={() => setProfilePlayer(p)}
                        onDropOnTile={(sourceId) => handleSwapBetweenPlayers(p.id, sourceId)}
                        onQuickMoveLayer={() => moveBenchToUnlisted(p.id)}
                        onRenew={() =>
                          isRealistic
                            ? setRenewPlayer(p)
                            : void dispatchCommand({
                                type: "renew_contract_classic",
                                playerId: p.id,
                              })
                        }
                      />
                    ))}
                  </div>
                )}
              </div>

              {/* Não relacionados (always visible as drop target even when empty!) */}
              <div
                onDragOver={(e) => {
                  e.preventDefault();
                  e.dataTransfer.dropEffect = "move";
                  if (dragHoverZone !== "unlisted") setDragHoverZone("unlisted");
                }}
                onDragLeave={() => {
                  if (dragHoverZone === "unlisted") setDragHoverZone(null);
                }}
                onDrop={(e) => {
                  e.preventDefault();
                  setDragHoverZone(null);
                  const sourceId = e.dataTransfer.getData("text/plain");
                  if (!sourceId) return;
                  if (starterSet.has(sourceId)) {
                    showToast("Arraste o titular sobre um jogador não relacionado para trocar.");
                    return;
                  }
                  if (benchSet.has(sourceId)) moveBenchToUnlisted(sourceId);
                }}
                className={`rounded-lg border p-2 transition ${
                  dragHoverZone === "unlisted"
                    ? "border-amber-400 bg-amber-500/10"
                    : "border-transparent"
                }`}
              >
                <div className="mb-2 flex flex-wrap items-center justify-between gap-2 rounded bg-[var(--bg-elevated)] px-2.5 py-1.5">
                  <div>
                    <span className="text-xs font-black text-[var(--text-primary)]">
                      Não relacionados ({unlistedList.length})
                    </span>
                    <p className="text-[10px] text-[var(--text-secondary)]">
                      Fora da partida — não ficam como opção de troca
                    </p>
                  </div>
                  {selectedReserveLayer === "bench" && selectedReserveId ? (
                    <button
                      type="button"
                      onClick={() => moveBenchToUnlisted(selectedReserveId)}
                      className="rounded border border-amber-400/60 bg-amber-500/20 px-2 py-0.5 text-[10px] font-bold text-amber-200 hover:bg-amber-500/30"
                    >
                      ↓ Mover selecionado para Não relacionados
                    </button>
                  ) : (
                    <span className="text-[10px] text-[var(--text-secondary)]">
                      {benchFull ? "Banco cheio (troque sobre um reserva)" : "Arraste ou use ↑"}
                    </span>
                  )}
                </div>

                {unlistedList.length === 0 ? (
                  <p className="rounded-lg border border-dashed border-[var(--border-subtle)] py-4 text-center text-[11px] text-[var(--text-secondary)]">
                    Todos os jogadores estão relacionados. Arraste um reserva aqui ou use &ldquo;↓&rdquo; para deixá-lo fora da partida.
                  </p>
                ) : (
                  <div className="grid grid-cols-3 gap-1.5 sm:grid-cols-4 md:grid-cols-5 lg:grid-cols-6">
                    {unlistedList.map((p) => (
                      <ReserveJerseyTile
                        key={p.id}
                        club={userClub}
                        player={p}
                        shirtNumber={shirtNumbers[p.id] ?? "-"}
                        currentDate={save.currentDate}
                        layer="unlisted"
                        benchFull={benchFull}
                        isSelected={selectedReserveId === p.id}
                        isSwapReady={
                          selectedSlotIndex !== null || selectedReserveLayer === "bench"
                        }
                        isRealistic={isRealistic}
                        onClick={() => handleReserveClick(p)}
                        onDoubleClick={() => setProfilePlayer(p)}
                        onDropOnTile={(sourceId) => handleSwapBetweenPlayers(p.id, sourceId)}
                        onQuickMoveLayer={() => moveUnlistedToBench(p.id)}
                        onRenew={() =>
                          isRealistic
                            ? setRenewPlayer(p)
                            : void dispatchCommand({
                                type: "renew_contract_classic",
                                playerId: p.id,
                              })
                        }
                      />
                    ))}
                  </div>
                )}
              </div>

              {/* Compact Funções em Campo */}
              {starterPlayers.length > 0 && (
                <div className="mt-auto rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-elevated)]/50 p-2.5">
                  <div className="mb-2 flex flex-wrap items-center justify-between gap-2">
                    <span className="text-[10px] font-black uppercase tracking-wider text-[var(--text-secondary)]">
                      Funções em Campo
                    </span>
                    <span className="inline-flex items-center gap-1 rounded-full border border-amber-400/40 bg-amber-500/10 px-2 py-0.5 text-[9px] font-bold text-amber-300">
                      <Target className="h-2.5 w-2.5" />
                      Pênalti: escolhido na hora durante a partida
                    </span>
                  </div>

                  <div className="grid gap-2 md:grid-cols-3">
                    <div className="space-y-0.5">
                      <label className="inline-flex items-center gap-1.5 text-[10px] font-bold text-amber-300">
                        <CaptainArmbandIcon size={15} />
                        Capitão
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
                    <div className="space-y-0.5">
                      <label className="inline-flex items-center gap-1.5 text-[10px] font-bold text-sky-300">
                        <FreeKickIcon size={14} />
                        Batedor de Falta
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
                    <div className="space-y-0.5">
                      <label className="inline-flex items-center gap-1.5 text-[10px] font-bold text-emerald-300">
                        <CornerFlagIcon size={14} />
                        Batedor de Escanteio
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
            </div>

            {/* Right: Vertical Formação Sidebar (exact Image 1!) */}
            <div className="flex flex-col gap-2 rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-surface)] p-3 shadow">
              <div className="text-center">
                <p className="text-xs font-black uppercase tracking-wider text-[var(--text-primary)]">
                  Formação
                </p>
                {lineup.isCustomFormation && (
                  <p className="mt-0.5 text-[10px] font-bold text-cyan-300">
                    {lineup.formationLabel ?? "Personalizada"}
                  </p>
                )}
              </div>
              <div className="flex flex-col gap-1.5">
                {FORMATIONS.map((f) => (
                  <button
                    key={f}
                    type="button"
                    onClick={() => {
                      clearSelection();
                      saveTactics({ formation: f, clearCustomSlots: true });
                    }}
                    className={`w-full rounded-md border py-2 text-center font-mono text-xs font-black transition ${
                      !lineup.isCustomFormation && userClub.tactics.formation === f
                        ? "border-sky-400 bg-sky-500 text-slate-950 shadow"
                        : "border-[var(--border-subtle)] bg-[var(--bg-elevated)] text-[var(--text-primary)] hover:border-sky-400/60"
                    }`}
                  >
                    {f}
                  </button>
                ))}
              </div>

              {/* Táticas Salvas (Brasfoot Manual) */}
              <button
                type="button"
                onClick={() => setShowSavedTactics((v) => !v)}
                className="inline-flex w-full items-center justify-center gap-1 rounded-md border border-emerald-500/50 bg-emerald-500/15 py-1.5 text-[10px] font-bold text-emerald-300 hover:bg-emerald-500/25"
              >
                <BookmarkPlus className="h-3.5 w-3.5" />
                Táticas salvas ({savedTactics.length})
              </button>
              {showSavedTactics && (
                <div className="space-y-1.5 rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-elevated)] p-2 text-[10px]">
                  <div className="flex gap-1">
                    <input
                      type="text"
                      placeholder="Nome..."
                      value={presetName}
                      onChange={(e) => setPresetName(e.target.value)}
                      className="min-w-0 flex-1 rounded border border-[var(--border-subtle)] bg-[var(--bg-surface)] px-1.5 py-1 text-[10px]"
                    />
                    <button
                      type="button"
                      onClick={() => {
                        void dispatchCommand({
                          type: "save_tactic_preset",
                          name: presetName || lineup.formationLabel || userClub.tactics.formation,
                        });
                        setPresetName("");
                      }}
                      className="rounded bg-[var(--accent-primary)] px-2 py-1 font-black text-slate-950"
                    >
                      Salvar
                    </button>
                  </div>
                  {savedTactics.length === 0 ? (
                    <p className="text-center text-[9px] text-[var(--text-secondary)]">
                      Nenhuma salva ainda.
                    </p>
                  ) : (
                    <ul className="space-y-1">
                      {savedTactics.map((pr) => (
                        <li key={pr.id} className="flex items-center justify-between gap-1">
                          <button
                            type="button"
                            onClick={() => {
                              clearSelection();
                              void dispatchCommand({ type: "load_tactic_preset", presetId: pr.id });
                            }}
                            className="truncate text-left font-bold text-sky-300 hover:underline"
                          >
                            {pr.name}
                          </button>
                          <button
                            type="button"
                            onClick={() =>
                              void dispatchCommand({ type: "delete_tactic_preset", presetId: pr.id })
                            }
                            aria-label="Remover tática"
                            className="text-rose-400 hover:text-rose-300"
                          >
                            <Trash2 className="h-3 w-3" />
                          </button>
                        </li>
                      ))}
                    </ul>
                  )}
                </div>
              )}

              {/* Treino Semanal (Brasfoot Manual p. 4) */}
              <div className="space-y-1 border-t border-[var(--border-subtle)] pt-2">
                <p className="inline-flex items-center gap-1 text-[9px] font-black uppercase tracking-wider text-[var(--text-secondary)]">
                  <Dumbbell className="h-3 w-3" />
                  Treino Semanal
                </p>
                <div className="grid grid-cols-1 gap-1">
                  {(
                    [
                      { id: "primary", label: "Principais" },
                      { id: "secondary", label: "Secundárias" },
                      { id: "assistant", label: "Auxiliar" },
                    ] as const
                  ).map((opt) => (
                    <button
                      key={opt.id}
                      type="button"
                      onClick={() =>
                        void dispatchCommand({ type: "update_training_focus", focus: opt.id })
                      }
                      className={`rounded border px-1.5 py-1 text-[10px] font-bold transition ${
                        trainingFocus === opt.id
                          ? "border-emerald-400 bg-emerald-500/20 text-emerald-300"
                          : "border-[var(--border-subtle)] bg-[var(--bg-elevated)] text-[var(--text-secondary)] hover:text-white"
                      }`}
                    >
                      {opt.label}
                    </button>
                  ))}
                </div>
              </div>

              <div className="mt-auto grid grid-cols-2 gap-1 border-t border-[var(--border-subtle)] pt-2 text-center">
                {[
                  { label: "GER", val: lineup.ratings.overall },
                  { label: "ATA", val: lineup.ratings.attack },
                  { label: "MEI", val: lineup.ratings.midfield },
                  { label: "DEF", val: lineup.ratings.defense },
                ].map((r) => (
                  <div
                    key={r.label}
                    className="rounded border border-[var(--border-subtle)] bg-[var(--bg-elevated)] py-1"
                  >
                    <p className="text-[8px] font-bold text-[var(--text-secondary)]">{r.label}</p>
                    <p className="font-mono text-xs font-black text-[var(--accent-primary)]">
                      {r.val}
                    </p>
                  </div>
                ))}
              </div>
            </div>
          </div>

          {/* Bottom Tactical Bar (exact Image 1!) */}
          <div className="grid gap-3 rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-surface)] p-3 shadow lg:grid-cols-[290px_1fr_170px] lg:items-center">
            {/* Left: Adversário + Gramado + Camisas */}
            <div className="flex items-center gap-3">
              <div className="flex items-center gap-1.5">
                <ClubJerseyGraphic club={userClub} isGoalkeeper={false} size={34} />
                {nextOpponent && (
                  <ClubJerseyGraphic club={nextOpponent} isGoalkeeper={false} size={34} />
                )}
              </div>
              <div className="min-w-0 text-xs">
                <p className="text-[10px] text-[var(--text-secondary)]">Adversário:</p>
                {nextOpponent ? (
                  <div className="flex items-center gap-1.5">
                    <ClubBadge
                      assetKey={nextOpponent.assetKey}
                      name={nextOpponent.name}
                      primaryColor={nextOpponent.primaryColor}
                      secondaryColor={nextOpponent.secondaryColor}
                      size={18}
                    />
                    <span className="truncate font-bold">{nextOpponent.name}</span>
                  </div>
                ) : (
                  <span className="font-semibold text-[var(--text-secondary)]">A definir</span>
                )}
                <p className="mt-0.5 text-[10px] text-[var(--text-secondary)]">
                  Gramado: <strong className={pitchCond.cls}>{pitchCond.label}</strong> ({userClub.pitchCondition}%)
                </p>
              </div>
            </div>

            {/* Center: Estilo de jogo / Marcação / Concentrar ataques */}
            <div className="grid gap-2 sm:grid-cols-3">
              <div>
                <p className="mb-1 text-[10px] font-bold text-[var(--text-secondary)]">
                  Estilo de jogo
                </p>
                <div className="grid grid-cols-1 gap-1 sm:grid-cols-3">
                  {PLAYING_STYLES.map((st) => (
                    <button
                      key={st.id}
                      type="button"
                      onClick={() => saveTactics({ mentality: st.id })}
                      className={`rounded border px-1.5 py-1.5 text-[10px] font-bold leading-tight transition ${
                        userClub.tactics.mentality === st.id
                          ? "border-sky-400 bg-sky-400 text-slate-950"
                          : "border-[var(--border-subtle)] bg-[var(--bg-elevated)] text-[var(--text-secondary)] hover:text-white"
                      }`}
                    >
                      {st.label}
                    </button>
                  ))}
                </div>
              </div>

              <div>
                <p className="mb-1 text-[10px] font-bold text-[var(--text-secondary)]">
                  Marcação
                </p>
                <div className="grid grid-cols-3 gap-1">
                  {MARKING_OPTIONS.map((mk) => (
                    <button
                      key={mk.id}
                      type="button"
                      onClick={() => saveTactics({ markingStyle: mk.id })}
                      className={`rounded border px-1.5 py-1.5 text-[10px] font-bold leading-tight transition ${
                        activeMarking === mk.id
                          ? "border-sky-400 bg-sky-400 text-slate-950"
                          : "border-[var(--border-subtle)] bg-[var(--bg-elevated)] text-[var(--text-secondary)] hover:text-white"
                      }`}
                    >
                      {mk.label}
                    </button>
                  ))}
                </div>
              </div>

              <div>
                <p className="mb-1 text-[10px] font-bold text-[var(--text-secondary)]">
                  Concentrar ataques
                </p>
                <div className="grid grid-cols-2 gap-1">
                  {ATTACK_FOCUS_OPTIONS.map((af) => (
                    <button
                      key={af.id}
                      type="button"
                      onClick={() => saveTactics({ attackFocus: af.id })}
                      className={`rounded border px-1.5 py-1.5 text-[10px] font-bold leading-tight transition ${
                        activeFocus === af.id
                          ? "border-sky-400 bg-sky-400 text-slate-950"
                          : "border-[var(--border-subtle)] bg-[var(--bg-elevated)] text-[var(--text-secondary)] hover:text-white"
                      }`}
                    >
                      {af.label}
                    </button>
                  ))}
                </div>
              </div>
            </div>

            {/* Right: Quick Action Buttons */}
            <div className="flex flex-col gap-1.5">
              <button
                type="button"
                onClick={() => setViewMode("table")}
                className="rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-elevated)] py-1.5 text-[11px] font-bold hover:border-[var(--accent-primary)]"
              >
                Tabela &amp; Contratos
              </button>
              <button
                type="button"
                onClick={() => {
                  clearSelection();
                  void dispatchCommand({
                    type: "auto_pick_lineup",
                    formation: userClub.tactics.formation,
                  });
                }}
                className="rounded-lg bg-sky-400 py-1.5 text-[11px] font-black text-slate-950 hover:bg-sky-300"
              >
                Escalar Melhor XI
              </button>
            </div>
          </div>
        </>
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
                const isBench = benchSet.has(p.id);
                return (
                  <tr
                    key={p.id}
                    className={
                      isStarter
                        ? "bg-[var(--accent-primary)]/8"
                        : isBench
                          ? "bg-sky-500/5 hover:bg-sky-500/10"
                          : "hover:bg-[var(--bg-elevated)]/40"
                    }
                  >
                    <td className="py-2">
                      <button
                        type="button"
                        onClick={() => cyclePlayerLayerTable(p.id)}
                        title="Clique para alternar entre Titular, Banco e Não relacionado"
                        className={`rounded-md px-2 py-0.5 text-[10px] font-bold uppercase ${
                          isStarter
                            ? "bg-[var(--accent-primary)] text-slate-950"
                            : isBench
                              ? "border border-sky-400/50 bg-sky-500/20 text-sky-300"
                              : "border border-[var(--border-subtle)] bg-[var(--bg-elevated)] text-[var(--text-secondary)] hover:text-[var(--text-primary)]"
                        }`}
                      >
                        {isStarter ? "Titular" : isBench ? "Banco" : "Não rel."}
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
                      <div className="flex flex-wrap items-center justify-end gap-1">
                        <button
                          type="button"
                          onClick={() =>
                            void dispatchCommand({
                              type: "set_player_transfer_status",
                              playerId: p.id,
                              listing: p.transferListing === "sale" ? "none" : "sale",
                            })
                          }
                          className={`rounded-md border px-1.5 py-1 text-[10px] font-bold ${
                            p.transferListing === "sale"
                              ? "border-amber-400 bg-amber-500/20 text-amber-300"
                              : "border-[var(--border-subtle)] bg-[var(--bg-elevated)] text-[var(--text-secondary)] hover:text-white"
                          }`}
                        >
                          Venda
                        </button>
                        <button
                          type="button"
                          onClick={() =>
                            void dispatchCommand({
                              type: "set_player_transfer_status",
                              playerId: p.id,
                              listing: p.transferListing === "loan" ? "none" : "loan",
                            })
                          }
                          className={`rounded-md border px-1.5 py-1 text-[10px] font-bold ${
                            p.transferListing === "loan"
                              ? "border-sky-400 bg-sky-500/20 text-sky-300"
                              : "border-[var(--border-subtle)] bg-[var(--bg-elevated)] text-[var(--text-secondary)] hover:text-white"
                          }`}
                        >
                          Emp.
                        </button>
                        {p.age >= 32 && (
                          <button
                            type="button"
                            onClick={() =>
                              void dispatchCommand({
                                type: "retire_and_promote",
                                playerId: p.id,
                              })
                            }
                            title="Aposentar veterano e promover jovem da base na mesma posição"
                            className="rounded-md border border-rose-500/50 bg-rose-500/15 px-1.5 py-1 text-[10px] font-bold text-rose-300 hover:bg-rose-500/25"
                          >
                            Aposentar
                          </button>
                        )}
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
