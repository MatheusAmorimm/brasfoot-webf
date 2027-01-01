"use client";

import { useEffect, useMemo, useRef, useState } from "react";
import {
  CheckCircle2,
  MonitorPlay,
  Play,
  Shield,
  ShieldAlert,
  Target,
  XCircle,
} from "lucide-react";
import type {
  LivePenaltyDecisionDto,
  ResolveLivePenaltyResponseDto,
} from "@/application/dtos/game-view.dto";
import type { Club } from "@/domain/entities/club";
import type { Player } from "@/domain/entities/player";
import type { PenaltySide, PenaltyTargetZone } from "@/domain/types/enums";
import { ClubBadge } from "@/presentation/components/club-badge";
import {
  PenaltyGoalScene,
  type PenaltyScenePhase,
} from "@/presentation/components/match/penalty-goal-scene";
import { resolveLivePenaltyApi } from "@/presentation/lib/game-api-client";
import { playMatchSound } from "@/presentation/lib/match-sound";

export interface ActivePenaltyPrompt {
  readonly key: string;
  readonly side: PenaltySide;
  readonly penaltyMinute: number;
  readonly isVar: boolean;
  readonly originallyScored: boolean;
  readonly originalOutcomeMinute: number;
  readonly originalOutcomeIndex: number;
  readonly originalScorerId: string | null;
}

interface LivePenaltyModalProps {
  readonly prompt: ActivePenaltyPrompt;
  readonly userClub: Club;
  readonly opponentClub: Club;
  readonly eligibleKickers: readonly Player[];
  readonly goalkeeper: Player | null;
  readonly captainId: string | null;
  readonly muted: boolean;
  readonly seedBase: number;
  readonly onComplete: (decision: LivePenaltyDecisionDto) => void;
}

const ZONE_DISPLAY_PT: Record<PenaltyTargetZone, string> = {
  top_left: "Ângulo Esquerdo",
  bottom_left: "Canto Inferior Esquerdo",
  center: "Meio do Gol",
  top_right: "Ângulo Direito",
  bottom_right: "Canto Inferior Direito",
};

export function LivePenaltyModal({
  prompt,
  userClub,
  opponentClub,
  eligibleKickers,
  goalkeeper,
  captainId,
  muted,
  seedBase,
  onComplete,
}: LivePenaltyModalProps) {
  const isAttack = prompt.side === "for";
  const kickingClub = isAttack ? userClub : opponentClub;
  const defendingClub = isAttack ? opponentClub : userClub;

  const sortedCandidates = useMemo(() => {
    const score = (p: Player) => {
      const fin = p.attributes.kind === "outfield" ? p.attributes.shooting : 20;
      const deadBall = p.playStyles.includes("dead_ball") ? 14 : 0;
      const finisher = p.playStyles.includes("clinical_finisher") ? 12 : 0;
      const finesse = p.playStyles.includes("finesse_shot") ? 6 : 0;
      const gkPenalty = p.primaryPosition === "GOL" ? -60 : 0;
      return fin * 0.65 + p.overall * 0.35 + deadBall + finisher + finesse + gkPenalty;
    };
    return [...eligibleKickers].sort((a, b) => score(b) - score(a));
  }, [eligibleKickers]);

  const [selectedKickerId, setSelectedKickerId] = useState<string>(sortedCandidates[0]?.id ?? "");
  const [selectedZone, setSelectedZone] = useState<PenaltyTargetZone | null>("top_left");
  const [phase, setPhase] = useState<PenaltyScenePhase>("choose");
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [result, setResult] = useState<ResolveLivePenaltyResponseDto | null>(null);
  const [lockedKicker, setLockedKicker] = useState<Player | null>(null);

  const flightTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const autoDoneRef = useRef<ReturnType<typeof setTimeout> | null>(null);

  useEffect(() => {
    if (sortedCandidates.length > 0 && !sortedCandidates.some((p) => p.id === selectedKickerId)) {
      setSelectedKickerId(sortedCandidates[0]!.id);
    }
  }, [sortedCandidates, selectedKickerId]);

  useEffect(() => {
    return () => {
      if (flightTimerRef.current) clearTimeout(flightTimerRef.current);
      if (autoDoneRef.current) clearTimeout(autoDoneRef.current);
    };
  }, []);

  useEffect(() => {
    if (phase !== "impact" || !result || !lockedKicker) return;
    autoDoneRef.current = setTimeout(() => {
      onComplete({
        penaltyMinute: prompt.penaltyMinute,
        side: prompt.side,
        kickerId: lockedKicker.id,
        kickerName: lockedKicker.name,
        scored: result.scored,
        outcome: result.outcome,
        originallyScored: prompt.originallyScored,
        originalOutcomeMinute: prompt.originalOutcomeMinute,
        originalScorerId: prompt.originalScorerId,
        description: result.description,
      });
    }, 3000);
    return () => {
      if (autoDoneRef.current) clearTimeout(autoDoneRef.current);
    };
  }, [phase, result, lockedKicker, prompt, onComplete]);

  const activeKicker =
    sortedCandidates.find((p) => p.id === selectedKickerId) ?? sortedCandidates[0] ?? null;

  const executeKick = async (overrideZone?: PenaltyTargetZone) => {
    const zone = overrideZone ?? selectedZone;
    if (!activeKicker || !zone || submitting || phase !== "choose") return;

    setSelectedZone(zone);
    setSubmitting(true);
    setError(null);
    setLockedKicker(activeKicker);
    setPhase("runup");

    if (!muted) {
      playMatchSound("penalty", muted);
    }

    try {
      const seed =
        (seedBase ^ (prompt.penaltyMinute * 7919) ^ (activeKicker.name.length * 131)) >>> 0;
      const [res] = await Promise.all([
        resolveLivePenaltyApi({
          kicker: activeKicker,
          goalkeeper,
          clubName: kickingClub.name,
          opponentName: defendingClub.name,
          minute: prompt.penaltyMinute,
          seed,
          side: prompt.side,
          chosenZone: zone,
        }),
        new Promise((resolve) => setTimeout(resolve, 520)),
      ]);

      setResult(res);
      setPhase("flight");

      flightTimerRef.current = setTimeout(() => {
        setPhase("impact");
        if (!muted) {
          if (isAttack) {
            playMatchSound(res.scored ? "user_goal" : "offside", muted);
          } else {
            playMatchSound(res.scored ? "opponent_goal" : "user_goal", muted);
          }
        }
      }, 800);
    } catch {
      setPhase("choose");
      setError("Não foi possível executar a cobrança. Tente novamente.");
    } finally {
      setSubmitting(false);
    }
  };

  const handleContinueNow = () => {
    if (!result || !lockedKicker) return;
    if (autoDoneRef.current) clearTimeout(autoDoneRef.current);
    onComplete({
      penaltyMinute: prompt.penaltyMinute,
      side: prompt.side,
      kickerId: lockedKicker.id,
      kickerName: lockedKicker.name,
      scored: result.scored,
      outcome: result.outcome,
      originallyScored: prompt.originallyScored,
      originalOutcomeMinute: prompt.originalOutcomeMinute,
      originalScorerId: prompt.originalScorerId,
      description: result.description,
    });
  };

  const keeperIsSaver = Boolean(goalkeeper?.playStyles.includes("penalty_saver"));
  const keeperReflex =
    goalkeeper && goalkeeper.attributes.kind === "goalkeeper"
      ? goalkeeper.attributes.reflexes
      : goalkeeper?.overall ?? 68;
  const kickerFin =
    activeKicker && activeKicker.attributes.kind === "outfield"
      ? activeKicker.attributes.shooting
      : 40;

  return (
    <div
      className="fixed inset-0 z-[75] flex items-center justify-center bg-black/85 p-3 backdrop-blur-sm"
      style={{ backgroundColor: "rgba(2, 6, 23, 0.9)" }}
    >
      <div
        className={`w-full max-w-3xl overflow-hidden rounded-3xl border-2 text-white shadow-2xl ${
          isAttack
            ? "border-amber-400/80 bg-gradient-to-br from-slate-950 via-slate-900 to-emerald-950/90"
            : "border-rose-500/80 bg-gradient-to-br from-slate-950 via-slate-900 to-rose-950/85"
        }`}
        style={{
          backgroundColor: "#0b1424",
          borderColor: isAttack ? "rgba(251, 191, 36, 0.85)" : "rgba(244, 63, 94, 0.85)",
        }}
      >
        {/* Top Broadcast Bar */}
        <div className="flex flex-wrap items-center justify-between gap-2 border-b border-white/15 bg-black/40 px-5 py-3">
          <div className="flex items-center gap-2">
            <span
              className={`inline-flex items-center gap-1.5 rounded-full px-3 py-1 text-[11px] font-black uppercase tracking-widest ${
                isAttack ? "bg-amber-400 text-slate-950" : "bg-rose-500 text-white"
              }`}
            >
              {prompt.isVar ? (
                <MonitorPlay className="h-3.5 w-3.5" />
              ) : isAttack ? (
                <Target className="h-3.5 w-3.5" />
              ) : (
                <Shield className="h-3.5 w-3.5" />
              )}
              {isAttack
                ? prompt.isVar
                  ? "PÊNALTI A FAVOR (VAR)"
                  : "PÊNALTI A FAVOR!"
                : prompt.isVar
                  ? "PÊNALTI CONTRA (VAR)"
                  : "PÊNALTI CONTRA!"}
            </span>
            <span className="font-mono text-xs font-bold text-amber-200">
              {prompt.penaltyMinute}&apos;
            </span>
          </div>

          <div className="flex items-center gap-2 text-xs font-bold">
            <ClubBadge
              assetKey={userClub.assetKey}
              name={userClub.name}
              primaryColor={userClub.primaryColor}
              secondaryColor={userClub.secondaryColor}
              size={22}
            />
            <span className="text-slate-300">x</span>
            <ClubBadge
              assetKey={opponentClub.assetKey}
              name={opponentClub.name}
              primaryColor={opponentClub.primaryColor}
              secondaryColor={opponentClub.secondaryColor}
              size={22}
            />
          </div>
        </div>

        {/* Main Content */}
        <div className="space-y-3 p-4">
          {/* Interactive Goal Scene */}
          <PenaltyGoalScene
            side={prompt.side}
            phase={phase}
            selectedZone={selectedZone}
            kickerZone={result?.kickerZone ?? null}
            keeperZone={result?.keeperZone ?? null}
            outcome={result?.outcome ?? null}
            missVariant={result?.missVariant ?? null}
            kickerClub={kickingClub}
            defendingClub={defendingClub}
            kickerName={activeKicker?.name ?? kickingClub.name}
            keeperName={goalkeeper?.name ?? `Goleiro (${defendingClub.name})`}
            onSelectZone={(z) => setSelectedZone(z)}
            onDoubleClickZone={(z) => void executeKick(z)}
          />

          {/* Duel Stats Strip */}
          <div className="grid grid-cols-1 gap-2 sm:grid-cols-2">
            <div className="flex items-center justify-between rounded-xl border border-white/10 bg-white/5 px-3 py-2">
              <div className="min-w-0">
                <p className="text-[9px] font-bold uppercase tracking-wider text-amber-300">
                  Batedor · {kickingClub.name}
                </p>
                <p className="truncate text-xs font-black text-white">
                  {activeKicker?.name ?? "—"}
                  {activeKicker && (
                    <span className="ml-1.5 font-mono text-[10px] font-bold text-slate-300">
                      {activeKicker.primaryPosition}
                    </span>
                  )}
                </p>
              </div>
              <div className="flex shrink-0 items-center gap-2.5 text-right font-mono">
                <div>
                  <p className="text-xs font-black leading-none text-amber-300">{kickerFin}</p>
                  <p className="text-[9px] font-bold text-slate-400">FIN</p>
                </div>
                <div>
                  <p className="text-xs font-black leading-none text-white">
                    {activeKicker?.overall ?? "—"}
                  </p>
                  <p className="text-[9px] font-bold text-slate-400">OVR</p>
                </div>
              </div>
            </div>

            <div className="flex items-center justify-between rounded-xl border border-white/10 bg-white/5 px-3 py-2">
              <div className="min-w-0">
                <p className="text-[9px] font-bold uppercase tracking-wider text-cyan-300">
                  Goleiro · {defendingClub.name}
                </p>
                <p className="truncate text-xs font-black text-white">
                  {goalkeeper?.name ?? `Goleiro`}
                  {keeperIsSaver && (
                    <span className="ml-1.5 inline-flex items-center gap-0.5 rounded bg-amber-400/20 px-1 py-px text-[9px] font-bold text-amber-300">
                      <ShieldAlert className="h-2.5 w-2.5" />
                      Pegador
                    </span>
                  )}
                </p>
              </div>
              <div className="flex shrink-0 items-center gap-2.5 text-right font-mono">
                <div>
                  <p className="text-xs font-black leading-none text-cyan-300">{keeperReflex}</p>
                  <p className="text-[9px] font-bold text-slate-400">REF</p>
                </div>
                <div>
                  <p className="text-xs font-black leading-none text-white">
                    {goalkeeper?.overall ?? "—"}
                  </p>
                  <p className="text-[9px] font-bold text-slate-400">OVR</p>
                </div>
              </div>
            </div>
          </div>

          {error && (
            <p className="rounded-lg border border-rose-500/50 bg-rose-950/70 px-3 py-2 text-xs text-rose-200">
              {error}
            </p>
          )}

          {/* Choose Phase Controls */}
          {phase === "choose" && (
            <div className="space-y-2.5">
              {isAttack ? (
                <div className="flex gap-1.5 overflow-x-auto pb-1">
                  {sortedCandidates.map((p) => {
                    const fin = p.attributes.kind === "outfield" ? p.attributes.shooting : 20;
                    const isSelected = p.id === selectedKickerId;
                    const isCaptain = captainId === p.id;
                    return (
                      <button
                        key={p.id}
                        type="button"
                        onClick={() => setSelectedKickerId(p.id)}
                        className={`shrink-0 rounded-xl border px-3 py-1.5 text-left transition ${
                          isSelected
                            ? "border-amber-400 bg-amber-500/25 ring-1 ring-amber-400/50"
                            : "border-white/10 bg-white/5 hover:border-amber-300/60"
                        }`}
                      >
                        <div className="flex items-center gap-1.5 text-[11px] font-bold text-white">
                          <span className="font-mono text-[9px] text-amber-300">
                            {p.primaryPosition}
                          </span>
                          <span className="max-w-[110px] truncate">{p.name}</span>
                          {isCaptain && (
                            <span className="rounded bg-amber-400 px-1 text-[8px] font-black text-slate-950">
                              C
                            </span>
                          )}
                        </div>
                        <p className="mt-0.5 font-mono text-[9px] text-slate-300">
                          FIN {fin} · OVR {p.overall}
                        </p>
                      </button>
                    );
                  })}
                </div>
              ) : (
                <div className="rounded-xl border border-cyan-500/30 bg-cyan-950/35 px-3.5 py-2 text-center text-xs text-cyan-100">
                  Seu goleiro está na linha! Clique no canto do gol para onde ele deve pular.
                </div>
              )}

              <div className="flex flex-wrap items-center justify-between gap-2 border-t border-white/15 pt-2.5">
                <p className="text-xs text-slate-300">
                  {selectedZone ? (
                    <>
                      Alvo selecionado:{" "}
                      <strong className={isAttack ? "text-amber-300" : "text-cyan-300"}>
                        {ZONE_DISPLAY_PT[selectedZone]}
                      </strong>
                      <span className="ml-1.5 text-[10px] text-slate-400">
                        (duplo clique no gol para executar)
                      </span>
                    </>
                  ) : (
                    "Selecione um canto no gol acima."
                  )}
                </p>

                <button
                  type="button"
                  disabled={!selectedZone || !activeKicker || submitting}
                  onClick={() => void executeKick()}
                  className={`inline-flex items-center gap-2 rounded-xl px-5 py-2.5 text-sm font-black shadow-lg transition disabled:opacity-45 ${
                    isAttack
                      ? "bg-amber-400 text-slate-950 hover:bg-amber-300"
                      : "bg-cyan-400 text-slate-950 hover:bg-cyan-300"
                  }`}
                >
                  {isAttack ? <Target className="h-4 w-4" /> : <Shield className="h-4 w-4" />}
                  {isAttack ? "Bater Pênalti!" : "Pular no Canto!"}
                </button>
              </div>
            </div>
          )}

          {/* Runup / Flight Status */}
          {(phase === "runup" || phase === "flight") && (
            <div className="flex items-center justify-center gap-2.5 rounded-xl border border-white/10 bg-black/35 py-3 text-xs font-bold text-slate-200">
              <span className="h-2.5 w-2.5 animate-ping rounded-full bg-amber-400" />
              {phase === "runup"
                ? `${activeKicker?.name ?? "Cobrador"} parte para a bola...`
                : "Bola a caminho do gol!"}
            </div>
          )}

          {/* Impact / Result Summary */}
          {phase === "impact" && result && (
            <div
              className={`flex flex-wrap items-center justify-between gap-3 rounded-2xl border px-4 py-3 ${
                (isAttack && result.scored) || (!isAttack && !result.scored)
                  ? "border-emerald-400/60 bg-emerald-950/60"
                  : "border-rose-400/60 bg-rose-950/60"
              }`}
            >
              <div className="flex min-w-0 items-start gap-2.5">
                {result.scored ? (
                  <CheckCircle2
                    className={`mt-0.5 h-5 w-5 shrink-0 ${
                      isAttack ? "text-emerald-300" : "text-rose-300"
                    }`}
                  />
                ) : (
                  <XCircle
                    className={`mt-0.5 h-5 w-5 shrink-0 ${
                      isAttack ? "text-amber-300" : "text-emerald-300"
                    }`}
                  />
                )}
                <div className="min-w-0">
                  <p className="text-xs font-bold text-white">{result.description}</p>
                  <p className="mt-0.5 text-[10px] text-slate-300">
                    Chute: <strong>{ZONE_DISPLAY_PT[result.kickerZone]}</strong> · Goleiro:{" "}
                    <strong>{ZONE_DISPLAY_PT[result.keeperZone]}</strong>
                  </p>
                </div>
              </div>

              <button
                type="button"
                onClick={handleContinueNow}
                className="inline-flex shrink-0 items-center gap-1.5 rounded-xl bg-white px-4 py-2 text-xs font-black text-slate-950 transition hover:bg-slate-200"
              >
                <Play className="h-3.5 w-3.5" />
                Continuar Partida
              </button>
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
