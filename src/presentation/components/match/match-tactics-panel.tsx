"use client";

import { useEffect, useMemo, useRef, useState } from "react";
import { Banknote, CheckCircle2, MapPin, Play, Users } from "lucide-react";
import type {
  FormationSlotTemplateDto,
  SquadLineupViewDto,
  SquadPitchSlotDto,
  SquadRolesDto,
} from "@/application/dtos/game-view.dto";
import type { Club, CustomPitchSlot } from "@/domain/entities/club";
import type { MatchEvent } from "@/domain/entities/fixture";
import type { Player } from "@/domain/entities/player";
import type {
  AttackFocus,
  MarkingStyle,
  Position,
  TacticalFormation,
  TacticalMentality,
} from "@/domain/types/enums";
import { ClubBadge } from "@/presentation/components/club-badge";
import {
  ClubJerseyGraphic,
  getJerseyNumberColor,
  getShortPlayerName,
  type LivePlayerPitchStatus,
} from "@/presentation/components/game/player-jersey-token";
import { SquadPitchBoard } from "@/presentation/components/game/squad-pitch-board";
import { formatMoney } from "@/presentation/lib/format";
import { deriveCustomFormationLabelFromSlots } from "@/presentation/lib/tactical-zones";

export interface LiveSubRecord {
  readonly playerId: string;
  readonly outPlayerId: string;
  readonly minute: number;
  readonly inName: string;
  readonly outName: string;
}

interface MatchTacticsPanelProps {
  readonly userClub: Club;
  readonly opponentClub: Club;
  readonly homeClub: Club;
  readonly awayClub: Club;
  readonly currentHomeGoals: number;
  readonly currentAwayGoals: number;
  readonly isUserHome: boolean;
  readonly stadiumName: string;
  readonly attendance: number;
  readonly gateRevenue: number;
  readonly homePossession: number;
  readonly homeShots: number;
  readonly awayShots: number;
  readonly homeXg: number;
  readonly awayXg: number;
  readonly currentDate: string;
  readonly formation: TacticalFormation;
  readonly mentality: TacticalMentality;
  readonly markingStyle: MarkingStyle;
  readonly attackFocus: AttackFocus;
  readonly onFormationChange: (f: TacticalFormation) => void;
  readonly onMentalityChange: (m: TacticalMentality) => void;
  readonly onMarkingStyleChange: (mk: MarkingStyle) => void;
  readonly onAttackFocusChange: (af: AttackFocus) => void;
  readonly onPitchPlayers: readonly Player[];
  readonly opponentStarters: readonly Player[];
  readonly benchPlayers: readonly Player[];
  readonly shirtNumbersByPlayerId: Readonly<Record<string, number>>;
  readonly opponentShirtNumbersByPlayerId: Readonly<Record<string, number>>;
  readonly roles: SquadRolesDto;
  readonly opponentRoles: SquadRolesDto;
  readonly formationLayouts?: Readonly<
    Record<TacticalFormation, readonly FormationSlotTemplateDto[]>
  >;
  readonly customSlots?: readonly CustomPitchSlot[];
  readonly formationLabel?: string;
  readonly events: readonly MatchEvent[];
  readonly minute: number;
  readonly subsUsed: readonly LiveSubRecord[];
  readonly maxSubs?: number;
  readonly isHalftime: boolean;
  readonly onSwapPitchSlots: (slotA: number, slotB: number) => void;
  readonly onMoveSlotToZone?: (slotIndex: number, zoneId: string) => void;
  readonly onSubstitute: (outPlayer: Player, inPlayer: Player, slotIndex: number) => void;
  readonly onResume: () => void;
}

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

const STYLE_LABELS: Readonly<Record<TacticalMentality, string>> = {
  balanced: "Equilibrado",
  attacking: "Ataque total",
  defensive: "Contra-ataque",
};

const MARKING_LABELS: Readonly<Record<MarkingStyle, string>> = {
  light: "Leve",
  heavy: "Pesada",
  very_heavy: "Muito pesada",
};

const FOCUS_LABELS: Readonly<Record<AttackFocus, string>> = {
  center: "Pelo meio",
  wings: "Pelas laterais",
};

function getUiSector(pos: Position): "GK" | "DEF" | "MID" | "ATT" {
  if (pos === "GOL") return "GK";
  if (pos === "ZAG" || pos === "LD" || pos === "LE" || pos === "ALA") return "DEF";
  if (pos === "PD" || pos === "PE" || pos === "SA" || pos === "ATA") return "ATT";
  return "MID";
}

function getDisplayFit(
  player: Player,
  slot: FormationSlotTemplateDto,
): SquadPitchSlotDto["fit"] {
  if (
    player.primaryPosition === slot.roleLabel ||
    slot.preferredPositions.includes(player.primaryPosition)
  ) {
    return "natural";
  }
  if (
    player.secondaryPositions.some(
      (sec) => sec === slot.roleLabel || slot.preferredPositions.includes(sec),
    )
  ) {
    return "adapted";
  }
  const pSector = getUiSector(player.primaryPosition);
  if (pSector !== "GK" && slot.sector !== "GK" && pSector === slot.sector) {
    return "adapted";
  }
  return "out_of_position";
}

const FALLBACK_SLOTS: readonly FormationSlotTemplateDto[] = [
  { index: 0, roleLabel: "GOL", preferredPositions: ["GOL"], sector: "GK", xPercent: 50, yPercent: 88, defaultNumber: 1 },
  { index: 1, roleLabel: "LE", preferredPositions: ["LE", "ALA"], sector: "DEF", xPercent: 14, yPercent: 72, defaultNumber: 6 },
  { index: 2, roleLabel: "ZAG", preferredPositions: ["ZAG"], sector: "DEF", xPercent: 38, yPercent: 74, defaultNumber: 3 },
  { index: 3, roleLabel: "ZAG", preferredPositions: ["ZAG"], sector: "DEF", xPercent: 62, yPercent: 74, defaultNumber: 4 },
  { index: 4, roleLabel: "LD", preferredPositions: ["LD", "ALA"], sector: "DEF", xPercent: 86, yPercent: 72, defaultNumber: 2 },
  { index: 5, roleLabel: "VOL", preferredPositions: ["VOL", "MC"], sector: "MID", xPercent: 50, yPercent: 55, defaultNumber: 5 },
  { index: 6, roleLabel: "MC", preferredPositions: ["MC", "MEI", "VOL"], sector: "MID", xPercent: 29, yPercent: 46, defaultNumber: 8 },
  { index: 7, roleLabel: "MEI", preferredPositions: ["MEI", "MC"], sector: "MID", xPercent: 71, yPercent: 46, defaultNumber: 10 },
  { index: 8, roleLabel: "PE", preferredPositions: ["PE", "ME", "SA"], sector: "ATT", xPercent: 18, yPercent: 24, defaultNumber: 11 },
  { index: 9, roleLabel: "ATA", preferredPositions: ["ATA", "SA"], sector: "ATT", xPercent: 50, yPercent: 17, defaultNumber: 9 },
  { index: 10, roleLabel: "PD", preferredPositions: ["PD", "MD", "SA"], sector: "ATT", xPercent: 82, yPercent: 24, defaultNumber: 7 },
];

function buildLiveStatusMap(
  players: readonly Player[],
  events: readonly MatchEvent[],
  minute: number,
  subsUsed: readonly LiveSubRecord[],
): Record<string, LivePlayerPitchStatus> {
  const subInMap = new Map(subsUsed.map((s) => [s.playerId, s.minute]));
  const statusMap: Record<string, LivePlayerPitchStatus> = {};

  for (const p of players) {
    let yellow = false;
    let red = false;
    let injured = false;
    let goals = 0;
    for (const ev of events) {
      if (ev.minute > minute || ev.playerId !== p.id) continue;
      if (ev.type === "yellow_card") yellow = true;
      else if (ev.type === "red_card") red = true;
      else if (ev.type === "injury") injured = true;
      else if (ev.type === "goal") goals += 1;
    }
    const subInMinute = subInMap.get(p.id);
    const elapsed = subInMinute !== undefined ? Math.max(0, minute - subInMinute) : minute;
    const drain = Math.round((elapsed / 90) * 34);
    statusMap[p.id] = {
      liveStamina: Math.max(18, Math.min(100, p.stamina - drain)),
      yellow,
      red,
      injured,
      goals,
      subInMinute,
    };
  }
  return statusMap;
}

function buildLineupDto(
  formation: TacticalFormation,
  templateSlots: readonly FormationSlotTemplateDto[],
  players: readonly Player[],
  shirtNumbers: Readonly<Record<string, number>>,
  roles: SquadRolesDto,
  options?: { readonly isCustomFormation?: boolean; readonly formationLabel?: string },
): SquadLineupViewDto {
  const slots: SquadPitchSlotDto[] = templateSlots.map((tpl, idx) => {
    const player = players[idx] ?? null;
    return {
      index: tpl.index,
      roleLabel: tpl.roleLabel,
      sector: tpl.sector,
      xPercent: tpl.xPercent,
      yPercent: tpl.yPercent,
      playerId: player?.id ?? null,
      shirtNumber: (player ? shirtNumbers[player.id] : undefined) ?? tpl.defaultNumber,
      fit: player ? getDisplayFit(player, tpl) : "out_of_position",
    };
  });

  const avg = (list: readonly Player[]) =>
    list.length === 0 ? 0 : Math.round(list.reduce((s, p) => s + p.overall, 0) / list.length);
  const att: Player[] = [];
  const mid: Player[] = [];
  const def: Player[] = [];
  slots.forEach((s, idx) => {
    const p = players[idx];
    if (!p) return;
    if (s.sector === "ATT") att.push(p);
    else if (s.sector === "MID") mid.push(p);
    else def.push(p);
  });

  return {
    formation,
    formationLabel: options?.formationLabel,
    isCustomFormation: options?.isCustomFormation,
    slots,
    orderedStarterIds: players.map((p) => p.id),
    shirtNumbersByPlayerId: shirtNumbers,
    ratings: {
      overall: avg(players),
      attack: avg(att),
      midfield: avg(mid),
      defense: avg(def),
    },
    roles,
  };
}

export function MatchTacticsPanel({
  userClub,
  opponentClub,
  homeClub,
  awayClub,
  currentHomeGoals,
  currentAwayGoals,
  isUserHome,
  stadiumName,
  attendance,
  gateRevenue,
  homePossession,
  homeShots,
  awayShots,
  homeXg,
  awayXg,
  currentDate,
  formation,
  mentality,
  markingStyle,
  attackFocus,
  onFormationChange,
  onMentalityChange,
  onMarkingStyleChange,
  onAttackFocusChange,
  onPitchPlayers,
  opponentStarters,
  benchPlayers,
  shirtNumbersByPlayerId,
  opponentShirtNumbersByPlayerId,
  roles,
  opponentRoles,
  formationLayouts,
  customSlots,
  formationLabel,
  events,
  minute,
  subsUsed,
  maxSubs = 5,
  isHalftime,
  onSwapPitchSlots,
  onMoveSlotToZone,
  onSubstitute,
  onResume,
}: MatchTacticsPanelProps) {
  const [selectedSlotIndex, setSelectedSlotIndex] = useState<number | null>(null);
  const [selectedReserveId, setSelectedReserveId] = useState<string | null>(null);
  const feedScrollRef = useRef<HTMLDivElement | null>(null);

  const subsRemaining = Math.max(0, maxSubs - subsUsed.length);
  const isCustomFormation = Boolean(customSlots && customSlots.length === 11);
  const userTemplate = useMemo<readonly FormationSlotTemplateDto[]>(() => {
    if (customSlots && customSlots.length === 11) {
      return [...customSlots]
        .sort((a, b) => a.index - b.index)
        .map((cs) => ({
          index: cs.index,
          roleLabel: cs.roleLabel,
          preferredPositions: [cs.roleLabel],
          sector: cs.sector,
          xPercent: cs.xPercent,
          yPercent: cs.yPercent,
          defaultNumber: cs.defaultNumber || cs.index + 1,
        }));
    }
    return formationLayouts?.[formation] ?? FALLBACK_SLOTS;
  }, [customSlots, formationLayouts, formation]);
  const oppTemplate = formationLayouts?.[opponentClub.tactics.formation] ?? FALLBACK_SLOTS;
  const resolvedFormationLabel =
    formationLabel ??
    (customSlots && customSlots.length === 11
      ? `${deriveCustomFormationLabelFromSlots(customSlots)} (Personalizada)`
      : formation);

  const userPlayersMap = useMemo(() => {
    const map = new Map<string, Player>();
    for (const p of onPitchPlayers) map.set(p.id, p);
    for (const p of benchPlayers) map.set(p.id, p);
    return map;
  }, [onPitchPlayers, benchPlayers]);

  const oppPlayersMap = useMemo(
    () => new Map(opponentStarters.map((p) => [p.id, p])),
    [opponentStarters],
  );

  const userStatusMap = useMemo(
    () => buildLiveStatusMap(onPitchPlayers, events, minute, subsUsed),
    [onPitchPlayers, events, minute, subsUsed],
  );

  const oppStatusMap = useMemo(
    () => buildLiveStatusMap(opponentStarters, events, minute, []),
    [opponentStarters, events, minute],
  );

  const userLineup = useMemo(
    () =>
      buildLineupDto(
        formation,
        userTemplate,
        onPitchPlayers,
        shirtNumbersByPlayerId,
        roles,
        {
          isCustomFormation,
          formationLabel: resolvedFormationLabel,
        },
      ),
    [
      formation,
      userTemplate,
      onPitchPlayers,
      shirtNumbersByPlayerId,
      roles,
      isCustomFormation,
      resolvedFormationLabel,
    ],
  );

  const oppLineup = useMemo(
    () =>
      buildLineupDto(
        opponentClub.tactics.formation,
        oppTemplate,
        opponentStarters,
        opponentShirtNumbersByPlayerId,
        opponentRoles,
      ),
    [
      opponentClub.tactics.formation,
      oppTemplate,
      opponentStarters,
      opponentShirtNumbersByPlayerId,
      opponentRoles,
    ],
  );

  const effectiveUserClub: Club = {
    ...userClub,
    tactics: {
      ...userClub.tactics,
      formation,
      mentality,
      markingStyle,
      attackFocus,
      customSlots: isCustomFormation ? customSlots : undefined,
    },
  };

  const chronologicalFeed = useMemo(
    () =>
      events
        .filter((ev) => ev.minute <= minute && ev.type !== "weather_note")
        .sort((a, b) => a.minute - b.minute),
    [events, minute],
  );

  useEffect(() => {
    const el = feedScrollRef.current;
    if (!el) return;
    el.scrollTop = el.scrollHeight;
  }, [chronologicalFeed.length]);

  const homeCards = events.filter(
    (e) =>
      e.minute <= minute &&
      e.clubId === homeClub.id &&
      (e.type === "yellow_card" || e.type === "red_card"),
  ).length;
  const awayCards = events.filter(
    (e) =>
      e.minute <= minute &&
      e.clubId === awayClub.id &&
      (e.type === "yellow_card" || e.type === "red_card"),
  ).length;

  const clearSelection = () => {
    setSelectedSlotIndex(null);
    setSelectedReserveId(null);
  };

  const attemptSubstitution = (slotIndex: number, inPlayer: Player) => {
    if (subsRemaining <= 0 || minute >= 90) return;
    const outPlayer = onPitchPlayers[slotIndex];
    if (!outPlayer || userStatusMap[outPlayer.id]?.red) return;
    onSubstitute(outPlayer, inPlayer, slotIndex);
    clearSelection();
  };

  const handleSlotClick = (slot: SquadPitchSlotDto) => {
    const clicked = slot.playerId ? userPlayersMap.get(slot.playerId) : null;
    if (clicked && userStatusMap[clicked.id]?.red) return;

    if (selectedReserveId) {
      const reserve = benchPlayers.find((p) => p.id === selectedReserveId);
      if (reserve) attemptSubstitution(slot.index, reserve);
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
    onSwapPitchSlots(selectedSlotIndex, slot.index);
    setSelectedSlotIndex(null);
  };

  const handleDropIntoSlot = (targetSlotIndex: number, sourcePlayerId: string) => {
    const pitchIdx = onPitchPlayers.findIndex((p) => p.id === sourcePlayerId);
    if (pitchIdx !== -1) {
      if (pitchIdx !== targetSlotIndex) onSwapPitchSlots(pitchIdx, targetSlotIndex);
      clearSelection();
      return;
    }
    const benchPlayer = benchPlayers.find((p) => p.id === sourcePlayerId);
    if (benchPlayer) attemptSubstitution(targetSlotIndex, benchPlayer);
  };

  const handleBenchClick = (inPlayer: Player) => {
    if (subsRemaining <= 0 || minute >= 90) return;
    if (selectedSlotIndex !== null) {
      attemptSubstitution(selectedSlotIndex, inPlayer);
      return;
    }
    setSelectedReserveId(selectedReserveId === inPlayer.id ? null : inPlayer.id);
  };

  const selectedOutPlayer =
    selectedSlotIndex !== null ? onPitchPlayers[selectedSlotIndex] ?? null : null;

  return (
    <div className="space-y-3 rounded-2xl border border-[var(--accent-primary)]/40 bg-[#0d1f2d] p-3.5 text-white shadow-2xl">
      {/* Header matching Image 2: VISÃO TÁTICA E SUBSTITUIÇÕES */}
      <div className="flex flex-wrap items-center justify-between gap-2 border-b border-white/10 pb-2">
        <h2 className="text-sm font-black uppercase tracking-wider text-white">
          Visão Tática e Substituições
        </h2>
        <span className="text-[11px] text-slate-300">
          {selectedOutPlayer
            ? `Sai: ${selectedOutPlayer.name} — clique no reserva à esquerda ou em uma zona livre do campo!`
            : selectedReserveId
              ? "Clique em uma camisa no seu campo para substituir."
              : "Clique ou arraste um titular para qualquer zona livre · Clique em 2 titulares para trocar · Reserva + Titular substitui."}
        </span>
      </div>

      {/* Exact Image 2 5-Column Layout: Bench | User Pitch | Center Match Hub | Opp Pitch | Opp Tactics */}
      <div className="grid gap-3 lg:grid-cols-[145px_minmax(225px,1fr)_185px_minmax(225px,1fr)_140px] xl:grid-cols-[170px_minmax(275px,1fr)_220px_minmax(275px,1fr)_165px]">
        {/* Col 1: 2-col Bench Jersey Grid */}
        <div className="flex flex-col overflow-hidden rounded-xl border border-white/10 bg-slate-950/65 p-2">
          <p className="mb-1.5 text-center text-[10px] font-black uppercase tracking-wider text-slate-300">
            Banco ({benchPlayers.length})
          </p>
          <div className="grid max-h-[455px] grid-cols-2 gap-1.5 overflow-y-auto pr-0.5">
            {benchPlayers.map((p) => {
              const shirtNum = shirtNumbersByPlayerId[p.id] ?? "-";
              const isSelected = selectedReserveId === p.id;
              const isSwapReady = Boolean(selectedOutPlayer) && subsRemaining > 0;
              const disabled = subsRemaining <= 0 || minute >= 90;
              const isGk = p.primaryPosition === "GOL";
              const numberInk = getJerseyNumberColor(userClub, isGk);
              const stamBar =
                p.stamina >= 68
                  ? "bg-emerald-400"
                  : p.stamina >= 45
                    ? "bg-amber-400"
                    : "bg-rose-400";

              return (
                <button
                  key={p.id}
                  type="button"
                  draggable={!disabled}
                  disabled={disabled}
                  onDragStart={(e) => {
                    e.dataTransfer.setData("text/plain", p.id);
                    e.dataTransfer.effectAllowed = "move";
                  }}
                  onClick={() => handleBenchClick(p)}
                  title={`${p.name} (#${shirtNum}) · ${p.primaryPosition} · OVR ${p.overall} · E:${p.stamina}%`}
                  className={`flex flex-col items-center rounded-lg px-1 py-1.5 text-center transition ${
                    isSelected
                      ? "bg-amber-500/20 ring-1 ring-inset ring-amber-400"
                      : isSwapReady
                        ? "bg-emerald-500/15 ring-1 ring-inset ring-emerald-400/60 hover:ring-emerald-300"
                        : "bg-slate-900/40 hover:bg-slate-900/80 hover:ring-1 hover:ring-inset hover:ring-white/25"
                  } disabled:opacity-40`}
                >
                  <div className="relative flex h-10 w-10 items-center justify-center">
                    <ClubJerseyGraphic club={userClub} isGoalkeeper={isGk} size={40} />
                    <span
                      className="pointer-events-none absolute font-mono font-black leading-none tracking-tight"
                      style={{
                        left: "50%",
                        top: "56%",
                        transform: "translate(-50%, -50%)",
                        fontSize: 11,
                        color: numberInk.color,
                        textShadow: numberInk.textShadow,
                      }}
                    >
                      {shirtNum}
                    </span>
                  </div>
                  <span className="mt-0.5 w-full truncate text-[9px] font-bold leading-tight text-white">
                    {getShortPlayerName(p.name)}
                  </span>
                  <div
                    className="mt-[1px] h-[2px] w-10 overflow-hidden rounded-full bg-slate-800"
                    style={{ height: 2, width: 40 }}
                  >
                    <div
                      className={`h-full ${stamBar}`}
                      style={{ width: `${Math.max(8, Math.min(100, p.stamina))}%` }}
                    />
                  </div>
                  <span className="mt-[1px] font-mono text-[8px] font-bold text-slate-300">
                    {p.primaryPosition} · OVR {p.overall}
                  </span>
                </button>
              );
            })}
          </div>
        </div>

        {/* Col 2: YOUR Pitch */}
        <SquadPitchBoard
          club={effectiveUserClub}
          lineup={userLineup}
          playerById={userPlayersMap}
          currentDate={currentDate}
          selectedSlotIndex={selectedSlotIndex}
          selectedReserveId={selectedReserveId}
          liveStatusByPlayerId={userStatusMap}
          compact
          hideHeader
          hideFooter
          footerFormationLabel
          onSlotClick={handleSlotClick}
          onSlotDoubleClick={() => undefined}
          onDropIntoSlot={handleDropIntoSlot}
          onMoveSlotToZone={
            onMoveSlotToZone
              ? (slotIdx, zoneId) => {
                  onMoveSlotToZone(slotIdx, zoneId);
                  clearSelection();
                }
              : undefined
          }
          onClearSelection={clearSelection}
        />

        {/* Col 3: Center Match Hub (Score + Stadium/Revenue + Events + Stats) */}
        <div className="flex flex-col justify-between gap-2.5 rounded-xl border border-white/10 bg-slate-950/75 p-3">
          {/* Scoreboard */}
          <div className="space-y-2 border-b border-white/10 pb-2.5 text-center">
            <div className="flex items-center justify-center gap-2.5">
              <ClubBadge
                assetKey={homeClub.assetKey}
                name={homeClub.name}
                primaryColor={homeClub.primaryColor}
                secondaryColor={homeClub.secondaryColor}
                size={34}
              />
              <span className="rounded-lg border border-white/15 bg-black px-3 py-1 font-mono text-xl font-black tracking-wider text-amber-400">
                {currentHomeGoals} x {currentAwayGoals}
              </span>
              <ClubBadge
                assetKey={awayClub.assetKey}
                name={awayClub.name}
                primaryColor={awayClub.primaryColor}
                secondaryColor={awayClub.secondaryColor}
                size={34}
              />
            </div>

            <p className="font-mono text-sm font-black text-emerald-400">
              {isHalftime ? "INTERVALO · 45'" : `${minute}'`}
            </p>

            <div className="space-y-1 text-[10px] text-slate-300">
              <p className="inline-flex items-center justify-center gap-1 truncate">
                <MapPin className="h-3 w-3 shrink-0 text-sky-400" />
                {stadiumName || "Estádio"}
              </p>
              <div className="flex items-center justify-center gap-3 font-mono font-bold text-slate-200">
                <span className="inline-flex items-center gap-1">
                  <Users className="h-3 w-3 text-slate-400" />
                  {attendance.toLocaleString("pt-BR")}
                </span>
                <span className="inline-flex items-center gap-1 text-emerald-300">
                  <Banknote className="h-3 w-3" />
                  {formatMoney(gateRevenue)}
                </span>
              </div>
            </div>
          </div>

          {/* Live Event Feed (Fixed Height, Chronological — oldest top, newest bottom) */}
          <div
            ref={feedScrollRef}
            className="h-[190px] shrink-0 overflow-y-auto pr-1 text-[10px]"
          >
            {chronologicalFeed.length === 0 ? (
              <div className="flex h-full items-center justify-center">
                <p className="text-center text-slate-400">Sem lances importantes ainda.</p>
              </div>
            ) : (
              <ul className="space-y-1.5">
                {chronologicalFeed.map((ev, idx) => (
                  <li
                    key={`${ev.minute}-${ev.type}-${idx}`}
                    className={`rounded px-2 py-1 leading-snug ${
                      ev.type === "goal"
                        ? "bg-emerald-500/20 font-bold text-emerald-200"
                        : ev.type === "red_card" || ev.type === "var_goal_disallowed"
                          ? "bg-rose-500/20 text-rose-200"
                          : ev.type === "yellow_card" || ev.type === "var_penalty_awarded"
                            ? "bg-amber-500/20 text-amber-200"
                            : "bg-slate-900/70 text-slate-200"
                    }`}
                  >
                    <span className="mr-1 font-mono font-black text-slate-400">
                      {ev.minute}&apos;
                    </span>
                    {ev.description}
                  </li>
                ))}
              </ul>
            )}
          </div>

          {/* Centered Stats Table (exact Image 2!) */}
          <div className="space-y-1 border-t border-white/10 pt-2 text-[11px]">
            {[
              { label: "posse de bola", h: `${homePossession}%`, a: `${100 - homePossession}%` },
              { label: "finalizações", h: String(homeShots), a: String(awayShots) },
              { label: "xG esperado", h: homeXg.toFixed(1), a: awayXg.toFixed(1) },
              { label: "cartões", h: String(homeCards), a: String(awayCards) },
            ].map((row) => (
              <div
                key={row.label}
                className="grid grid-cols-[1fr_auto_1fr] items-center gap-2 font-mono"
              >
                <span className="text-right font-black text-white">{row.h}</span>
                <span className="text-center font-sans text-[10px] text-slate-400">
                  {row.label}
                </span>
                <span className="text-left font-black text-white">{row.a}</span>
              </div>
            ))}
          </div>
        </div>

        {/* Col 4: OPPONENT Pitch (Read-Only!) */}
        <SquadPitchBoard
          club={opponentClub}
          lineup={oppLineup}
          playerById={oppPlayersMap}
          currentDate={currentDate}
          selectedSlotIndex={null}
          selectedReserveId={null}
          liveStatusByPlayerId={oppStatusMap}
          compact
          readOnly
          hideHeader
          hideFooter
          footerFormationLabel
          onSlotClick={() => undefined}
          onSlotDoubleClick={() => undefined}
          onDropIntoSlot={() => undefined}
          onClearSelection={() => undefined}
        />

        {/* Col 5: Tática adversária + compact Sua Formação */}
        <div className="flex flex-col justify-between gap-3 rounded-xl border border-white/10 bg-slate-950/65 p-2.5 text-xs">
          <div className="space-y-2.5">
            <h3 className="border-b border-white/10 pb-1 text-center text-[11px] font-black uppercase tracking-wider text-slate-200">
              Tática adversária
            </h3>
            <div className="space-y-2 text-[11px]">
              <div>
                <p className="text-[10px] text-slate-400">Formação</p>
                <p className="font-mono font-black text-amber-300">
                  {opponentClub.tactics.formation}
                </p>
              </div>
              <div>
                <p className="text-[10px] text-slate-400">Estilo de jogo</p>
                <p className="font-bold text-amber-300">
                  {STYLE_LABELS[opponentClub.tactics.mentality]}
                </p>
              </div>
              <div>
                <p className="text-[10px] text-slate-400">Marcação</p>
                <p className="font-bold text-amber-300">
                  {MARKING_LABELS[opponentClub.tactics.markingStyle ?? "heavy"]}
                </p>
              </div>
              <div>
                <p className="text-[10px] text-slate-400">Concentrar ataques</p>
                <p className="font-bold text-amber-300">
                  {FOCUS_LABELS[opponentClub.tactics.attackFocus ?? "center"]}
                </p>
              </div>
            </div>
          </div>

          <div className="space-y-1.5 border-t border-white/10 pt-2">
            <p className="text-center text-[10px] font-black uppercase tracking-wider text-slate-300">
              Sua formação
            </p>
            {isCustomFormation && (
              <div className="rounded border border-emerald-400/50 bg-emerald-500/20 px-1.5 py-1 text-center font-mono text-[10px] font-black text-emerald-200">
                {resolvedFormationLabel}
              </div>
            )}
            <div className="grid grid-cols-2 gap-1">
              {FORMATIONS.map((f) => (
                <button
                  key={f}
                  type="button"
                  onClick={() => onFormationChange(f)}
                  className={`rounded border py-1 font-mono text-[10px] font-black transition ${
                    !isCustomFormation && formation === f
                      ? "border-sky-400 bg-sky-400 text-slate-950"
                      : "border-white/15 bg-slate-900 text-slate-200 hover:border-sky-400/60"
                  }`}
                >
                  {f}
                </button>
              ))}
            </div>
          </div>
        </div>
      </div>

      {/* Bottom Tactical Bar (exact Image 2!) */}
      <div className="grid gap-3 border-t border-white/10 pt-2.5 lg:grid-cols-[170px_1fr_175px] lg:items-center">
        <div className="text-xs font-bold text-slate-200">
          Substituições restantes:{" "}
          <span className="font-mono text-sm font-black text-amber-300">{subsRemaining}</span>
          <p className="text-[10px] font-normal text-slate-400">
            {isUserHome ? "Mandante" : "Visitante"} · {userClub.name}
          </p>
        </div>

        <div className="grid gap-2 sm:grid-cols-3">
          <div>
            <p className="mb-1 text-[10px] font-bold text-slate-300">Estilo de jogo</p>
            <div className="grid grid-cols-3 gap-1">
              {PLAYING_STYLES.map((st) => (
                <button
                  key={st.id}
                  type="button"
                  onClick={() => onMentalityChange(st.id)}
                  className={`rounded border px-1.5 py-1.5 text-[10px] font-bold leading-tight transition ${
                    mentality === st.id
                      ? "border-sky-400 bg-sky-400 text-slate-950"
                      : "border-white/15 bg-slate-900 text-slate-300 hover:text-white"
                  }`}
                >
                  {st.label}
                </button>
              ))}
            </div>
          </div>

          <div>
            <p className="mb-1 text-[10px] font-bold text-slate-300">Marcação</p>
            <div className="grid grid-cols-3 gap-1">
              {MARKING_OPTIONS.map((mk) => (
                <button
                  key={mk.id}
                  type="button"
                  onClick={() => onMarkingStyleChange(mk.id)}
                  className={`rounded border px-1.5 py-1.5 text-[10px] font-bold leading-tight transition ${
                    markingStyle === mk.id
                      ? "border-sky-400 bg-sky-400 text-slate-950"
                      : "border-white/15 bg-slate-900 text-slate-300 hover:text-white"
                  }`}
                >
                  {mk.label}
                </button>
              ))}
            </div>
          </div>

          <div>
            <p className="mb-1 text-[10px] font-bold text-slate-300">Concentrar ataques</p>
            <div className="grid grid-cols-2 gap-1">
              {ATTACK_FOCUS_OPTIONS.map((af) => (
                <button
                  key={af.id}
                  type="button"
                  onClick={() => onAttackFocusChange(af.id)}
                  className={`rounded border px-1.5 py-1.5 text-[10px] font-bold leading-tight transition ${
                    attackFocus === af.id
                      ? "border-sky-400 bg-sky-400 text-slate-950"
                      : "border-white/15 bg-slate-900 text-slate-300 hover:text-white"
                  }`}
                >
                  {af.label}
                </button>
              ))}
            </div>
          </div>
        </div>

        <button
          type="button"
          onClick={onResume}
          className="inline-flex items-center justify-center gap-1.5 rounded-xl bg-white px-4 py-2.5 text-xs font-black text-slate-950 shadow-lg transition hover:bg-slate-200"
        >
          <Play className="h-3.5 w-3.5 fill-current" />
          {isHalftime ? "Iniciar 2º tempo" : "Voltar ao jogo"}
        </button>
      </div>

      {/* Completed Subs Summary */}
      {subsUsed.length > 0 && (
        <div className="flex flex-wrap gap-1.5 border-t border-white/10 pt-2 text-[10px]">
          {subsUsed.map((s) => (
            <span
              key={`${s.outPlayerId}-${s.playerId}`}
              className="inline-flex items-center gap-1 rounded-full bg-indigo-500/20 px-2 py-0.5 text-indigo-200"
            >
              <CheckCircle2 className="h-3 w-3 text-emerald-400" />
              {s.minute}&apos;: <span className="text-rose-300 line-through">{s.outName}</span> ⇄{" "}
              <strong className="text-emerald-300">{s.inName}</strong>
            </span>
          ))}
        </div>
      )}
    </div>
  );
}
