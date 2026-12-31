"use client";

import { useMemo, useState } from "react";
import { ArrowLeftRight, CheckCircle2, Play, Shield } from "lucide-react";
import type {
  FormationSlotTemplateDto,
  SquadLineupViewDto,
  SquadPitchSlotDto,
  SquadRolesDto,
} from "@/application/dtos/game-view.dto";
import type { Club } from "@/domain/entities/club";
import type { MatchEvent } from "@/domain/entities/fixture";
import type { Player } from "@/domain/entities/player";
import type {
  Position,
  TacticalFormation,
  TacticalMentality,
} from "@/domain/types/enums";
import {
  ClubJerseyGraphic,
  type LivePlayerPitchStatus,
} from "@/presentation/components/game/player-jersey-token";
import { SquadPitchBoard } from "@/presentation/components/game/squad-pitch-board";

export interface LiveSubRecord {
  readonly playerId: string;
  readonly outPlayerId: string;
  readonly minute: number;
  readonly inName: string;
  readonly outName: string;
}

interface MatchTacticsPanelProps {
  readonly userClub: Club;
  readonly currentDate: string;
  readonly formation: TacticalFormation;
  readonly mentality: TacticalMentality;
  readonly onFormationChange: (f: TacticalFormation) => void;
  readonly onMentalityChange: (m: TacticalMentality) => void;
  readonly onPitchPlayers: readonly Player[];
  readonly benchPlayers: readonly Player[];
  readonly shirtNumbersByPlayerId: Readonly<Record<string, number>>;
  readonly roles: SquadRolesDto;
  readonly formationLayouts?: Readonly<
    Record<TacticalFormation, readonly FormationSlotTemplateDto[]>
  >;
  readonly events: readonly MatchEvent[];
  readonly minute: number;
  readonly subsUsed: readonly LiveSubRecord[];
  readonly maxSubs?: number;
  readonly isHalftime: boolean;
  readonly onSwapPitchSlots: (slotA: number, slotB: number) => void;
  readonly onSubstitute: (outPlayer: Player, inPlayer: Player, slotIndex: number) => void;
  readonly onResume: () => void;
}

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

export function MatchTacticsPanel({
  userClub,
  currentDate,
  formation,
  mentality,
  onFormationChange,
  onMentalityChange,
  onPitchPlayers,
  benchPlayers,
  shirtNumbersByPlayerId,
  roles,
  formationLayouts,
  events,
  minute,
  subsUsed,
  maxSubs = 5,
  isHalftime,
  onSwapPitchSlots,
  onSubstitute,
  onResume,
}: MatchTacticsPanelProps) {
  const [selectedSlotIndex, setSelectedSlotIndex] = useState<number | null>(null);
  const [selectedReserveId, setSelectedReserveId] = useState<string | null>(null);
  const [sectorFilter, setSectorFilter] = useState<SectorFilter>("ALL");

  const subsRemaining = Math.max(0, maxSubs - subsUsed.length);
  const templateSlots = formationLayouts?.[formation] ?? FALLBACK_SLOTS;

  const allPlayersMap = useMemo(() => {
    const map = new Map<string, Player>();
    for (const p of onPitchPlayers) map.set(p.id, p);
    for (const p of benchPlayers) map.set(p.id, p);
    return map;
  }, [onPitchPlayers, benchPlayers]);

  const liveStatusByPlayerId = useMemo(() => {
    const subInMap = new Map(subsUsed.map((s) => [s.playerId, s.minute]));
    const statusMap: Record<string, LivePlayerPitchStatus> = {};

    for (const p of onPitchPlayers) {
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
  }, [onPitchPlayers, events, minute, subsUsed]);

  const liveLineup: SquadLineupViewDto = useMemo(() => {
    const slots: SquadPitchSlotDto[] = templateSlots.map((tpl, idx) => {
      const player = onPitchPlayers[idx] ?? null;
      return {
        index: tpl.index,
        roleLabel: tpl.roleLabel,
        sector: tpl.sector,
        xPercent: tpl.xPercent,
        yPercent: tpl.yPercent,
        playerId: player?.id ?? null,
        shirtNumber:
          (player ? shirtNumbersByPlayerId[player.id] : undefined) ?? tpl.defaultNumber,
        fit: player ? getDisplayFit(player, tpl) : "out_of_position",
      };
    });

    const avg = (list: readonly Player[]) =>
      list.length === 0 ? 0 : Math.round(list.reduce((s, p) => s + p.overall, 0) / list.length);
    const att: Player[] = [];
    const mid: Player[] = [];
    const def: Player[] = [];
    slots.forEach((s, idx) => {
      const p = onPitchPlayers[idx];
      if (!p) return;
      if (s.sector === "ATT") att.push(p);
      else if (s.sector === "MID") mid.push(p);
      else def.push(p);
    });

    return {
      formation,
      slots,
      orderedStarterIds: onPitchPlayers.map((p) => p.id),
      shirtNumbersByPlayerId,
      ratings: {
        overall: avg(onPitchPlayers),
        attack: avg(att),
        midfield: avg(mid),
        defense: avg(def),
      },
      roles,
    };
  }, [formation, templateSlots, onPitchPlayers, shirtNumbersByPlayerId, roles]);

  const effectiveClub: Club = {
    ...userClub,
    tactics: { ...userClub.tactics, formation, mentality },
  };

  const clearSelection = () => {
    setSelectedSlotIndex(null);
    setSelectedReserveId(null);
  };

  const attemptSubstitution = (slotIndex: number, inPlayer: Player) => {
    if (subsRemaining <= 0 || minute >= 90) return;
    const outPlayer = onPitchPlayers[slotIndex];
    if (!outPlayer) return;
    if (liveStatusByPlayerId[outPlayer.id]?.red) return;
    onSubstitute(outPlayer, inPlayer, slotIndex);
    clearSelection();
  };

  const handleSlotClick = (slot: SquadPitchSlotDto) => {
    const clickedPlayer = slot.playerId ? allPlayersMap.get(slot.playerId) : null;
    if (clickedPlayer && liveStatusByPlayerId[clickedPlayer.id]?.red) {
      return;
    }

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
      if (pitchIdx !== targetSlotIndex) {
        onSwapPitchSlots(pitchIdx, targetSlotIndex);
      }
      clearSelection();
      return;
    }
    const benchPlayer = benchPlayers.find((p) => p.id === sourcePlayerId);
    if (benchPlayer) {
      attemptSubstitution(targetSlotIndex, benchPlayer);
    }
  };

  const handleBenchClick = (inPlayer: Player) => {
    if (subsRemaining <= 0 || minute >= 90) return;
    if (selectedSlotIndex !== null) {
      attemptSubstitution(selectedSlotIndex, inPlayer);
      return;
    }
    setSelectedReserveId(selectedReserveId === inPlayer.id ? null : inPlayer.id);
  };

  const filteredBench = benchPlayers.filter((p) => {
    if (sectorFilter === "ALL") return true;
    return getUiSector(p.primaryPosition) === sectorFilter;
  });

  const selectedOutPlayer =
    selectedSlotIndex !== null ? onPitchPlayers[selectedSlotIndex] ?? null : null;

  return (
    <div className="space-y-4 rounded-2xl border border-[var(--accent-primary)]/40 bg-[var(--bg-elevated)]/90 p-4 shadow-xl">
      {/* Header */}
      <div className="flex flex-wrap items-center justify-between gap-2 border-b border-[var(--border-subtle)] pb-3">
        <div>
          <p className="inline-flex items-center gap-1.5 text-xs font-black uppercase tracking-wider text-[var(--accent-primary)]">
            <Shield className="h-4 w-4" />
            {isHalftime ? "Vestiário — Intervalo (45')" : `Prancheta Tática ao Vivo (${minute}')`}
          </p>
          <p className="text-[11px] text-[var(--text-secondary)]">
            Troque posições no campo (grátis) ou arraste/clique um reserva para substituir ({subsUsed.length}/{maxSubs} trocas).
          </p>
        </div>
        <button
          type="button"
          onClick={onResume}
          className="inline-flex items-center gap-1.5 rounded-xl bg-[var(--accent-primary)] px-4 py-2 text-xs font-black text-slate-950 shadow hover:opacity-90"
        >
          <Play className="h-3.5 w-3.5 fill-current" />
          {isHalftime ? "Iniciar 2º Tempo" : "Voltar ao Jogo"}
        </button>
      </div>

      {/* Live Formation & Mentality selectors */}
      <div className="grid gap-3 md:grid-cols-2">
        <div className="space-y-1.5">
          <p className="text-[10px] font-bold uppercase tracking-wider text-[var(--text-secondary)]">
            Esquema Tático
          </p>
          <div className="flex flex-wrap gap-1.5">
            {FORMATIONS.map((f) => (
              <button
                key={f}
                type="button"
                onClick={() => onFormationChange(f)}
                className={`rounded-lg border px-2.5 py-1 text-xs font-bold transition ${
                  formation === f
                    ? "border-[var(--accent-primary)] bg-[var(--accent-primary)] text-slate-950"
                    : "border-[var(--border-subtle)] bg-[var(--bg-surface)] text-[var(--text-secondary)] hover:text-[var(--text-primary)]"
                }`}
              >
                {f}
              </button>
            ))}
          </div>
        </div>

        <div className="space-y-1.5">
          <p className="text-[10px] font-bold uppercase tracking-wider text-[var(--text-secondary)]">
            Postura da Equipe
          </p>
          <div className="flex flex-wrap gap-1.5">
            {MENTALITIES.map((m) => (
              <button
                key={m.id}
                type="button"
                onClick={() => onMentalityChange(m.id)}
                className={`rounded-lg border px-3 py-1 text-xs font-bold transition ${
                  mentality === m.id
                    ? "border-[var(--accent-secondary)] bg-[var(--accent-secondary)] text-slate-950"
                    : "border-[var(--border-subtle)] bg-[var(--bg-surface)] text-[var(--text-secondary)] hover:text-[var(--text-primary)]"
                }`}
              >
                {m.label}
              </button>
            ))}
          </div>
        </div>
      </div>

      {/* Main Tactical Split: FIFA/PES Pitch + Interactive Bench */}
      <div className="grid gap-4 xl:grid-cols-12">
        <div className="xl:col-span-7">
          <SquadPitchBoard
            club={effectiveClub}
            lineup={liveLineup}
            playerById={allPlayersMap}
            currentDate={currentDate}
            selectedSlotIndex={selectedSlotIndex}
            selectedReserveId={selectedReserveId}
            liveStatusByPlayerId={liveStatusByPlayerId}
            compact
            helperHint="Arraste um reserva sobre uma camisa para substituir · Clique em dois titulares para trocar posição."
            onSlotClick={handleSlotClick}
            onSlotDoubleClick={() => undefined}
            onDropIntoSlot={handleDropIntoSlot}
            onClearSelection={clearSelection}
          />
        </div>

        {/* Bench Cards */}
        <div className="flex flex-col overflow-hidden rounded-2xl border border-[var(--border-subtle)] bg-[var(--bg-surface)]/90 shadow">
          <div className="space-y-2 border-b border-[var(--border-subtle)] bg-[var(--bg-elevated)]/60 p-3">
            <div className="flex items-center justify-between gap-2 text-xs font-black">
              <span className="inline-flex items-center gap-1.5 text-[var(--text-primary)]">
                <ArrowLeftRight className="h-3.5 w-3.5 text-emerald-400" />
                Banco de Reservas ({benchPlayers.length})
              </span>
              <span className="rounded-md border border-[var(--border-subtle)] bg-[var(--bg-surface)] px-2 py-0.5 font-mono text-[10px] font-bold text-[var(--accent-primary)]">
                {subsRemaining} troca(s) restante(s)
              </span>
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

            {selectedOutPlayer && subsRemaining > 0 && (
              <p className="rounded-lg border border-amber-400/50 bg-amber-500/15 px-2.5 py-1.5 text-[10px] font-bold text-amber-200">
                Sai: {selectedOutPlayer.name} — clique no reserva que vai entrar!
              </p>
            )}
          </div>

          <div className="max-h-[470px] flex-1 space-y-1.5 overflow-y-auto p-2.5 text-xs">
            {filteredBench.length === 0 ? (
              <p className="rounded-xl border border-dashed border-[var(--border-subtle)] px-3 py-8 text-center text-[11px] text-[var(--text-secondary)]">
                Nenhum reserva disponível nessa posição.
              </p>
            ) : (
              filteredBench.map((p) => {
                const shirtNum = shirtNumbersByPlayerId[p.id] ?? "-";
                const isSelected = selectedReserveId === p.id;
                const isSwapReady = Boolean(selectedOutPlayer) && subsRemaining > 0;
                const disabled = subsRemaining <= 0 || minute >= 90;
                const stamClass =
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
                    className={`flex w-full items-center justify-between gap-2 rounded-xl border px-2.5 py-2 text-left transition ${
                      isSelected
                        ? "border-amber-400 bg-amber-500/20 ring-1 ring-amber-400/50"
                        : isSwapReady
                          ? "border-emerald-400/60 bg-emerald-500/10 hover:border-emerald-400 hover:bg-emerald-500/20"
                          : "border-[var(--border-subtle)] bg-[var(--bg-elevated)]/60 hover:border-emerald-400/70"
                    } disabled:opacity-45`}
                  >
                    <div className="flex min-w-0 items-center gap-2">
                      <div className="relative flex h-9 w-9 shrink-0 items-center justify-center">
                        <ClubJerseyGraphic
                          club={userClub}
                          isGoalkeeper={p.primaryPosition === "GOL"}
                          size={34}
                        />
                        <span className="pointer-events-none absolute left-1/2 top-[54%] -translate-x-1/2 -translate-y-1/2 rounded border border-white/50 bg-slate-950/90 px-1 py-px font-mono text-[8px] font-black leading-none text-white">
                          {shirtNum}
                        </span>
                      </div>

                      <div className="min-w-0">
                        <div className="flex items-center gap-1.5">
                          <span className="rounded bg-[var(--bg-surface)] px-1 py-px font-mono text-[9px] font-bold text-emerald-300">
                            {p.primaryPosition}
                          </span>
                          <span className="truncate font-bold">{p.name}</span>
                        </div>
                        <div className="mt-1 flex items-center gap-1.5 text-[9px] text-[var(--text-secondary)]">
                          <div className="h-1 w-14 overflow-hidden rounded-full bg-[var(--bg-surface)]">
                            <div
                              className={`h-full ${stamClass}`}
                              style={{ width: `${p.stamina}%` }}
                            />
                          </div>
                          <span>Energia {p.stamina}%</span>
                        </div>
                      </div>
                    </div>

                    <div className="flex shrink-0 items-center gap-2">
                      <span className="font-mono text-sm font-black text-emerald-300">
                        {p.overall}
                      </span>
                      {isSwapReady && (
                        <ArrowLeftRight className="h-3.5 w-3.5 text-emerald-400" />
                      )}
                    </div>
                  </button>
                );
              })
            )}
          </div>
        </div>
      </div>

      {/* Completed Subs Summary */}
      {subsUsed.length > 0 && (
        <div className="flex flex-wrap gap-2 border-t border-[var(--border-subtle)] pt-2.5 text-[11px]">
          {subsUsed.map((s) => (
            <span
              key={`${s.outPlayerId}-${s.playerId}`}
              className="inline-flex items-center gap-1 rounded-full bg-indigo-500/20 px-2.5 py-0.5 text-indigo-200"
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
