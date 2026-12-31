"use client";

import { useState } from "react";
import { ArrowLeftRight, X } from "lucide-react";
import type { SquadLineupViewDto, SquadPitchSlotDto } from "@/application/dtos/game-view.dto";
import type { Club } from "@/domain/entities/club";
import type { Player } from "@/domain/entities/player";
import type { TacticalMentality } from "@/domain/types/enums";
import { ClubBadge } from "@/presentation/components/club-badge";
import {
  PlayerJerseyToken,
  type LivePlayerPitchStatus,
} from "@/presentation/components/game/player-jersey-token";

const MENTALITY_LABELS_PT: Readonly<Record<TacticalMentality, string>> = {
  defensive: "Contra-ataque",
  balanced: "Equilibrado",
  attacking: "Ataque total",
};

interface SquadPitchBoardProps {
  readonly club: Club;
  readonly lineup: SquadLineupViewDto;
  readonly playerById: ReadonlyMap<string, Player>;
  readonly currentDate: string;
  readonly selectedSlotIndex: number | null;
  readonly selectedReserveId: string | null;
  readonly liveStatusByPlayerId?: Readonly<Record<string, LivePlayerPitchStatus>>;
  readonly compact?: boolean;
  readonly readOnly?: boolean;
  readonly hideHeader?: boolean;
  readonly hideFooter?: boolean;
  readonly footerFormationLabel?: boolean;
  readonly helperHint?: string;
  readonly onSlotClick: (slot: SquadPitchSlotDto) => void;
  readonly onSlotDoubleClick: (player: Player) => void;
  readonly onDropIntoSlot: (targetSlotIndex: number, sourcePlayerId: string) => void;
  readonly onClearSelection: () => void;
}

export function SquadPitchBoard({
  club,
  lineup,
  playerById,
  currentDate,
  selectedSlotIndex,
  selectedReserveId,
  liveStatusByPlayerId,
  compact = false,
  readOnly = false,
  hideHeader = false,
  hideFooter = false,
  footerFormationLabel = false,
  helperHint,
  onSlotClick,
  onSlotDoubleClick,
  onDropIntoSlot,
  onClearSelection,
}: SquadPitchBoardProps) {
  const [dragTargetSlot, setDragTargetSlot] = useState<number | null>(null);

  const selectedSlotPlayer =
    selectedSlotIndex !== null
      ? (() => {
          const found = lineup.slots.find((s) => s.index === selectedSlotIndex);
          return found?.playerId ? playerById.get(found.playerId) ?? null : null;
        })()
      : null;

  const selectedReservePlayer = selectedReserveId
    ? playerById.get(selectedReserveId) ?? null
    : null;

  const hasActiveSelection = !readOnly && (selectedSlotIndex !== null || selectedReserveId !== null);

  return (
    <div className="flex flex-col overflow-hidden rounded-xl border border-[var(--border-subtle)] bg-[#0b2a19] shadow-xl">
      {/* Top Pitch Broadcast HUD */}
      {!hideHeader && (
        <div className="flex flex-wrap items-center justify-between gap-2 border-b border-white/10 bg-slate-950/90 px-3.5 py-2">
          <div className="flex min-w-0 items-center gap-2">
            <ClubBadge
              assetKey={club.assetKey}
              name={club.name}
              primaryColor={club.primaryColor}
              secondaryColor={club.secondaryColor}
              size={24}
            />
            <div className="min-w-0">
              <p className="truncate text-xs font-black leading-tight text-white">
                {club.name}
              </p>
              <p className="text-[10px] font-semibold uppercase tracking-wider text-emerald-300">
                {lineup.formation} · {MENTALITY_LABELS_PT[club.tactics.mentality]}
              </p>
            </div>
          </div>

          <div className="flex items-center gap-1">
            {[
              { label: "GER", val: lineup.ratings.overall, cls: "border-amber-400/60 bg-amber-500/20 text-amber-300" },
              { label: "ATA", val: lineup.ratings.attack, cls: "border-rose-400/40 bg-rose-500/15 text-rose-200" },
              { label: "MEI", val: lineup.ratings.midfield, cls: "border-sky-400/40 bg-sky-500/15 text-sky-200" },
              { label: "DEF", val: lineup.ratings.defense, cls: "border-emerald-400/40 bg-emerald-500/15 text-emerald-200" },
            ].map((stat) => (
              <div
                key={stat.label}
                className={`rounded border px-1.5 py-0.5 text-center leading-none ${stat.cls}`}
              >
                <p className="text-[7px] font-bold tracking-wider opacity-85">{stat.label}</p>
                <p className="mt-0.5 font-mono text-[11px] font-black">{stat.val}</p>
              </div>
            ))}
          </div>
        </div>
      )}

      {/* Vertical Football Pitch */}
      <div
        className={`relative w-full select-none overflow-hidden ${
          compact
            ? "aspect-[3/4] min-h-[430px]"
            : "aspect-[3/4] min-h-[520px] sm:min-h-[560px]"
        }`}
        style={{
          backgroundImage: [
            "radial-gradient(ellipse at 50% 45%, rgba(255,255,255,0.06) 0%, rgba(0,0,0,0.38) 100%)",
            "repeating-linear-gradient(to bottom, rgba(255,255,255,0.04) 0%, rgba(255,255,255,0.04) 10%, rgba(0,0,0,0.08) 10%, rgba(0,0,0,0.08) 20%)",
            "url('/assets/pitch/grass-texture.png')",
          ].join(", "),
          backgroundSize: "cover, 100% 100%, 240px 240px",
          backgroundColor: "#2e6d36",
        }}
        onDragStartCapture={(e) => {
          if (readOnly) return;
          const target = (e.target as HTMLElement | null)?.closest("[data-player-id]");
          const pid = target?.getAttribute("data-player-id");
          if (pid) {
            e.dataTransfer.setData("text/plain", pid);
            e.dataTransfer.effectAllowed = "move";
          }
        }}
      >
        {/* Crisp SVG Pitch Markings */}
        <svg
          viewBox="0 0 100 133"
          preserveAspectRatio="none"
          className="pointer-events-none absolute inset-0 h-full w-full"
          aria-hidden="true"
        >
          <rect x="4" y="4" width="92" height="125" fill="none" stroke="rgba(255,255,255,0.74)" strokeWidth="0.65" />
          <line x1="4" y1="66.5" x2="96" y2="66.5" stroke="rgba(255,255,255,0.74)" strokeWidth="0.6" />
          <circle cx="50" cy="66.5" r="12" fill="none" stroke="rgba(255,255,255,0.74)" strokeWidth="0.6" />
          <circle cx="50" cy="66.5" r="0.9" fill="rgba(255,255,255,0.85)" />

          {/* Top Box */}
          <rect x="22" y="4" width="56" height="21" fill="none" stroke="rgba(255,255,255,0.74)" strokeWidth="0.6" />
          <rect x="36" y="4" width="28" height="8" fill="none" stroke="rgba(255,255,255,0.74)" strokeWidth="0.55" />
          <circle cx="50" cy="18" r="0.75" fill="rgba(255,255,255,0.8)" />
          <path d="M 41 25 A 11 11 0 0 0 59 25" fill="none" stroke="rgba(255,255,255,0.7)" strokeWidth="0.55" />
          <rect x="43" y="1.8" width="14" height="2.2" fill="rgba(255,255,255,0.16)" stroke="rgba(255,255,255,0.7)" strokeWidth="0.45" />

          {/* Bottom Box */}
          <rect x="22" y="108" width="56" height="21" fill="none" stroke="rgba(255,255,255,0.74)" strokeWidth="0.6" />
          <rect x="36" y="121" width="28" height="8" fill="none" stroke="rgba(255,255,255,0.74)" strokeWidth="0.55" />
          <circle cx="50" cy="115" r="0.75" fill="rgba(255,255,255,0.8)" />
          <path d="M 41 108 A 11 11 0 0 1 59 108" fill="none" stroke="rgba(255,255,255,0.7)" strokeWidth="0.55" />
          <rect x="43" y="129" width="14" height="2.2" fill="rgba(255,255,255,0.16)" stroke="rgba(255,255,255,0.7)" strokeWidth="0.45" />

          {/* Corner Arcs */}
          <path d="M 4 7 A 3 3 0 0 0 7 4" fill="none" stroke="rgba(255,255,255,0.65)" strokeWidth="0.5" />
          <path d="M 93 4 A 3 3 0 0 0 96 7" fill="none" stroke="rgba(255,255,255,0.65)" strokeWidth="0.5" />
          <path d="M 4 126 A 3 3 0 0 1 7 129" fill="none" stroke="rgba(255,255,255,0.65)" strokeWidth="0.5" />
          <path d="M 93 129 A 3 3 0 0 1 96 126" fill="none" stroke="rgba(255,255,255,0.65)" strokeWidth="0.5" />
        </svg>

        {/* Positioned 11 Brasfoot Jersey Tokens */}
        {lineup.slots.map((slot) => {
          const player = slot.playerId ? playerById.get(slot.playerId) ?? null : null;
          return (
            <div key={`${lineup.formation}-${slot.index}`} data-player-id={player?.id ?? ""}>
              <PlayerJerseyToken
                club={club}
                slot={slot}
                player={player}
                currentDate={currentDate}
                isSelected={!readOnly && selectedSlotIndex === slot.index}
                isDropTarget={!readOnly && dragTargetSlot === slot.index}
                isCaptain={Boolean(player && lineup.roles.captainId === player.id)}
                isFreeKickTaker={Boolean(player && lineup.roles.freeKickTakerId === player.id)}
                isCornerTaker={Boolean(player && lineup.roles.cornerTakerId === player.id)}
                hasActiveSelection={hasActiveSelection}
                liveStatus={player ? liveStatusByPlayerId?.[player.id] : undefined}
                readOnly={readOnly}
                compact={compact}
                onClick={() => onSlotClick(slot)}
                onDoubleClick={() => {
                  if (player) onSlotDoubleClick(player);
                }}
                onDragStart={() => undefined}
                onDragOver={(e) => {
                  if (readOnly) return;
                  e.preventDefault();
                  e.dataTransfer.dropEffect = "move";
                  if (dragTargetSlot !== slot.index) setDragTargetSlot(slot.index);
                }}
                onDragLeave={() => {
                  if (dragTargetSlot === slot.index) setDragTargetSlot(null);
                }}
                onDrop={(e) => {
                  if (readOnly) return;
                  e.preventDefault();
                  setDragTargetSlot(null);
                  const sourceId = e.dataTransfer.getData("text/plain");
                  if (sourceId) onDropIntoSlot(slot.index, sourceId);
                }}
                onDragEnd={() => setDragTargetSlot(null)}
              />
            </div>
          );
        })}

        {/* Compact Legend Pills */}
        {!readOnly && !compact && (
          <div className="pointer-events-none absolute bottom-1.5 left-2 right-2 flex flex-wrap items-center justify-between gap-1 text-[8px] font-semibold text-white/90">
            <div className="flex items-center gap-1.5 rounded-full border border-white/10 bg-slate-950/75 px-2 py-0.5 backdrop-blur-sm">
              <span className="inline-flex items-center gap-1">
                <span className="h-1.5 w-1.5 rounded-full bg-emerald-400" />
                Nat.
              </span>
              <span className="inline-flex items-center gap-1">
                <span className="h-1.5 w-1.5 rounded-full bg-amber-400" />
                Adapt.
              </span>
              <span className="inline-flex items-center gap-1">
                <span className="h-1.5 w-1.5 rounded-full bg-rose-500" />
                Impr.
              </span>
            </div>
            <div className="flex items-center gap-1.5 rounded-full border border-white/10 bg-slate-950/75 px-2 py-0.5 backdrop-blur-sm">
              <span className="inline-flex items-center gap-0.5">
                <span className="flex h-2.5 w-2.5 items-center justify-center rounded-full bg-amber-400 text-[6px] font-black text-slate-950">C</span>
                Cap.
              </span>
              <span className="inline-flex items-center gap-0.5">
                <span className="flex h-2.5 w-2.5 items-center justify-center rounded-full bg-sky-400 text-[6px] font-black text-slate-950">F</span>
                Falta
              </span>
              <span className="inline-flex items-center gap-0.5">
                <span className="flex h-2.5 w-2.5 items-center justify-center rounded-full bg-emerald-400 text-[6px] font-black text-slate-950">E</span>
                Esc.
              </span>
            </div>
          </div>
        )}
      </div>

      {/* Optional centered formation label below pitch (matches Image 2!) */}
      {footerFormationLabel && (
        <div className="border-t border-white/10 bg-slate-950/90 py-1 text-center font-mono text-[11px] font-black tracking-wider text-white">
          {lineup.formation}
        </div>
      )}

      {/* Bottom Interactive Status Strip */}
      {!hideFooter && (
        <div className="flex flex-wrap items-center justify-between gap-2 border-t border-white/10 bg-slate-950/90 px-3 py-1.5 text-[10px]">
          {selectedSlotPlayer || selectedReservePlayer ? (
            <>
              <p className="inline-flex items-center gap-1.5 font-semibold text-amber-300">
                <ArrowLeftRight className="h-3 w-3 shrink-0" />
                {selectedSlotPlayer
                  ? `Selecionado: ${selectedSlotPlayer.name} — clique em outro jogador para trocar.`
                  : `Reserva: ${selectedReservePlayer?.name} — clique em uma posição no campo.`}
              </p>
              <button
                type="button"
                onClick={onClearSelection}
                className="inline-flex items-center gap-1 rounded border border-white/15 bg-white/10 px-1.5 py-0.5 text-[9px] font-bold text-white hover:bg-white/20"
              >
                <X className="h-2.5 w-2.5" />
                Cancelar
              </button>
            </>
          ) : (
            <p className="text-white/70">
              {helperHint ??
                "Arraste ou clique nas camisas para trocar posições · Duplo clique abre o perfil."}
            </p>
          )}
        </div>
      )}
    </div>
  );
}
