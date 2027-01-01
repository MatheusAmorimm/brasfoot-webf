"use client";

import { useId, useState } from "react";
import type { SquadPitchSlotDto } from "@/application/dtos/game-view.dto";
import type { Club } from "@/domain/entities/club";
import type { Player } from "@/domain/entities/player";
import { getRefAssetUrl } from "@/presentation/lib/assets-url";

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
  return first.length <= 12 ? first : `${first.slice(0, 11)}.`;
}

function isLightHex(hex: string): boolean {
  const clean = hex.replace("#", "").trim();
  if (clean.length !== 6) return false;
  const r = Number.parseInt(clean.slice(0, 2), 16);
  const g = Number.parseInt(clean.slice(2, 4), 16);
  const b = Number.parseInt(clean.slice(4, 6), 16);
  if (Number.isNaN(r) || Number.isNaN(g) || Number.isNaN(b)) return false;
  return (0.299 * r + 0.587 * g + 0.114 * b) / 255 > 0.62;
}

export function getJerseyNumberColor(
  club: Club,
  isGoalkeeper: boolean,
): { color: string; textShadow: string } {
  if (isGoalkeeper) {
    return {
      color: "#f8fafc",
      textShadow: "0 1px 2px rgba(0,0,0,0.9), 0 0 1px rgba(0,0,0,0.8)",
    };
  }
  const primary = club.primaryColor || "#e2e8f0";
  if (isLightHex(primary)) {
    return {
      color: "#0f172a",
      textShadow: "0 1px 0 rgba(255,255,255,0.65)",
    };
  }
  return {
    color: "#ffffff",
    textShadow: "0 1px 2px rgba(0,0,0,0.9), 0 0 2px rgba(0,0,0,0.65)",
  };
}

/** Realistic curved gold/yellow captain armband with dark stripe & micro "C" */
export function CaptainArmbandIcon({ size = 16 }: { readonly size?: number }) {
  return (
    <svg
      width={size}
      height={Math.round(size * 0.68)}
      viewBox="0 0 22 15"
      aria-hidden="true"
      className="shrink-0 drop-shadow-[0_1px_2px_rgba(0,0,0,0.75)]"
    >
      <path
        d="M2 2.5 Q11 0.5 20 2.5 L20 12.5 Q11 14.5 2 12.5 Z"
        fill="#facc15"
        stroke="#713f12"
        strokeWidth="1.1"
      />
      <path d="M2 5.2 Q11 3.4 20 5.2" stroke="#1e293b" strokeWidth="1.2" fill="none" />
      <path d="M2 9.8 Q11 11.6 20 9.8" stroke="#1e293b" strokeWidth="1.2" fill="none" />
      <text
        x="11"
        y="9.7"
        textAnchor="middle"
        fontSize="5.4"
        fontWeight="900"
        fill="#0f172a"
        fontFamily="ui-sans-serif, system-ui, sans-serif"
      >
        C
      </text>
    </svg>
  );
}

/** Free-kick icon: crisp ball + curved trajectory arc with arrow */
export function FreeKickIcon({ size = 14 }: { readonly size?: number }) {
  return (
    <svg
      width={size}
      height={size}
      viewBox="0 0 18 18"
      aria-hidden="true"
      className="shrink-0 drop-shadow-[0_1px_2px_rgba(0,0,0,0.85)]"
    >
      <path
        d="M4 13 Q6 4.5 14 4"
        fill="none"
        stroke="#38bdf8"
        strokeWidth="1.8"
        strokeLinecap="round"
      />
      <path
        d="M11.6 2.5 L15 3.9 L12.8 6.8"
        fill="none"
        stroke="#38bdf8"
        strokeWidth="1.6"
        strokeLinecap="round"
        strokeLinejoin="round"
      />
      <circle cx="4.8" cy="13" r="3.4" fill="#ffffff" stroke="#0f172a" strokeWidth="1.1" />
      <path
        d="M4.8 11.2 L6.1 12.1 L5.6 13.7 L4 13.7 L3.5 12.1 Z"
        fill="#0f172a"
      />
    </svg>
  );
}

/** Corner kick icon: quarter arc + angled waving corner flag */
export function CornerFlagIcon({ size = 14 }: { readonly size?: number }) {
  return (
    <svg
      width={size}
      height={size}
      viewBox="0 0 18 18"
      aria-hidden="true"
      className="shrink-0 drop-shadow-[0_1px_2px_rgba(0,0,0,0.85)]"
    >
      <path
        d="M3 15 L15 15"
        stroke="rgba(255,255,255,0.85)"
        strokeWidth="1.3"
        strokeLinecap="round"
      />
      <path
        d="M3 15 A6 6 0 0 1 9 9"
        fill="none"
        stroke="rgba(255,255,255,0.7)"
        strokeWidth="1.1"
        strokeDasharray="1.8 1.5"
      />
      <line
        x1="5.2"
        y1="15"
        x2="6.6"
        y2="2.6"
        stroke="#f8fafc"
        strokeWidth="1.5"
        strokeLinecap="round"
      />
      <path
        d="M6.6 2.8 L14.8 4.4 L13.4 8.2 L6.2 7.2 Z"
        fill="#34d399"
        stroke="#064e3b"
        strokeWidth="0.9"
        strokeLinejoin="round"
      />
    </svg>
  );
}

/**
 * High-definition 3D-shaded SVG football jersey so jerseys stay crisp at any
 * size with realistic fabric folds, collar ribbing, sleeve cuffs, and depth.
 */
export function ClubJerseyGraphic({
  club,
  isGoalkeeper,
  size = 50,
}: {
  readonly club: Club;
  readonly isGoalkeeper: boolean;
  readonly size?: number;
}) {
  const uid = useId().replace(/[^a-zA-Z0-9_-]/g, "");
  const [kitImgFailed, setKitImgFailed] = useState(false);

  if (!isGoalkeeper && club.assetKey && !kitImgFailed) {
    return (
      /* eslint-disable-next-line @next/next/no-img-element */
      <img
        src={getRefAssetUrl(`camisas/${club.assetKey}.png`)}
        alt={`Camisa ${club.name}`}
        width={size}
        height={size}
        draggable={false}
        onError={() => setKitImgFailed(true)}
        className="pointer-events-none select-none object-contain drop-shadow-[0_4px_6px_rgba(0,0,0,0.65)]"
        style={{ width: size, height: size }}
      />
    );
  }

  const gradBody = `j-body-${uid}`;
  const gradShade = `j-shade-${uid}`;
  const clipTorso = `j-clip-${uid}`;

  const primary = isGoalkeeper ? "#1e293b" : club.primaryColor || "#e2e8f0";
  const trim = isGoalkeeper
    ? "#94a3b8"
    : club.secondaryColor || (isLightHex(primary) ? "#334155" : "#ffffff");
  const strokeColor = isGoalkeeper
    ? "#0f172a"
    : isLightHex(primary)
      ? "rgba(15,23,42,0.5)"
      : "rgba(0,0,0,0.55)";
  const collarInner = isGoalkeeper ? "#0f172a" : "rgba(15,23,42,0.65)";

  return (
    <svg
      width={size}
      height={size}
      viewBox="0 0 64 64"
      aria-label={isGoalkeeper ? `Camisa goleiro ${club.name}` : `Camisa ${club.name}`}
      className="pointer-events-none select-none drop-shadow-[0_5px_7px_rgba(0,0,0,0.58)]"
    >
      <defs>
        <clipPath id={clipTorso}>
          <path d="M21 7 L43 7 L51 11 L59 22 L51 31 L46 25 L46 55 Q32 58 18 55 L18 25 L13 31 L5 22 L13 11 Z" />
        </clipPath>
        <linearGradient id={gradBody} x1="0%" y1="0%" x2="100%" y2="100%">
          <stop offset="0%" stopColor={primary} stopOpacity="1" />
          <stop offset="100%" stopColor={primary} stopOpacity="0.92" />
        </linearGradient>
        <linearGradient id={gradShade} x1="0%" y1="0%" x2="100%" y2="0%">
          <stop offset="0%" stopColor="#000000" stopOpacity="0.30" />
          <stop offset="22%" stopColor="#000000" stopOpacity="0.06" />
          <stop offset="50%" stopColor="#ffffff" stopOpacity="0.18" />
          <stop offset="78%" stopColor="#000000" stopOpacity="0.08" />
          <stop offset="100%" stopColor="#000000" stopOpacity="0.32" />
        </linearGradient>
      </defs>

      <g clipPath={`url(#${clipTorso})`}>
        {/* Base Fabric */}
        <rect x="0" y="0" width="64" height="64" fill={`url(#${gradBody})`} />

        {/* Subtle Athletic Shoulder Panels */}
        <path
          d="M12 10 L21 7 L20 23 L13 30 Z"
          fill={trim}
          opacity={isGoalkeeper ? 0.25 : 0.2}
        />
        <path
          d="M52 10 L43 7 L44 23 L51 30 Z"
          fill={trim}
          opacity={isGoalkeeper ? 0.25 : 0.2}
        />

        {/* Sleeve Cuffs */}
        <path d="M4 20 L13.5 30.5 L15.5 28 L6.2 18 Z" fill={trim} opacity="0.92" />
        <path d="M60 20 L50.5 30.5 L48.5 28 L57.8 18 Z" fill={trim} opacity="0.92" />

        {/* Bottom Hem Trim */}
        <rect x="17" y="53.6" width="30" height="3.2" fill={trim} opacity="0.65" />

        {/* Soft 3D Cylinder Shading */}
        <rect x="0" y="0" width="64" height="64" fill={`url(#${gradShade})`} />

        {/* Vertical Micro-Fabric Fold Lines */}
        <path d="M23 19 Q21.5 37 22.5 54" stroke="#000000" strokeOpacity="0.14" strokeWidth="1.2" fill="none" />
        <path d="M41 19 Q42.5 37 41.5 54" stroke="#000000" strokeOpacity="0.14" strokeWidth="1.2" fill="none" />
        <path d="M27 24 Q26 40 26.8 55" stroke="#ffffff" strokeOpacity="0.10" strokeWidth="0.9" fill="none" />
        <path d="M37 24 Q38 40 37.2 55" stroke="#ffffff" strokeOpacity="0.10" strokeWidth="0.9" fill="none" />

        {/* Subtle Inner Arm Seam Shadow */}
        <path d="M18 24 L20.5 16" stroke="#000000" strokeOpacity="0.22" strokeWidth="1.3" fill="none" />
        <path d="M46 24 L43.5 16" stroke="#000000" strokeOpacity="0.22" strokeWidth="1.3" fill="none" />
      </g>

      {/* Crisp V-Neck Ribbed Collar */}
      <path
        d="M23.5 7.2 Q32 14.2 40.5 7.2 L38.2 7 Q32 11.4 25.8 7 Z"
        fill={collarInner}
      />
      <path
        d="M22 7.2 L25.2 10.2 L32 16.2 L38.8 10.2 L42 7.2"
        fill="none"
        stroke={trim}
        strokeWidth="2.1"
        strokeLinejoin="round"
        strokeLinecap="round"
      />

      {/* Crisp Outer Contour */}
      <path
        d="M21 7 L43 7 L51 11 L59 22 L51 31 L46 25 L46 55 Q32 58 18 55 L18 25 L13 31 L5 22 L13 11 Z"
        fill="none"
        stroke={strokeColor}
        strokeWidth="1.25"
        strokeLinejoin="round"
      />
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
  readonly readOnly?: boolean;
  readonly compact?: boolean;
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
  readOnly = false,
  compact = false,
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

  const jerseySize = compact ? 48 : 54;

  return (
    <button
      type="button"
      draggable={!readOnly && Boolean(player) && !isSentOff}
      onClick={readOnly ? undefined : onClick}
      onDoubleClick={readOnly ? undefined : onDoubleClick}
      onDragStart={readOnly ? undefined : onDragStart}
      onDragOver={readOnly ? undefined : onDragOver}
      onDragLeave={readOnly ? undefined : onDragLeave}
      onDrop={readOnly ? undefined : onDrop}
      onDragEnd={readOnly ? undefined : onDragEnd}
      title={
        player
          ? `${player.name} (#${slot.shirtNumber}) · ${slot.roleLabel} · OVR ${player.overall} · Energia ${stamina}%${readOnly ? "" : "\nClique para trocar ou arraste para outra posição."}`
          : `Vaga aberta (${slot.roleLabel})`
      }
      className={`group absolute flex -translate-x-1/2 -translate-y-1/2 flex-col items-center rounded-lg px-1 py-0.5 transition-all duration-150 focus:outline-none ${
        isSentOff ? "opacity-55" : ""
      } ${
        readOnly
          ? "cursor-default"
          : isSelected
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
      <div
        className="relative flex items-center justify-center"
        style={{ width: jerseySize + 10, height: jerseySize + 2 }}
      >
        <ClubJerseyGraphic club={club} isGoalkeeper={isGoalkeeper} size={jerseySize} />

        {/* Clean Printed Shirt Number — ZERO background box */}
        <span
          className="pointer-events-none absolute font-mono font-black leading-none tracking-tight"
          style={{
            left: "50%",
            top: "56%",
            transform: "translate(-50%, -50%)",
            fontSize: compact ? 13 : 15,
            color: "#ffffff",
            textShadow: "0 1px 3px rgba(0,0,0,0.96), 0 0 2px rgba(0,0,0,0.95)",
          }}
        >
          {slot.shirtNumber}
        </span>

        {/* Position Fit Dot */}
        {player && !readOnly && (
          <span
            className={`pointer-events-none absolute left-0 top-0.5 h-2 w-2 rounded-full border border-slate-950 shadow ${fitInfo.color}`}
            title={fitInfo.label}
          />
        )}

        {/* Live Goals / Cards Badges */}
        {goalCount > 0 && (
          <span
            className="pointer-events-none absolute -right-1 top-3.5 rounded-full border border-slate-950 bg-emerald-500 px-1 py-px text-[8px] font-black leading-none text-slate-950 shadow"
            title={`${goalCount} gol(s)`}
          >
            ⚽{goalCount > 1 ? goalCount : ""}
          </span>
        )}
        {(hasYellow || isSentOff) && (
          <span
            className={`pointer-events-none absolute -left-0.5 top-4 h-3 w-2 rounded-[1px] border border-slate-950 shadow ${
              isSentOff ? "bg-rose-500" : "bg-amber-400"
            }`}
            title={isSentOff ? "Expulso" : "Cartão amarelo"}
          />
        )}
        {subInMinute !== undefined && (
          <span
            className="pointer-events-none absolute -top-2 left-1/2 -translate-x-1/2 rounded bg-emerald-500 px-1 py-px font-mono text-[7px] font-black leading-none text-slate-950 shadow"
            title={`Entrou aos ${subInMinute}'`}
          >
            ↑{subInMinute}&apos;
          </span>
        )}

        {/* Captain Armband on Sleeve */}
        {isCaptain && (
          <span
            className="pointer-events-none absolute left-0.5 top-[42%] -rotate-12"
            title="Capitão"
          >
            <CaptainArmbandIcon size={compact ? 14 : 16} />
          </span>
        )}

        {/* Free-Kick & Corner Custom Icons */}
        {!readOnly && (isFreeKickTaker || isCornerTaker) && (
          <span className="pointer-events-none absolute -right-0.5 top-0 flex items-center gap-0.5">
            {isFreeKickTaker && (
              <span
                className="flex h-4 w-4 items-center justify-center rounded-full bg-slate-950/75 p-[1px]"
                title="Batedor de falta"
              >
                <FreeKickIcon size={12} />
              </span>
            )}
            {isCornerTaker && (
              <span
                className="flex h-4 w-4 items-center justify-center rounded-full bg-slate-950/75 p-[1px]"
                title="Batedor de escanteio"
              >
                <CornerFlagIcon size={12} />
              </span>
            )}
          </span>
        )}

        {/* Injury / Suspension Icon */}
        {(isInjured || isSuspended) && (
          <span
            className="pointer-events-none absolute -bottom-0.5 -right-0.5 flex h-3.5 min-w-3.5 items-center justify-center rounded-full border border-slate-950 bg-rose-600 px-0.5 text-[8px] font-black text-white shadow"
            title={isInjured ? "Lesionado" : "Suspenso"}
          >
            {isInjured ? "✚" : "S"}
          </span>
        )}
      </div>

      {/* Name + Thin Stamina Bar + POS · OVR (only here!) */}
      <div className="mt-0.5 flex flex-col items-center leading-none">
        <span
          className={`max-w-[88px] truncate rounded bg-slate-950/80 px-1.5 py-[1px] text-center font-bold shadow ${
            compact ? "text-[9px]" : "text-[10px]"
          } ${isSentOff ? "text-rose-400 line-through" : "text-white"}`}
        >
          {player ? getShortPlayerName(player.name) : "Vazio"}
        </span>
        {player && (
          <>
            <div
              className="mt-[1px] h-[2px] w-12 overflow-hidden rounded-full bg-slate-950/80"
              style={{ height: 2, width: 48 }}
            >
              <div
                className={`h-full transition-all duration-200 ${staminaBarClass}`}
                style={{ width: `${Math.max(8, Math.min(100, stamina))}%` }}
              />
            </div>
            <span className="mt-[2px] font-mono text-[8.5px] font-bold text-white drop-shadow-[0_1px_2px_rgba(0,0,0,0.95)]">
              {slot.roleLabel} · OVR {player.overall}
            </span>
          </>
        )}
      </div>
    </button>
  );
}
