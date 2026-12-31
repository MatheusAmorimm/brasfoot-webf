"use client";

import { useState } from "react";
import type { SquadPitchSlotDto } from "@/application/dtos/game-view.dto";
import type { Club } from "@/domain/entities/club";
import type { Player } from "@/domain/entities/player";
import { getRefAssetUrl } from "@/presentation/lib/assets-url";

function getOvrBadgeClass(ovr: number): string {
  if (ovr >= 82) return "bg-emerald-400 text-slate-950 border-emerald-200/80";
  if (ovr >= 74) return "bg-lime-400 text-slate-950 border-lime-200/80";
  if (ovr >= 66) return "bg-amber-400 text-slate-950 border-amber-200/80";
  return "bg-rose-400 text-slate-950 border-rose-200/80";
}

function getFitDotClass(fit: SquadPitchSlotDto["fit"]): {
  color: string;
  label: string;
} {
  if (fit === "natural") {
    return { color: "bg-emerald-400", label: "Posição natural" };
  }
  if (fit === "adapted") {
    return { color: "bg-amber-400", label: "Posição adaptada" };
  }
  return { color: "bg-rose-500", label: "Improvisado" };
}

export function getShortPlayerName(fullName: string): string {
  const parts = fullName.trim().split(/\s+/);
  if (parts.length <= 1) return fullName;
  const first = parts[0] ?? fullName;
  const last = parts[parts.length - 1] ?? "";
  if (first.length <= 2 && last) return `${first} ${last}`;
  return first.length <= 11 ? first : `${first.slice(0, 10)}.`;
}

function pickContrastInk(hex: string): string {
  const clean = hex.replace("#", "");
  if (clean.length !== 6) return "#ffffff";
  const r = Number.parseInt(clean.slice(0, 2), 16);
  const g = Number.parseInt(clean.slice(2, 4), 16);
  const b = Number.parseInt(clean.slice(4, 6), 16);
  const lum = (0.299 * r + 0.587 * g + 0.114 * b) / 255;
  return lum > 0.62 ? "#0f172a" : "#ffffff";
}

export function ClubJerseyGraphic({
  club,
  isGoalkeeper,
  size = 52,
}: {
  readonly club: Club;
  readonly isGoalkeeper: boolean;
  readonly size?: number;
}) {
  const [failed, setFailed] = useState(false);

  if (isGoalkeeper) {
    // Contrasting classic goalkeeper kit so the GK stands out clearly like FIFA/PES/Brasfoot
    const isYellowClub = (club.primaryColor || "").toLowerCase().startsWith("#ff") ||
      (club.primaryColor || "").toLowerCase().startsWith("#fb") ||
      (club.primaryColor || "").toLowerCase().startsWith("#fa") ||
      (club.primaryColor || "").toLowerCase().startsWith("#ea");
    const gkMain = isYellowClub ? "#06b6d4" : "#facc15";
    const gkTrim = isYellowClub ? "#0e7490" : "#1e293b";

    return (
      <svg
        width={size}
        height={size}
        viewBox="0 0 64 64"
        aria-hidden="true"
        className="drop-shadow-[0_4px_6px_rgba(0,0,0,0.55)]"
      >
        <path
          d="M20 8 L44 8 L58 20 L51 30 L45 25 L45 56 L19 56 L19 25 L13 30 L6 20 Z"
          fill={gkMain}
          stroke={gkTrim}
          strokeWidth="2.5"
          strokeLinejoin="round"
        />
        <path d="M25 8 Q32 16 39 8" fill={gkTrim} />
        <path d="M19 25 L19 56" stroke={gkTrim} strokeWidth="2" opacity="0.35" />
        <path d="M45 25 L45 56" stroke={gkTrim} strokeWidth="2" opacity="0.35" />
      </svg>
    );
  }

  const jerseySrc =
    club.assetKey && !failed ? getRefAssetUrl(`camisas/${club.assetKey}.png`) : null;

  if (jerseySrc) {
    return (
      // eslint-disable-next-line @next/next/no-img-element
      <img
        src={jerseySrc}
        alt={`Camisa ${club.name}`}
        width={size}
        height={size}
        loading="lazy"
        decoding="async"
        draggable={false}
        onError={() => setFailed(true)}
        className="pointer-events-none select-none object-contain drop-shadow-[0_5px_7px_rgba(0,0,0,0.65)]"
        style={{ width: size, height: size }}
      />
    );
  }

  const primary = club.primaryColor || "#16a34a";
  const secondary = club.secondaryColor || "#ffffff";
  const collarInk = pickContrastInk(primary) === "#0f172a" ? "#1e293b" : secondary;

  return (
    <svg
      width={size}
      height={size}
      viewBox="0 0 64 64"
      aria-hidden="true"
      className="drop-shadow-[0_4px_6px_rgba(0,0,0,0.55)]"
    >
      <path
        d="M20 8 L44 8 L58 20 L51 30 L45 25 L45 56 L19 56 L19 25 L13 30 L6 20 Z"
        fill={primary}
        stroke={secondary}
        strokeWidth="2.5"
        strokeLinejoin="round"
      />
      <path d="M25 8 Q32 16 39 8" fill={collarInk} />
    </svg>
  );
}

export interface LivePlayerPitchStatus {
  readonly liveStamina: number;
  readonly yellow: boolean;
  readonly red: boolean;
  readonly injured: boolean;
  readonly goals: number;
  readonly subInMinute?: number;
}

interface PlayerJerseyTokenProps {
  readonly club: Club;
  readonly slot: SquadPitchSlotDto;
  readonly player: Player | null;
  readonly currentDate: string;
  readonly isSelected: boolean;
  readonly isDropTarget: boolean;
  readonly isCaptain: boolean;
  readonly isFreeKickTaker?: boolean;
  readonly isCornerTaker?: boolean;
  readonly hasActiveSelection: boolean;
  readonly liveStatus?: LivePlayerPitchStatus;
  readonly onClick: () => void;
  readonly onDoubleClick: () => void;
  readonly onDragStart: () => void;
  readonly onDragOver: (e: React.DragEvent) => void;
  readonly onDragLeave: () => void;
  readonly onDrop: (e: React.DragEvent) => void;
  readonly onDragEnd: () => void;
}

export function PlayerJerseyToken({
  club,
  slot,
  player,
  currentDate,
  isSelected,
  isDropTarget,
  isCaptain,
  isFreeKickTaker = false,
  isCornerTaker = false,
  hasActiveSelection,
  liveStatus,
  onClick,
  onDoubleClick,
  onDragStart,
  onDragOver,
  onDragLeave,
  onDrop,
  onDragEnd,
}: PlayerJerseyTokenProps) {
  const isGoalkeeper = slot.sector === "GK";
  const fitInfo = getFitDotClass(slot.fit);
  const isInjured =
    liveStatus?.injured ?? Boolean(player?.injuredUntil && player.injuredUntil > currentDate);
  const isSuspended = Boolean(player && player.suspendedMatches > 0);
  const isSentOff = Boolean(liveStatus?.red);
  const hasYellow = Boolean(liveStatus?.yellow);
  const goalCount = liveStatus?.goals ?? 0;
  const subInMinute = liveStatus?.subInMinute;
  const stamina = liveStatus?.liveStamina ?? player?.stamina ?? 0;
  const staminaBarClass =
    stamina >= 68 ? "bg-emerald-400" : stamina >= 45 ? "bg-amber-400" : "bg-rose-400";

  return (
    <button
      type="button"
      draggable={Boolean(player) && !isSentOff}
      onClick={onClick}
      onDoubleClick={onDoubleClick}
      onDragStart={onDragStart}
      onDragOver={onDragOver}
      onDragLeave={onDragLeave}
      onDrop={onDrop}
      onDragEnd={onDragEnd}
      title={
        player
          ? `${player.name} (#${slot.shirtNumber}) · ${slot.roleLabel} · OVR ${player.overall} · Fôlego ${stamina}% · ${fitInfo.label}\nClique para trocar ou arraste para outra posição.`
          : `Vaga aberta (${slot.roleLabel})`
      }
      className={`group absolute flex -translate-x-1/2 -translate-y-1/2 flex-col items-center rounded-xl px-1.5 py-1 transition-all duration-150 focus:outline-none ${
        isSentOff ? "opacity-60" : ""
      } ${
        isSelected
          ? "z-30 scale-110 ring-2 ring-amber-400 ring-offset-2 ring-offset-emerald-950/70"
          : isDropTarget
            ? "z-30 scale-110 ring-2 ring-sky-400 bg-sky-400/20"
            : hasActiveSelection
              ? "z-20 cursor-pointer hover:z-30 hover:scale-105 hover:ring-2 hover:ring-amber-300/80"
              : "z-10 cursor-grab active:cursor-grabbing hover:z-20 hover:scale-105"
      }`}
      style={{
        left: `${slot.xPercent}%`,
        top: `${slot.yPercent}%`,
      }}
    >
      {/* Jersey Container */}
      <div className="relative flex h-[54px] w-[56px] items-center justify-center sm:h-[60px] sm:w-[62px]">
        <ClubJerseyGraphic club={club} isGoalkeeper={isGoalkeeper} size={56} />

        {/* Shirt Number Badge (Brasfoot readable high-contrast badge) */}
        <span className="pointer-events-none absolute left-1/2 top-[53%] -translate-x-1/2 -translate-y-1/2 rounded-md border border-white/60 bg-slate-950/85 px-1.5 py-[1px] font-mono text-[11px] font-black leading-none text-white shadow-md">
          {slot.shirtNumber}
        </span>

        {/* OVR Rating Pill */}
        {player && (
          <span
            className={`pointer-events-none absolute -right-1 -top-1 rounded-md border px-1 py-0.5 font-mono text-[10px] font-black leading-none shadow ${getOvrBadgeClass(player.overall)}`}
          >
            {player.overall}
          </span>
        )}

        {/* Position Fit Dot */}
        {player && (
          <span
            className={`pointer-events-none absolute -left-0.5 top-0.5 h-2.5 w-2.5 rounded-full border border-slate-950 shadow ${fitInfo.color}`}
            title={fitInfo.label}
          />
        )}

        {/* Live Goals / Cards Badges */}
        {goalCount > 0 && (
          <span
            className="pointer-events-none absolute -right-1 bottom-4 rounded-full border border-slate-950 bg-emerald-500 px-1 py-px text-[8px] font-black leading-none text-slate-950 shadow"
            title={`${goalCount} gol(s)`}
          >
            ⚽{goalCount > 1 ? goalCount : ""}
          </span>
        )}
        {(hasYellow || isSentOff) && (
          <span
            className={`pointer-events-none absolute -left-1 bottom-4 h-3.5 w-2.5 rounded-[2px] border border-slate-950 shadow ${
              isSentOff ? "bg-rose-500" : "bg-amber-400"
            }`}
            title={isSentOff ? "Expulso" : "Cartão amarelo"}
          />
        )}
        {subInMinute !== undefined && (
          <span
            className="pointer-events-none absolute -top-2.5 left-1/2 -translate-x-1/2 rounded bg-emerald-500 px-1 py-px font-mono text-[8px] font-black leading-none text-slate-950 shadow"
            title={`Entrou aos ${subInMinute}'`}
          >
            ↑{subInMinute}&apos;
          </span>
        )}

        {/* Status Icons (Injury / Suspension / Captain) */}
        {(isInjured || isSuspended) && (
          <span
            className="pointer-events-none absolute -bottom-0.5 -right-1 flex h-4 min-w-4 items-center justify-center rounded-full border border-slate-950 bg-rose-600 px-0.5 text-[9px] font-black text-white shadow"
            title={isInjured ? "Lesionado" : "Suspenso"}
          >
            {isInjured ? "✚" : "S"}
          </span>
        )}
        {isCaptain && (
          <span
            className="pointer-events-none absolute -bottom-0.5 -left-1 flex h-4 w-4 items-center justify-center rounded-full border border-slate-950 bg-amber-400 text-[9px] font-black text-slate-950 shadow"
            title="Capitão"
          >
            C
          </span>
        )}
        {(isFreeKickTaker || isCornerTaker) && (
          <span className="pointer-events-none absolute -top-1 left-2.5 flex items-center gap-0.5">
            {isFreeKickTaker && (
              <span
                className="flex h-3.5 w-3.5 items-center justify-center rounded-full border border-slate-950 bg-sky-400 text-[8px] font-black text-slate-950 shadow"
                title="Batedor de falta"
              >
                F
              </span>
            )}
            {isCornerTaker && (
              <span
                className="flex h-3.5 w-3.5 items-center justify-center rounded-full border border-slate-950 bg-emerald-400 text-[8px] font-black text-slate-950 shadow"
                title="Batedor de escanteio"
              >
                E
              </span>
            )}
          </span>
        )}
      </div>

      {/* FIFA / PES Dark Translucent Nameplate */}
      <div className="mt-0.5 w-[84px] overflow-hidden rounded-md border border-white/15 bg-slate-950/90 shadow-lg backdrop-blur-sm sm:w-[96px]">
        <div className="flex items-center gap-1 px-1.5 py-[2px]">
          <span className="shrink-0 font-mono text-[8px] font-black text-amber-300">
            {slot.roleLabel}
          </span>
          <span
            className={`truncate text-[10px] font-bold leading-tight ${
              isSentOff ? "text-rose-400 line-through" : "text-white"
            }`}
          >
            {player ? getShortPlayerName(player.name) : "Vazio"}
          </span>
        </div>
        {player && (
          <div className="h-[3px] w-full bg-slate-800">
            <div
              className={`h-full transition-all duration-200 ${staminaBarClass}`}
              style={{ width: `${Math.max(8, Math.min(100, stamina))}%` }}
            />
          </div>
        )}
      </div>
    </button>
  );
}

