"use client";

import { useState } from "react";
import { Calculator } from "lucide-react";
import type { SquadLineupViewDto, SquadPitchSlotDto } from "@/application/dtos/game-view.dto";
import type { Club, TrainingFocus } from "@/domain/entities/club";
import type { Player } from "@/domain/entities/player";
import { ALL_POSITIONS, type Position, type TacticalFormation } from "@/domain/types/enums";
import { SquadPitchBoard } from "@/presentation/components/game/squad-pitch-board";
import { runQaScenarioApi } from "@/presentation/lib/qa-api-client";
import { VISUAL_PITCH_ZONES } from "@/presentation/lib/tactical-zones";

const INITIAL_SLOTS: readonly SquadPitchSlotDto[] = [
  { index: 0, roleLabel: "GOL", sector: "GK", xPercent: 50, yPercent: 90, playerId: "p0", fit: "natural", shirtNumber: 1 },
  { index: 1, roleLabel: "LD", sector: "DEF", xPercent: 84, yPercent: 74, playerId: "p1", fit: "natural", shirtNumber: 2 },
  { index: 2, roleLabel: "ZAG", sector: "DEF", xPercent: 34, yPercent: 76, playerId: "p2", fit: "natural", shirtNumber: 3 },
  { index: 3, roleLabel: "ZAG", sector: "DEF", xPercent: 66, yPercent: 76, playerId: "p3", fit: "natural", shirtNumber: 4 },
  { index: 4, roleLabel: "LE", sector: "DEF", xPercent: 16, yPercent: 74, playerId: "p4", fit: "natural", shirtNumber: 6 },
  { index: 5, roleLabel: "VOL", sector: "MID", xPercent: 50, yPercent: 58, playerId: "p5", fit: "natural", shirtNumber: 5 },
  { index: 6, roleLabel: "MC", sector: "MID", xPercent: 32, yPercent: 46, playerId: "p6", fit: "natural", shirtNumber: 8 },
  { index: 7, roleLabel: "MEI", sector: "MID", xPercent: 50, yPercent: 34, playerId: "p7", fit: "natural", shirtNumber: 10 },
  { index: 8, roleLabel: "PD", sector: "ATT", xPercent: 82, yPercent: 22, playerId: "p8", fit: "natural", shirtNumber: 7 },
  { index: 9, roleLabel: "PE", sector: "ATT", xPercent: 18, yPercent: 22, playerId: "p9", fit: "natural", shirtNumber: 11 },
  { index: 10, roleLabel: "ATA", sector: "ATT", xPercent: 50, yPercent: 14, playerId: "p10", fit: "natural", shirtNumber: 9 },
];

const MOCK_CLUB: Club = {
  id: "qa-tac",
  regionId: "qa-bra",
  leagueId: null,
  stateCode: "SP",
  slug: "juventus-sp",
  assetKey: "juventussp_bra",
  name: "Juventus-SP",
  primaryColor: "#6d1b3b",
  secondaryColor: "#ffffff",
  stadiumName: "Rua Javari",
  stadiumCapacity: 8000,
  stadiumNamingRights: null,
  pitchCondition: 92,
  coachName: "Treinador QA",
  reputation: 70,
  youthLevel: 70,
  cohesion: 76,
  finances: { balance: 10_000_000, totalDebt: 0, monthlyWageBill: 300_000, missedPayments: 0, transferbanUntil: null, ffpPointsDeducted: 0 },
  tactics: { formation: "4-3-3", mentality: "balanced", starterIds: [], captainId: "p7", freeKickTakerId: "p7", cornerTakerId: "p8" },
};

const EMPTY_STATS = { appearances: 0, minutesPlayed: 0, goals: 0, assists: 0, yellowCards: 0, redCards: 0, cleanSheets: 0, goalsConceded: 0, ratingSum: 0, ratingCount: 0, bestGoalScore: 0 };

const MOCK_PLAYERS: readonly Player[] = INITIAL_SLOTS.map((s) => ({
  id: s.playerId!,
  clubId: "qa-tac",
  name: `Jogador ${s.roleLabel} ${s.shirtNumber}`,
  age: 24,
  nationalityCode: "BRA",
  primaryPosition: s.roleLabel,
  secondaryPositions: [],
  preferredFoot: "right",
  attributes: { kind: "outfield", pace: 78, shooting: 76, passing: 77, dribbling: 76, defending: 62, physical: 74 },
  overall: 74 + (s.index % 7),
  potential: 84,
  playStyles: s.index === 7 ? ["leader", "dead_ball"] : [],
  marketValue: 2_000_000,
  wage: 45_000,
  contractEndDate: "2029-12-31",
  releaseClauseDomestic: null,
  releaseClauseInternational: null,
  morale: 82,
  stamina: 95,
  injuredUntil: null,
  suspendedMatches: 0,
  isYouth: false,
  isStarter: true,
  seasonsAtClub: 2,
  seasonStats: EMPTY_STATS,
  loanFromClubId: null,
}));

export function TacticsQaScreen() {
  const [slots, setSlots] = useState<readonly SquadPitchSlotDto[]>(INITIAL_SLOTS);
  const [selectedSlot, setSelectedSlot] = useState<number | null>(null);
  const [position, setPosition] = useState<Position>("ATA");
  const [slotPosition, setSlotPosition] = useState<Position>("ATA");
  const [formation, setFormation] = useState<TacticalFormation>("4-3-3");
  const [pace, setPace] = useState(84);
  const [shooting, setShooting] = useState(85);
  const [passing, setPassing] = useState(74);
  const [dribbling, setDribbling] = useState(82);
  const [defending, setDefending] = useState(38);
  const [physical, setPhysical] = useState(76);
  const [trainingFocus, setTrainingFocus] = useState<TrainingFocus>("primary");
  const [simulateRetirement, setSimulateRetirement] = useState(true);
  const [result, setResult] = useState<Record<string, unknown> | null>(null);
  const [summary, setSummary] = useState("");

  const playerById = new Map(MOCK_PLAYERS.map((p) => [p.id, p]));
  const lineup: SquadLineupViewDto = {
    formation,
    formationLabel: "Custom QA",
    isCustomFormation: true,
    slots,
    orderedStarterIds: slots.map((s) => s.playerId!).filter(Boolean),
    shirtNumbersByPlayerId: Object.fromEntries(slots.map((s) => [s.playerId!, s.shirtNumber])),
    ratings: { overall: 77, attack: 79, midfield: 77, defense: 75 },
    roles: { captainId: "p7", freeKickTakerId: "p7", cornerTakerId: "p8" },
  };

  const moveSlot = (slotIndex: number, zoneId: string) => {
    const z = VISUAL_PITCH_ZONES.find((vz) => vz.zoneId === zoneId);
    if (!z) return;
    setSlots((prev) =>
      prev.map((s) =>
        s.index === slotIndex ? { ...s, xPercent: z.xPercent, yPercent: z.yPercent, roleLabel: z.roleLabel } : s,
      ),
    );
    setSelectedSlot(null);
  };

  const audit = async () => {
    const res = await runQaScenarioApi({
      scenario: "tactics_audit",
      position,
      slotPosition,
      formation,
      pace,
      shooting,
      passing,
      dribbling,
      defending,
      physical,
      trainingFocus,
      simulateRetirement,
    });
    setSummary(res.summary);
    setResult(res.data);
  };

  return (
    <div className="grid grid-cols-1 gap-5 lg:grid-cols-2">
      <section className="rounded-2xl border border-[var(--border-subtle)] bg-[var(--bg-surface)] p-4">
        <h2 className="mb-2 text-sm font-black uppercase tracking-wider text-[var(--accent-primary)]">
          1. Campo Livre (27 Zonas + Camisa Real)
        </h2>
        <SquadPitchBoard
          club={MOCK_CLUB}
          lineup={lineup}
          playerById={playerById}
          currentDate="2027-02-01"
          selectedSlotIndex={selectedSlot}
          selectedReserveId={null}
          helperHint="Clique em um jogador e depois clique em uma zona tracejada ciano para reposicionar livremente."
          onSlotClick={(s) => setSelectedSlot((prev) => (prev === s.index ? null : s.index))}
          onSlotDoubleClick={() => {}}
          onDropIntoSlot={() => {}}
          onMoveSlotToZone={moveSlot}
          onClearSelection={() => setSelectedSlot(null)}
        />
      </section>

      <section className="space-y-4 rounded-2xl border border-[var(--border-subtle)] bg-[var(--bg-surface)] p-5 text-xs">
        <h2 className="text-sm font-black uppercase tracking-wider text-[var(--accent-secondary)]">
          2. Overall FIFA, Química &amp; Aposentadoria (Backend)
        </h2>
        <div className="grid grid-cols-3 gap-2">
          <select value={position} onChange={(e) => setPosition(e.target.value as Position)} className="rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-elevated)] px-2 py-1.5">
            {ALL_POSITIONS.map((p) => <option key={p} value={p}>Pos: {p}</option>)}
          </select>
          <select value={slotPosition} onChange={(e) => setSlotPosition(e.target.value as Position)} className="rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-elevated)] px-2 py-1.5">
            {ALL_POSITIONS.map((p) => <option key={p} value={p}>Slot: {p}</option>)}
          </select>
          <select value={formation} onChange={(e) => setFormation(e.target.value as TacticalFormation)} className="rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-elevated)] px-2 py-1.5">
            {["4-3-3", "4-4-2", "3-5-2", "4-2-3-1", "5-4-1"].map((f) => <option key={f} value={f}>{f}</option>)}
          </select>
        </div>

        <div className="grid grid-cols-2 gap-2.5">
          {[
            ["Ritmo", pace, setPace],
            ["Finalização", shooting, setShooting],
            ["Passe", passing, setPassing],
            ["Drible", dribbling, setDribbling],
            ["Defesa", defending, setDefending],
            ["Físico", physical, setPhysical],
          ].map(([label, val, setter]) => (
            <label key={label as string} className="space-y-1">
              <span>{label as string}: <strong>{val as number}</strong></span>
              <input type="range" min={30} max={99} value={val as number} onChange={(e) => (setter as (n: number) => void)(Number(e.target.value))} className="w-full" />
            </label>
          ))}
        </div>

        <div className="flex flex-wrap items-center gap-3">
          <select value={trainingFocus} onChange={(e) => setTrainingFocus(e.target.value as TrainingFocus)} className="rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-elevated)] px-2.5 py-2">
            <option value="primary">Treino: Titulares</option>
            <option value="secondary">Treino: Reservas</option>
            <option value="assistant">Treino: Auxiliar</option>
          </select>
          <label className="flex items-center gap-1.5 cursor-pointer">
            <input type="checkbox" checked={simulateRetirement} onChange={(e) => setSimulateRetirement(e.target.checked)} />
            Testar aposentar veterano &amp; promover júnior
          </label>
        </div>

        <button type="button" onClick={() => void audit()} className="inline-flex w-full items-center justify-center gap-2 rounded-xl bg-[var(--accent-primary)] py-2.5 font-black text-[var(--accent-contrast)]">
          <Calculator className="h-4 w-4" /> Calcular no Backend
        </button>

        {result && (
          <div className="space-y-2 rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-canvas)] p-3.5">
            <p className="font-black text-[var(--accent-primary)]">{summary}</p>
            <p className="text-[var(--text-secondary)]">{String(result.trainingPreview)}</p>
            {Boolean(result.retirementResult) && (
              <pre className="overflow-x-auto rounded-lg bg-[var(--bg-elevated)] p-2.5 font-mono text-[10px]">
                {JSON.stringify(result.retirementResult, null, 2)}
              </pre>
            )}
          </div>
        )}
      </section>
    </div>
  );
}

