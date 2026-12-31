"use client";

import { useEffect, useMemo, useState } from "react";
import {
  CheckCircle2,
  MonitorPlay,
  Play,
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
import { ClubBadge } from "@/presentation/components/club-badge";
import { resolveLivePenaltyApi } from "@/presentation/lib/game-api-client";
import { playMatchSound } from "@/presentation/lib/match-sound";

export interface ActivePenaltyPrompt {
  readonly key: string;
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
  readonly eligiblePlayers: readonly Player[];
  readonly opposingGoalkeeper: Player | null;
  readonly captainId: string | null;
  readonly muted: boolean;
  readonly seedBase: number;
  readonly onComplete: (decision: LivePenaltyDecisionDto) => void;
}

type PenaltyStage = "choose" | "taking" | "result";

export function LivePenaltyModal({
  prompt,
  userClub,
  opponentClub,
  eligiblePlayers,
  opposingGoalkeeper,
  captainId,
  muted,
  seedBase,
  onComplete,
}: LivePenaltyModalProps) {
  const sortedCandidates = useMemo(() => {
    const score = (p: Player) => {
      const fin = p.attributes.kind === "outfield" ? p.attributes.shooting : 20;
      const deadBall = p.playStyles.includes("dead_ball") ? 14 : 0;
      const finisher = p.playStyles.includes("clinical_finisher") ? 12 : 0;
      const finesse = p.playStyles.includes("finesse_shot") ? 6 : 0;
      const gkPenalty = p.primaryPosition === "GOL" ? -60 : 0;
      return fin * 0.65 + p.overall * 0.35 + deadBall + finisher + finesse + gkPenalty;
    };
    return [...eligiblePlayers].sort((a, b) => score(b) - score(a));
  }, [eligiblePlayers]);

  const [selectedId, setSelectedId] = useState<string>(sortedCandidates[0]?.id ?? "");
  const [stage, setStage] = useState<PenaltyStage>("choose");
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [result, setResult] = useState<ResolveLivePenaltyResponseDto | null>(null);
  const [chosenKicker, setChosenKicker] = useState<Player | null>(null);

  useEffect(() => {
    if (sortedCandidates.length > 0 && !sortedCandidates.some((p) => p.id === selectedId)) {
      setSelectedId(sortedCandidates[0]!.id);
    }
  }, [sortedCandidates, selectedId]);

  useEffect(() => {
    if (stage !== "result" || !result || !chosenKicker) return;
    const t = setTimeout(() => {
      onComplete({
        penaltyMinute: prompt.penaltyMinute,
        kickerId: chosenKicker.id,
        kickerName: chosenKicker.name,
        scored: result.scored,
        outcome: result.outcome,
        originallyScored: prompt.originallyScored,
        originalOutcomeMinute: prompt.originalOutcomeMinute,
        originalScorerId: prompt.originalScorerId,
        description: result.description,
      });
    }, 2400);
    return () => clearTimeout(t);
  }, [stage, result, chosenKicker, prompt, onComplete]);

  const handleConfirmKick = async () => {
    const kicker = sortedCandidates.find((p) => p.id === selectedId);
    if (!kicker || submitting) return;

    setSubmitting(true);
    setError(null);
    setChosenKicker(kicker);
    setStage("taking");

    if (!muted) {
      playMatchSound("penalty", muted);
    }

    try {
      const seed = (seedBase ^ (prompt.penaltyMinute * 7919) ^ kicker.name.length * 131) >>> 0;
      const [res] = await Promise.all([
        resolveLivePenaltyApi({
          kicker,
          goalkeeper: opposingGoalkeeper,
          clubName: userClub.name,
          opponentName: opponentClub.name,
          minute: prompt.penaltyMinute,
          seed,
        }),
        new Promise((resolve) => setTimeout(resolve, 1300)),
      ]);

      setResult(res);
      setStage("result");
      if (!muted) {
        playMatchSound(res.scored ? "user_goal" : "offside", muted);
      }
    } catch {
      setStage("choose");
      setError("Não foi possível executar a cobrança. Tente novamente.");
    } finally {
      setSubmitting(false);
    }
  };

  const handleContinueNow = () => {
    if (!result || !chosenKicker) return;
    onComplete({
      penaltyMinute: prompt.penaltyMinute,
      kickerId: chosenKicker.id,
      kickerName: chosenKicker.name,
      scored: result.scored,
      outcome: result.outcome,
      originallyScored: prompt.originallyScored,
      originalOutcomeMinute: prompt.originalOutcomeMinute,
      originalScorerId: prompt.originalScorerId,
      description: result.description,
    });
  };

  const keeperIsSaver = Boolean(opposingGoalkeeper?.playStyles.includes("penalty_saver"));

  return (
    <div
      className="fixed inset-0 z-[75] flex items-center justify-center bg-black/82 p-4 backdrop-blur-sm"
      style={{ backgroundColor: "rgba(2, 6, 23, 0.88)" }}
    >
      <div
        className="w-full max-w-2xl overflow-hidden rounded-3xl border-2 border-amber-400/80 bg-gradient-to-br from-slate-950 via-slate-900 to-emerald-950/90 text-white shadow-2xl"
        style={{ backgroundColor: "#0b1424", borderColor: "rgba(251, 191, 36, 0.85)" }}
      >
        {/* Top Broadcast Bar */}
        <div className="flex flex-wrap items-center justify-between gap-2 border-b border-white/15 bg-black/35 px-6 py-3.5">
          <div className="flex items-center gap-2">
            <span className="inline-flex items-center gap-1.5 rounded-full bg-amber-400 px-3 py-1 text-[11px] font-black uppercase tracking-widest text-slate-950">
              {prompt.isVar ? <MonitorPlay className="h-3.5 w-3.5" /> : <Target className="h-3.5 w-3.5" />}
              {prompt.isVar ? "PÊNALTI (VAR)" : "PÊNALTI A FAVOR!"}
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
              size={24}
            />
            <span className="text-slate-300">x</span>
            <ClubBadge
              assetKey={opponentClub.assetKey}
              name={opponentClub.name}
              primaryColor={opponentClub.primaryColor}
              secondaryColor={opponentClub.secondaryColor}
              size={24}
            />
          </div>
        </div>

        {/* Stage 1: Choose Penalty Taker */}
        {stage === "choose" && (
          <div className="space-y-4 p-5">
            <div className="flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-white/10 bg-white/5 px-4 py-3">
              <div>
                <h2 className="text-lg font-black text-amber-300">
                  Escolha o Batedor do Pênalti
                </h2>
                <p className="text-xs text-slate-300">
                  O jogo está parado. Selecione quem vai para a marca da cal pelo {userClub.name}.
                </p>
              </div>

              {opposingGoalkeeper && (
                <div
                  className="rounded-xl border border-rose-500/50 bg-rose-950/85 px-3 py-2 text-right text-[11px]"
                  style={{
                    backgroundColor: "rgba(76, 5, 25, 0.88)",
                    borderColor: "rgba(244, 63, 94, 0.45)",
                  }}
                >
                  <p className="text-[9px] font-bold uppercase tracking-wider text-rose-300">
                    Goleiro Adversário
                  </p>
                  <p className="font-black text-white">
                    {opposingGoalkeeper.name} · OVR {opposingGoalkeeper.overall}
                  </p>
                  {keeperIsSaver && (
                    <p className="inline-flex items-center gap-1 text-[10px] font-bold text-amber-300">
                      <ShieldAlert className="h-3 w-3" />
                      Pegador de Pênaltis!
                    </p>
                  )}
                </div>
              )}
            </div>

            {error && (
              <p className="rounded-lg border border-rose-500/50 bg-rose-950/70 px-3 py-2 text-xs text-rose-200">
                {error}
              </p>
            )}

            <div
              className="max-h-72 space-y-1.5 overflow-y-auto pr-1"
              style={{ maxHeight: 288 }}
            >
              {sortedCandidates.map((p) => {
                const fin = p.attributes.kind === "outfield" ? p.attributes.shooting : 20;
                const isSelected = p.id === selectedId;
                const isCaptain = captainId === p.id;
                const hasDeadBall = p.playStyles.includes("dead_ball");
                const hasFinisher = p.playStyles.includes("clinical_finisher");
                const drain = Math.round((prompt.penaltyMinute / 90) * 34);
                const liveStamina = Math.max(18, Math.min(100, p.stamina - drain));

                return (
                  <button
                    key={p.id}
                    type="button"
                    onClick={() => setSelectedId(p.id)}
                    className={`flex w-full items-center justify-between gap-3 rounded-xl border px-3.5 py-2.5 text-left transition ${
                      isSelected
                        ? "border-amber-400 bg-amber-500/20 ring-1 ring-amber-400/50"
                        : "border-white/10 bg-white/5 hover:border-amber-300/60 hover:bg-white/10"
                    }`}
                  >
                    <div className="flex min-w-0 items-center gap-2.5">
                      <span className="w-9 shrink-0 rounded bg-slate-950 py-1 text-center font-mono text-[10px] font-black text-amber-300">
                        {p.primaryPosition}
                      </span>
                      <div className="min-w-0">
                        <div className="flex flex-wrap items-center gap-1.5">
                          <span className="truncate text-sm font-bold text-white">
                            {p.name}
                          </span>
                          {isCaptain && (
                            <span className="rounded bg-amber-400 px-1 py-px text-[9px] font-black text-slate-950">
                              C
                            </span>
                          )}
                          {hasDeadBall && (
                            <span className="rounded bg-sky-500/30 px-1.5 py-px text-[9px] font-bold text-sky-200">
                              Bola Parada
                            </span>
                          )}
                          {hasFinisher && (
                            <span className="rounded bg-emerald-500/30 px-1.5 py-px text-[9px] font-bold text-emerald-200">
                              Finalizador
                            </span>
                          )}
                        </div>
                        <p className="mt-0.5 text-[10px] text-slate-300">
                          Fôlego {liveStamina}% · Moral {p.morale}
                        </p>
                      </div>
                    </div>

                    <div className="flex shrink-0 items-center gap-3 text-right">
                      <div>
                        <p className="font-mono text-sm font-black leading-none text-amber-300">
                          {fin}
                        </p>
                        <p className="text-[10px] font-bold uppercase text-slate-400">FIN</p>
                      </div>
                      <div>
                        <p className="font-mono text-sm font-black leading-none text-white">
                          {p.overall}
                        </p>
                        <p className="text-[10px] font-bold uppercase text-slate-400">OVR</p>
                      </div>
                    </div>
                  </button>
                );
              })}
            </div>

            <div className="flex items-center justify-end border-t border-white/15 pt-3">
              <button
                type="button"
                disabled={!selectedId || submitting}
                onClick={() => void handleConfirmKick()}
                className="inline-flex items-center gap-2 rounded-xl bg-amber-400 px-6 py-2.5 text-sm font-black text-slate-950 shadow-lg transition hover:bg-amber-300 disabled:opacity-45"
              >
                <Target className="h-4 w-4" />
                Autorizar Cobrança!
              </button>
            </div>
          </div>
        )}

        {/* Stage 2: Suspense Animation */}
        {stage === "taking" && (
          <div className="space-y-5 px-6 py-10 text-center">
            <div className="mx-auto max-w-sm overflow-hidden rounded-2xl border border-emerald-400/50 bg-emerald-950 p-3 shadow-inner">
              <svg viewBox="0 0 320 120" className="h-28 w-full rounded-lg bg-emerald-900">
                <rect x="75" y="10" width="170" height="32" fill="rgba(255,255,255,0.12)" stroke="#ffffff" strokeWidth="2.5" />
                <circle cx="160" cy="40" r="8" fill="#facc15" stroke="#0f172a" strokeWidth="2" />
                <circle cx="160" cy="90" r="5" fill="#ffffff" className="animate-bounce" />
                <circle cx="160" cy="108" r="7" fill={userClub.primaryColor || "#16a34a"} stroke="#ffffff" strokeWidth="2" />
              </svg>
            </div>
            <div>
              <h2 className="animate-pulse text-2xl font-black text-amber-300">
                {chosenKicker?.name} parte para a bola...
              </h2>
              <p className="mt-1 text-xs text-slate-300">
                Todo o estádio em silêncio na marca da cal!
              </p>
            </div>
          </div>
        )}

        {/* Stage 3: Dramatic Outcome */}
        {stage === "result" && result && (
          <div className="space-y-4 px-6 py-8 text-center">
            <div className="mx-auto flex h-16 w-16 items-center justify-center rounded-2xl border border-white/20 bg-white/10">
              {result.scored ? (
                <CheckCircle2 className="h-10 w-10 text-emerald-400" />
              ) : (
                <XCircle className="h-10 w-10 text-rose-400" />
              )}
            </div>
            <h2
              className={`text-3xl font-black tracking-tight sm:text-4xl ${
                result.scored
                  ? "text-emerald-300"
                  : result.outcome === "saved"
                    ? "text-rose-400"
                    : "text-amber-300"
              }`}
            >
              {result.scored
                ? "GOOOOL DE PÊNALTI!"
                : result.outcome === "saved"
                  ? "DEFENDEU O GOLEIRO!"
                  : "PARA FORA!"}
            </h2>
            <p className="mx-auto max-w-md text-sm text-slate-100">{result.description}</p>
            <p className="text-[11px] text-slate-400">
              Probabilidade estimada de conversão: {Math.round(result.conversionChance * 100)}%
            </p>

            <div className="flex justify-center pt-2">
              <button
                type="button"
                onClick={handleContinueNow}
                className="inline-flex items-center gap-1.5 rounded-xl bg-white px-5 py-2 text-xs font-black text-slate-950 hover:bg-slate-200"
              >
                <Play className="h-3.5 w-3.5 fill-current" />
                Continuar Partida
              </button>
            </div>
          </div>
        )}
      </div>
    </div>
  );
}

