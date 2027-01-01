"use client";

import { useEffect, useRef, useState } from "react";
import { Play, Shield, Target, Trophy } from "lucide-react";
import type { LivePenaltyDecisionDto } from "@/application/dtos/game-view.dto";
import type { Club } from "@/domain/entities/club";
import type { Player } from "@/domain/entities/player";
import type { PenaltyMissVariant, PenaltySide, PenaltyTargetZone } from "@/domain/types/enums";
import {
  LivePenaltyModal,
  type ActivePenaltyPrompt,
} from "@/presentation/components/match/live-penalty-modal";
import {
  PenaltyGoalScene,
  type PenaltyScenePhase,
} from "@/presentation/components/match/penalty-goal-scene";
import { runQaScenarioApi } from "@/presentation/lib/qa-api-client";

const EMPTY_STATS = {
  appearances: 0,
  minutesPlayed: 0,
  goals: 0,
  assists: 0,
  yellowCards: 0,
  redCards: 0,
  cleanSheets: 0,
  goalsConceded: 0,
  ratingSum: 0,
  ratingCount: 0,
  bestGoalScore: 0,
};

const USER_CLUB: Club = {
  id: "qa-juv",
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
  cohesion: 75,
  finances: { balance: 10_000_000, totalDebt: 0, monthlyWageBill: 300_000, missedPayments: 0, transferbanUntil: null, ffpPointsDeducted: 0 },
  tactics: { formation: "4-3-3", mentality: "balanced", starterIds: [], captainId: "qa-k1" },
};

const OPP_CLUB: Club = {
  ...USER_CLUB,
  id: "qa-opp",
  slug: "corinthians",
  assetKey: "corinthians_bra",
  name: "Rival FC",
  primaryColor: "#1e293b",
  secondaryColor: "#38bdf8",
};

const QA_KICKERS: readonly Player[] = [
  {
    id: "qa-k1",
    clubId: "qa-juv",
    name: "Romário QA",
    age: 25,
    nationalityCode: "BRA",
    primaryPosition: "ATA",
    secondaryPositions: [],
    preferredFoot: "right",
    attributes: { kind: "outfield", pace: 84, shooting: 86, passing: 74, dribbling: 82, defending: 35, physical: 76 },
    overall: 82,
    potential: 85,
    playStyles: ["clinical_finisher", "dead_ball"],
    marketValue: 5_000_000,
    wage: 80_000,
    contractEndDate: "2029-12-31",
    releaseClauseDomestic: null,
    releaseClauseInternational: null,
    morale: 86,
    stamina: 95,
    injuredUntil: null,
    suspendedMatches: 0,
    isYouth: false,
    isStarter: true,
    seasonsAtClub: 3,
    seasonStats: EMPTY_STATS,
    loanFromClubId: null,
  },
  {
    id: "qa-k2",
    clubId: "qa-juv",
    name: "Diego Meia QA",
    age: 27,
    nationalityCode: "BRA",
    primaryPosition: "MEI",
    secondaryPositions: [],
    preferredFoot: "left",
    attributes: { kind: "outfield", pace: 78, shooting: 79, passing: 86, dribbling: 84, defending: 48, physical: 70 },
    overall: 80,
    potential: 82,
    playStyles: ["finesse_shot"],
    marketValue: 4_000_000,
    wage: 70_000,
    contractEndDate: "2028-12-31",
    releaseClauseDomestic: null,
    releaseClauseInternational: null,
    morale: 80,
    stamina: 90,
    injuredUntil: null,
    suspendedMatches: 0,
    isYouth: false,
    isStarter: true,
    seasonsAtClub: 2,
    seasonStats: EMPTY_STATS,
    loanFromClubId: null,
  },
];

const QA_GK: Player = {
  id: "qa-gk",
  clubId: "qa-opp",
  name: "Muralha QA",
  age: 28,
  nationalityCode: "BRA",
  primaryPosition: "GOL",
  secondaryPositions: [],
  preferredFoot: "right",
  attributes: { kind: "goalkeeper", diving: 82, handling: 80, kicking: 74, reflexes: 85, speed: 56, positioning: 81 },
  overall: 81,
  potential: 82,
  playStyles: ["penalty_saver"],
  marketValue: 3_500_000,
  wage: 65_000,
  contractEndDate: "2029-12-31",
  releaseClauseDomestic: null,
  releaseClauseInternational: null,
  morale: 82,
  stamina: 98,
  injuredUntil: null,
  suspendedMatches: 0,
  isYouth: false,
  isStarter: true,
  seasonsAtClub: 4,
  seasonStats: EMPTY_STATS,
  loanFromClubId: null,
};

export function PenaltiesQaScreen() {
  const [modalPrompt, setModalPrompt] = useState<ActivePenaltyPrompt | null>(null);
  const [lastDecision, setLastDecision] = useState<LivePenaltyDecisionDto | null>(null);

  const [scenePhase, setScenePhase] = useState<PenaltyScenePhase>("choose");
  const [sceneSide, setSceneSide] = useState<PenaltySide>("for");
  const [sceneKickerZone, setSceneKickerZone] = useState<PenaltyTargetZone>("top_left");
  const [sceneKeeperZone, setSceneKeeperZone] = useState<PenaltyTargetZone>("bottom_right");
  const [sceneOutcome, setSceneOutcome] = useState<"goal" | "saved" | "missed" | null>(null);
  const [sceneMiss, setSceneMiss] = useState<PenaltyMissVariant | null>(null);
  const [sceneLog, setSceneLog] = useState<string>("Clique em um preset para ver a animação.");

  const [homeSaver, setHomeSaver] = useState(true);
  const [awaySaver, setAwaySaver] = useState(false);
  const [shootoutSummary, setShootoutSummary] = useState<string | null>(null);
  const [loading, setLoading] = useState(false);
  const runupTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const flightTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);

  useEffect(() => {
    return () => {
      if (runupTimerRef.current) clearTimeout(runupTimerRef.current);
      if (flightTimerRef.current) clearTimeout(flightTimerRef.current);
    };
  }, []);

  const clearSceneTimers = () => {
    if (runupTimerRef.current) {
      clearTimeout(runupTimerRef.current);
      runupTimerRef.current = null;
    }
    if (flightTimerRef.current) {
      clearTimeout(flightTimerRef.current);
      flightTimerRef.current = null;
    }
  };

  const openModal = (side: PenaltySide, isVar: boolean) => {
    setModalPrompt({
      key: `${Date.now()}`,
      side,
      penaltyMinute: 78,
      isVar,
      originallyScored: false,
      originalOutcomeMinute: 79,
      originalOutcomeIndex: 0,
      originalScorerId: side === "for" ? "qa-k1" : "qa-k2",
    });
  };

  const playPreset = async (
    label: string,
    side: PenaltySide,
    kickerZone: PenaltyTargetZone,
    keeperZone: PenaltyTargetZone,
    forcedOutcome?: "goal" | "saved" | "missed",
    forcedMiss?: PenaltyMissVariant | null,
  ) => {
    clearSceneTimers();
    setSceneSide(side);
    setSceneKickerZone(kickerZone);
    setSceneKeeperZone(keeperZone);
    setScenePhase("runup");
    setSceneLog(`Executando: ${label}...`);

    try {
      const apiRes = await runQaScenarioApi({
        scenario: "penalty_forced",
        side,
        kickerZone,
        keeperZone,
        shooterOvr: 84,
        keeperOvr: 80,
        keeperSaver: true,
        seed: Math.floor(Math.random() * 999_999) + 1,
      });
      const out = forcedOutcome ?? (apiRes.data.outcome as "goal" | "saved" | "missed");
      const miss = forcedOutcome === "missed" ? forcedMiss ?? "over_bar" : (apiRes.data.missVariant as PenaltyMissVariant | null);
      setSceneOutcome(out);
      setSceneMiss(miss);
      setSceneLog(forcedOutcome ? `[Preview visual] ${label}` : apiRes.summary);
      runupTimerRef.current = setTimeout(() => {
        setScenePhase("flight");
        flightTimerRef.current = setTimeout(() => setScenePhase("impact"), 800);
      }, 420);
    } catch {
      setScenePhase("choose");
      setSceneLog("Erro ao executar cenário.");
    }
  };

  const runShootout = async () => {
    setLoading(true);
    try {
      const res = await runQaScenarioApi({
        scenario: "penalty_shootout",
        homeKeeperSaver: homeSaver,
        awayKeeperSaver: awaySaver,
        seed: Math.floor(Math.random() * 999_999) + 1,
      });
      setShootoutSummary(`${res.summary} — ${(res.data.event as { description?: string })?.description ?? ""}`);
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="space-y-6">
      {/* Real Modal Triggers */}
      <section className="rounded-2xl border border-[var(--border-subtle)] bg-[var(--bg-surface)] p-5 space-y-3">
        <h2 className="text-sm font-black uppercase tracking-wider text-[var(--accent-primary)]">
          1. Modal Real de Pênalti (A Favor &amp; Contra)
        </h2>
        <div className="flex flex-wrap gap-2.5">
          <button type="button" onClick={() => openModal("for", false)} className="inline-flex items-center gap-2 rounded-xl bg-amber-400 px-4 py-2 text-xs font-black text-slate-950 hover:bg-amber-300">
            <Target className="h-4 w-4" /> Pênalti A Favor
          </button>
          <button type="button" onClick={() => openModal("against", false)} className="inline-flex items-center gap-2 rounded-xl bg-rose-500 px-4 py-2 text-xs font-black text-white hover:bg-rose-400">
            <Shield className="h-4 w-4" /> Pênalti Contra
          </button>
          <button type="button" onClick={() => openModal("for", true)} className="inline-flex items-center gap-2 rounded-xl border border-amber-400/60 bg-amber-500/20 px-4 py-2 text-xs font-bold text-amber-200 hover:bg-amber-500/30">
            VAR Pênalti A Favor
          </button>
          <button type="button" onClick={() => openModal("against", true)} className="inline-flex items-center gap-2 rounded-xl border border-rose-400/60 bg-rose-500/20 px-4 py-2 text-xs font-bold text-rose-200 hover:bg-rose-500/30">
            VAR Pênalti Contra
          </button>
        </div>
        {lastDecision && (
          <div className="rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-elevated)] px-4 py-2.5 text-xs">
            <strong>Última decisão:</strong> {lastDecision.description} ({lastDecision.side === "against" ? "Contra" : "A favor"})
          </div>
        )}
      </section>

      {/* Embedded Animation Sandbox */}
      <section className="rounded-2xl border border-[var(--border-subtle)] bg-[var(--bg-surface)] p-5 space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <h2 className="text-sm font-black uppercase tracking-wider text-[var(--accent-secondary)]">
            2. Sandbox de Animações do Gol (Backend + Preview)
          </h2>
          <div className="flex flex-wrap gap-2">
            <button
              type="button"
              onClick={() =>
                void playPreset(
                  `Chute no ${sceneKickerZone}`,
                  sceneSide,
                  sceneKickerZone,
                  sceneKeeperZone === sceneKickerZone ? "bottom_right" : sceneKeeperZone,
                )
              }
              className="rounded-lg bg-[var(--accent-primary)] px-3 py-1 text-xs font-black text-[var(--accent-contrast)]"
            >
              Testar Canto Selecionado
            </button>
            <button
              type="button"
              onClick={() => {
                clearSceneTimers();
                setScenePhase("choose");
              }}
              className="rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-elevated)] px-3 py-1 text-xs font-bold"
            >
              Resetar Bola
            </button>
          </div>
        </div>

        <div className="flex flex-wrap gap-2">
          <button type="button" onClick={() => void playPreset("Gol no Ângulo Direito", "for", "top_right", "bottom_left", "goal")} className="rounded-lg bg-emerald-500/20 border border-emerald-400/50 px-3 py-1.5 text-xs font-bold text-emerald-300">Gol Ângulo</button>
          <button type="button" onClick={() => void playPreset("Mesmo Canto = Defesa (Real API)", "for", "bottom_left", "bottom_left")} className="rounded-lg bg-amber-500/20 border border-amber-400/50 px-3 py-1.5 text-xs font-bold text-amber-300">Mesmo Canto (Defesa)</button>
          <button type="button" onClick={() => void playPreset("Goleiro Defesa Contra (Real API)", "against", "top_left", "top_left")} className="rounded-lg bg-cyan-500/20 border border-cyan-400/50 px-3 py-1.5 text-xs font-bold text-cyan-300">Defesa Contra</button>
          <button type="button" onClick={() => void playPreset("Trave Esquerda", "for", "top_left", "bottom_right", "missed", "hit_post_left")} className="rounded-lg bg-slate-500/20 border border-slate-400/50 px-3 py-1.5 text-xs font-bold text-slate-200">Trave Esq.</button>
          <button type="button" onClick={() => void playPreset("Trave Direita", "for", "top_right", "bottom_left", "missed", "hit_post_right")} className="rounded-lg bg-slate-500/20 border border-slate-400/50 px-3 py-1.5 text-xs font-bold text-slate-200">Trave Dir.</button>
          <button type="button" onClick={() => void playPreset("Por Cima do Travessão", "for", "center", "bottom_right", "missed", "over_bar")} className="rounded-lg bg-rose-500/20 border border-rose-400/50 px-3 py-1.5 text-xs font-bold text-rose-300">Por Cima</button>
        </div>

        <div className="mx-auto max-w-2xl">
          <PenaltyGoalScene
            side={sceneSide}
            phase={scenePhase}
            selectedZone={sceneKickerZone}
            kickerZone={sceneKickerZone}
            keeperZone={sceneKeeperZone}
            outcome={sceneOutcome}
            missVariant={sceneMiss}
            kickerClub={sceneSide === "for" ? USER_CLUB : OPP_CLUB}
            defendingClub={sceneSide === "for" ? OPP_CLUB : USER_CLUB}
            kickerName="Romário QA"
            keeperName="Muralha QA"
            onSelectZone={(z) => setSceneKickerZone(z)}
            onDoubleClickZone={(z) =>
              void playPreset(
                `Chute rápido (${z})`,
                sceneSide,
                z,
                sceneKeeperZone === z ? "bottom_right" : sceneKeeperZone,
              )
            }
          />
        </div>
        <p className="text-center text-xs text-[var(--text-secondary)]">{sceneLog}</p>
      </section>

      {/* Knockout Shootout */}
      <section className="rounded-2xl border border-[var(--border-subtle)] bg-[var(--bg-surface)] p-5 space-y-3">
        <h2 className="text-sm font-black uppercase tracking-wider text-amber-300">
          3. Disputa de Pênaltis (Mata-Mata)
        </h2>
        <div className="flex flex-wrap items-center gap-4 text-xs">
          <label className="flex items-center gap-2 cursor-pointer">
            <input type="checkbox" checked={homeSaver} onChange={(e) => setHomeSaver(e.target.checked)} />
            Goleiro Casa com <code>penalty_saver</code>
          </label>
          <label className="flex items-center gap-2 cursor-pointer">
            <input type="checkbox" checked={awaySaver} onChange={(e) => setAwaySaver(e.target.checked)} />
            Goleiro Fora com <code>penalty_saver</code>
          </label>
          <button type="button" disabled={loading} onClick={() => void runShootout()} className="inline-flex items-center gap-1.5 rounded-xl bg-[var(--accent-primary)] px-4 py-2 font-bold text-[var(--accent-contrast)] disabled:opacity-50">
            <Trophy className="h-4 w-4" /> Simular Disputa
          </button>
        </div>
        {shootoutSummary && (
          <div className="inline-flex items-center gap-2 rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-elevated)] px-4 py-2.5 text-xs">
            <Play className="h-3.5 w-3.5 text-[var(--accent-primary)]" />
            {shootoutSummary}
          </div>
        )}
      </section>

      {modalPrompt && (
        <LivePenaltyModal
          prompt={modalPrompt}
          userClub={USER_CLUB}
          opponentClub={OPP_CLUB}
          eligibleKickers={modalPrompt.side === "for" ? QA_KICKERS : [QA_KICKERS[1]!]}
          goalkeeper={QA_GK}
          captainId="qa-k1"
          muted={false}
          seedBase={Date.now() & 0xfffffff}
          onComplete={(decision) => {
            setLastDecision(decision);
            setModalPrompt(null);
          }}
        />
      )}
    </div>
  );
}

