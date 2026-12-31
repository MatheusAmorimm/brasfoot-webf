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
  defensive: "Defensiva",
  balanced: "Equilibrada",
  attacking: "Ofensiva",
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

  const hasActiveSelection = selectedSlotIndex !== null || selectedReserveId !== null;

  const handleDragStart = (playerId: string | null) => {
    if (!playerId) return;
    // Handled via native dataTransfer on wrapper fallback if needed; keep state on window drag via custom key in parent?
    // Wait: React dragStart on child button gets the event inside wrapper? Let's pass dataTransfer via onDragStartCapture!
  };

  return (
    <div className="flex flex-col overflow-hidden rounded-2xl border border-[var(--border-subtle)] bg-[#0b2a19] shadow-2xl">
      {/* Top Pitch Broadcast HUD */}
      <div className="flex flex-wrap items-center justify-between gap-2 border-b border-white/10 bg-slate-950/90 px-3.5 py-2.5">
        <div className="flex min-w-0 items-center gap-2.5">
          <ClubBadge
            assetKey={club.assetKey}
            name={club.name}
            primaryColor={club.primaryColor}
            secondaryColor={club.secondaryColor}
            size={28}
          />
          <div className="min-w-0">
            <p className="truncate text-sm font-black leading-tight text-white">
              {club.name}
            </p>
            <p className="text-[10px] font-semibold uppercase tracking-wider text-emerald-300">
              {lineup.formation} · {MENTALITY_LABELS_PT[club.tactics.mentality]}
            </p>
          </div>
        </div>

        {/* FIFA/PES Sector Ratings */}
        <div className="flex items-center gap-1.5">
          {[
            { label: "GER", val: lineup.ratings.overall, cls: "border-amber-400/60 bg-amber-500/20 text-amber-300" },
            { label: "ATA", val: lineup.ratings.attack, cls: "border-rose-400/40 bg-rose-500/15 text-rose-200" },
            { label: "MEI", val: lineup.ratings.midfield, cls: "border-sky-400/40 bg-sky-500/15 text-sky-200" },
            { label: "DEF", val: lineup.ratings.defense, cls: "border-emerald-400/40 bg-emerald-500/15 text-emerald-200" },
          ].map((stat) => (
            <div
              key={stat.label}
              className={`rounded-lg border px-2 py-1 text-center leading-none ${stat.cls}`}
            >
              <p className="text-[8px] font-bold tracking-wider opacity-85">{stat.label}</p>
              <p className="mt-0.5 font-mono text-xs font-black">{stat.val}</p>
            </div>
          ))}
        </div>
      </div>

      {/* Vertical Football Pitch */}
      <div
        className={`relative aspect-[4/5] w-full select-none overflow-hidden ${
          compact ? "min-h-[470px] sm:min-h-[520px]" : "min-h-[540px] sm:min-h-[600px]"
        }`}
        style={{
          backgroundImage: [
            "radial-gradient(ellipse at 50% 45%, rgba(255,255,255,0.06) 0%, rgba(0,0,0,0.42) 100%)",
            "repeating-linear-gradient(to bottom, rgba(255,255,255,0.045) 0%, rgba(255,255,255,0.045) 10%, rgba(0,0,0,0.08) 10%, rgba(0,0,0,0.08) 20%)",
            "url('/assets/pitch/grass-texture.png')",
          ].join(", "),
          backgroundSize: "cover, 100% 100%, 260px 260px",
          backgroundColor: "#1f6f36",
        }}
        onDragStartCapture={(e) => {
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
          viewBox="0 0 100 125"
          preserveAspectRatio="none"
          className="pointer-events-none absolute inset-0 h-full w-full"
          aria-hidden="true"
        >
          {/* Outer Touchline */}
          <rect
            x="4"
            y="4"
            width="92"
            height="117"
            fill="none"
            stroke="rgba(255,255,255,0.72)"
            strokeWidth="0.65"
          />
          {/* Halfway Line */}
          <line
            x1="4"
            y1="62.5"
            x2="96"
            y2="62.5"
            stroke="rgba(255,255,255,0.72)"
            strokeWidth="0.6"
          />
          {/* Center Circle & Spot */}
          <circle
            cx="50"
            cy="62.5"
            r="12"
            fill="none"
            stroke="rgba(255,255,255,0.72)"
            strokeWidth="0.6"
          />
          <circle cx="50" cy="62.5" r="0.9" fill="rgba(255,255,255,0.85)" />

          {/* Top (Opponent) Penalty Box & 6-yard Box */}
          <rect
            x="22"
            y="4"
            width="56"
            height="20"
            fill="none"
            stroke="rgba(255,255,255,0.72)"
            strokeWidth="0.6"
          />
          <rect
            x="36"
            y="4"
            width="28"
            height="7.5"
            fill="none"
            stroke="rgba(255,255,255,0.72)"
            strokeWidth="0.55"
          />
          <circle cx="50" cy="17.5" r="0.75" fill="rgba(255,255,255,0.8)" />
          <path
            d="M 41 24 A 11 11 0 0 0 59 24"
            fill="none"
            stroke="rgba(255,255,255,0.7)"
            strokeWidth="0.55"
          />
          {/* Top Goal Frame */}
          <rect
            x="43"
            y="1.8"
            width="14"
            height="2.2"
            fill="rgba(255,255,255,0.16)"
            stroke="rgba(255,255,255,0.7)"
            strokeWidth="0.45"
          />

          {/* Bottom (Own) Penalty Box & 6-yard Box */}
          <rect
            x="22"
            y="101"
            width="56"
            height="20"
            fill="none"
            stroke="rgba(255,255,255,0.72)"
            strokeWidth="0.6"
          />
          <rect
            x="36"
            y="113.5"
            width="28"
            height="7.5"
            fill="none"
            stroke="rgba(255,255,255,0.72)"
            strokeWidth="0.55"
          />
          <circle cx="50" cy="107.5" r="0.75" fill="rgba(255,255,255,0.8)" />
          <path
            d="M 41 101 A 11 11 0 0 1 59 101"
            fill="none"
            stroke="rgba(255,255,255,0.7)"
            strokeWidth="0.55"
          />
          {/* Bottom Goal Frame */}
          <rect
            x="43"
            y="121"
            width="14"
            height="2.2"
            fill="rgba(255,255,255,0.16)"
            stroke="rgba(255,255,255,0.7)"
            strokeWidth="0.45"
          />

          {/* Corner Arcs */}
          <path d="M 4 7 A 3 3 0 0 0 7 4" fill="none" stroke="rgba(255,255,255,0.65)" strokeWidth="0.5" />
          <path d="M 93 4 A 3 3 0 0 0 96 7" fill="none" stroke="rgba(255,255,255,0.65)" strokeWidth="0.5" />
          <path d="M 4 118 A 3 3 0 0 1 7 121" fill="none" stroke="rgba(255,255,255,0.65)" strokeWidth="0.5" />
          <path d="M 93 121 A 3 3 0 0 1 96 118" fill="none" stroke="rgba(255,255,255,0.65)" strokeWidth="0.5" />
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
                isSelected={selectedSlotIndex === slot.index}
                isDropTarget={dragTargetSlot === slot.index}
                isCaptain={Boolean(player && lineup.roles.captainId === player.id)}
                isFreeKickTaker={Boolean(player && lineup.roles.freeKickTakerId === player.id)}
                isCornerTaker={Boolean(player && lineup.roles.cornerTakerId === player.id)}
                hasActiveSelection={hasActiveSelection}
                liveStatus={player ? liveStatusByPlayerId?.[player.id] : undefined}
                onClick={() => onSlotClick(slot)}
                onDoubleClick={() => {
                  if (player) onSlotDoubleClick(player);
                }}
                onDragStart={() => handleDragStart(player?.id ?? null)}
                onDragOver={(e) => {
                  e.preventDefault();
                  e.dataTransfer.dropEffect = "move";
                  if (dragTargetSlot !== slot.index) setDragTargetSlot(slot.index);
                }}
                onDragLeave={() => {
                  if (dragTargetSlot === slot.index) setDragTargetSlot(null);
                }}
                onDrop={(e) => {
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

        {/* Legend Pill */}
        <div className="pointer-events-none absolute bottom-2 left-2.5 right-2.5 flex flex-wrap items-center justify-between gap-2 text-[9px] font-semibold text-white/85">
          <div className="flex items-center gap-2 rounded-full border border-white/10 bg-slate-950/75 px-2.5 py-1 backdrop-blur-sm">
            <span className="inline-flex items-center gap-1">
              <span className="h-2 w-2 rounded-full bg-emerald-400" />
              Natural
            </span>
            <span className="inline-flex items-center gap-1">
              <span className="h-2 w-2 rounded-full bg-amber-400" />
              Adaptado
            </span>
            <span className="inline-flex items-center gap-1">
              <span className="h-2 w-2 rounded-full bg-rose-500" />
              Improvisado
            </span>
          </div>
          <div className="flex items-center gap-2 rounded-full border border-white/10 bg-slate-950/75 px-2.5 py-1 backdrop-blur-sm">
            <span className="inline-flex items-center gap-1">
              <span className="flex h-3 w-3 items-center justify-center rounded-full bg-amber-400 text-[7px] font-black text-slate-950">C</span>
              Capitão
            </span>
            <span className="inline-flex items-center gap-1">
              <span className="flex h-3 w-3 items-center justify-center rounded-full bg-sky-400 text-[7px] font-black text-slate-950">F</span>
              Falta
            </span>
            <span className="inline-flex items-center gap-1">
              <span className="flex h-3 w-3 items-center justify-center rounded-full bg-emerald-400 text-[7px] font-black text-slate-950">E</span>
              Escanteio
            </span>
          </div>
        </div>
      </div>

      {/* Bottom Interactive Status Strip */}
      <div className="flex flex-wrap items-center justify-between gap-2 border-t border-white/10 bg-slate-950/90 px-3.5 py-2 text-[11px]">
        {selectedSlotPlayer || selectedReservePlayer ? (
          <>
            <p className="inline-flex items-center gap-1.5 font-semibold text-amber-300">
              <ArrowLeftRight className="h-3.5 w-3.5 shrink-0" />
              {selectedSlotPlayer
                ? `Selecionado: ${selectedSlotPlayer.name} — clique em outro titular ou reserva para trocar.`
                : `Reserva: ${selectedReservePlayer?.name} — clique em uma posição no campo para escalar.`}
            </p>
            <button
              type="button"
              onClick={onClearSelection}
              className="inline-flex items-center gap-1 rounded-md border border-white/15 bg-white/10 px-2 py-0.5 text-[10px] font-bold text-white hover:bg-white/20"
            >
              <X className="h-3 w-3" />
              Cancelar
            </button>
          </>
        ) : (
          <p className="text-white/70">
            {helperHint ??
              "Arraste ou clique nas camisas para trocar posições · Duplo clique abre o perfil do jogador."}
          </p>
        )}
      </div>
    </div>
  );
}

