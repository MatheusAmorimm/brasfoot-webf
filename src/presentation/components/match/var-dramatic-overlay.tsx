"use client";

import { useEffect, useState } from "react";
import {
  AlertTriangle,
  CheckCircle2,
  MonitorPlay,
  Play,
  ShieldAlert,
  XCircle,
} from "lucide-react";
import type { Club } from "@/domain/entities/club";
import { ClubBadge } from "@/presentation/components/club-badge";
import { playMatchSound } from "@/presentation/lib/match-sound";
import type { VarCeremonyData } from "@/presentation/lib/var-ceremony";

type CeremonyStage = "calling" | "reviewing" | "verdict";

interface VarDramaticOverlayProps {
  readonly ceremony: VarCeremonyData;
  readonly club: Club | null;
  readonly isUserTeam: boolean;
  readonly muted: boolean;
  readonly onComplete: () => void;
}

export function VarDramaticOverlay({
  ceremony,
  club,
  isUserTeam,
  muted,
  onComplete,
}: VarDramaticOverlayProps) {
  const [stage, setStage] = useState<CeremonyStage>("calling");
  const [progress, setProgress] = useState(0);
  const [subStep, setSubStep] = useState(0);

  // Stage progression: calling (0-1.3s) -> reviewing (1.3-3.4s) -> verdict (auto-resume +2.6s)
  useEffect(() => {
    setStage("calling");
    setProgress(0);
    setSubStep(0);

    if (!muted) {
      playMatchSound("offside", muted);
    }

    const tReview = setTimeout(() => setStage("reviewing"), 1300);
    const tSub1 = setTimeout(() => setSubStep(1), 1950);
    const tSub2 = setTimeout(() => setSubStep(2), 2650);
    const tVerdict = setTimeout(() => setStage("verdict"), 3400);

    const progInterval = setInterval(() => {
      setProgress((p) => Math.min(100, p + 4));
    }, 85);

    return () => {
      clearTimeout(tReview);
      clearTimeout(tSub1);
      clearTimeout(tSub2);
      clearTimeout(tVerdict);
      clearInterval(progInterval);
    };
  }, [ceremony.id, muted]);

  // Play dramatic verdict sound & auto-resume after reading time
  useEffect(() => {
    if (stage !== "verdict") return;
    setProgress(100);

    if (!muted) {
      if (ceremony.decision === "goal_disallowed") {
        playMatchSound("offside", muted);
      } else if (ceremony.decision === "goal_confirmed") {
        playMatchSound(isUserTeam ? "user_goal" : "opponent_goal", muted);
      } else if (ceremony.decision === "penalty_awarded") {
        playMatchSound("penalty", muted);
      } else if (ceremony.isRedCard) {
        playMatchSound("red_card", muted);
      } else {
        playMatchSound("foul", muted);
      }
    }

    const tAuto = setTimeout(() => onComplete(), 2700);
    return () => clearTimeout(tAuto);
  }, [stage, ceremony, isUserTeam, muted, onComplete]);

  const verdictTheme =
    ceremony.decision === "goal_disallowed"
      ? {
          border: "border-rose-500/80",
          bg: "from-rose-950 via-slate-950 to-rose-950/90",
          badge: "bg-rose-500 text-white",
          title: "GOL ANULADO!",
          Icon: XCircle,
          accent: "text-rose-400",
        }
      : ceremony.decision === "goal_confirmed"
        ? {
            border: "border-emerald-400/80",
            bg: "from-emerald-950 via-slate-950 to-emerald-950/90",
            badge: "bg-emerald-400 text-slate-950",
            title: "GOL CONFIRMADO!",
            Icon: CheckCircle2,
            accent: "text-emerald-300",
          }
        : ceremony.decision === "penalty_awarded"
          ? {
              border: "border-amber-400/80",
              bg: "from-amber-950 via-slate-950 to-amber-950/90",
              badge: "bg-amber-400 text-slate-950",
              title: "PÊNALTI MARCADO!",
              Icon: AlertTriangle,
              accent: "text-amber-300",
            }
          : {
              border: ceremony.isRedCard ? "border-rose-500/80" : "border-orange-400/80",
              bg: ceremony.isRedCard
                ? "from-rose-950 via-slate-950 to-slate-950"
                : "from-orange-950 via-slate-950 to-slate-950",
              badge: ceremony.isRedCard ? "bg-rose-500 text-white" : "bg-orange-400 text-slate-950",
              title: ceremony.isRedCard ? "CARTÃO VERMELHO!" : "FALTA CONFIRMADA!",
              Icon: ShieldAlert,
              accent: ceremony.isRedCard ? "text-rose-400" : "text-orange-300",
            };

  const reviewSteps =
    ceremony.focusKind === "offside_line"
      ? [
          "Recebendo câmeras da cabine do VAR...",
          "Traçando linha milimétrica de impedimento...",
          "Árbitro confirmando decisão final no fone...",
        ]
      : ceremony.focusKind === "goal_line"
        ? [
            "Ativando câmeras da tecnologia da linha do gol...",
            "Verificando se a bola cruzou totalmente a linha e a origem da jogada...",
            "Relógio do árbitro recebendo sinal oficial da cabine...",
          ]
        : ceremony.focusKind === "penalty_box"
          ? [
              "Isolando ângulo dentro da grande área...",
              "Analisando contato e impacto na jogada...",
              "Árbitro indo ao monitor para decisão final...",
            ]
          : [
              "Revisando lance em câmera lenta...",
              "Avaliando intensidade e risco da entrada...",
              "Árbitro preparando decisão disciplinar...",
            ];

  const isVerdict = stage === "verdict";
  const borderClass = isVerdict ? verdictTheme.border : "border-fuchsia-400/80";
  const bgClass = isVerdict
    ? verdictTheme.bg
    : "from-fuchsia-950/95 via-slate-950/95 to-indigo-950/95";

  return (
    <div
      className="fixed inset-0 z-[70] flex items-center justify-center bg-black/80 p-4 backdrop-blur-sm"
      style={{ backgroundColor: "rgba(2, 6, 23, 0.88)" }}
    >
      <div
        className={`relative w-full max-w-xl overflow-hidden rounded-3xl border-2 ${borderClass} bg-gradient-to-br ${bgClass} p-6 text-white shadow-2xl transition-all duration-300`}
        style={{ backgroundColor: isVerdict ? "#0c1220" : "#150b24" }}
      >
        {/* Top Broadcast Bar */}
        <div className="flex items-center justify-between gap-2 border-b border-white/15 pb-3">
          <div className="flex items-center gap-2">
            <span
              className={`inline-flex items-center gap-1.5 rounded-full px-3 py-1 text-[11px] font-black uppercase tracking-widest ${
                isVerdict ? verdictTheme.badge : "animate-pulse bg-fuchsia-500 text-white"
              }`}
            >
              <MonitorPlay className="h-3.5 w-3.5" />
              {isVerdict ? "DECISÃO FINAL" : "VAR · JOGO PARALISADO"}
            </span>
            <span className="font-mono text-xs font-bold text-slate-300">
              {ceremony.reviewMinute}&apos;
            </span>
          </div>
          {club && (
            <div className="flex items-center gap-2">
              <span className="hidden text-xs font-bold text-slate-200 sm:inline">
                {club.name}
              </span>
              <ClubBadge
                assetKey={club.assetKey}
                name={club.name}
                primaryColor={club.primaryColor}
                secondaryColor={club.secondaryColor}
                size={28}
              />
            </div>
          )}
        </div>

        {/* Stage Content */}
        {stage === "calling" && (
          <div className="space-y-4 py-7 text-center">
            <div className="mx-auto flex h-16 w-16 animate-pulse items-center justify-center rounded-2xl border-2 border-fuchsia-400 bg-fuchsia-500/20">
              <MonitorPlay className="h-9 w-9 text-fuchsia-300" />
            </div>
            <h2 className="text-3xl font-black tracking-tight text-fuchsia-200">
              CHAMANDO O VAR!
            </h2>
            <p className="mx-auto max-w-md text-sm text-slate-200">
              {ceremony.reviewDescription}
            </p>
          </div>
        )}

        {stage === "reviewing" && (
          <div className="space-y-4 py-5">
            {/* Stylized TV Replay Monitor */}
            <div className="relative overflow-hidden rounded-2xl border border-fuchsia-400/50 bg-emerald-950 p-3 shadow-inner">
              <svg
                viewBox="0 0 360 120"
                className="h-28 w-full rounded-lg bg-emerald-900/90"
                aria-label="Monitor de revisão do VAR"
              >
                {/* Grass stripes */}
                {[0, 1, 2, 3, 4, 5, 6, 7].map((i) => (
                  <rect
                    key={i}
                    x={i * 45}
                    y={0}
                    width={45}
                    height={120}
                    fill={i % 2 === 0 ? "rgba(22,128,61,0.35)" : "rgba(15,82,42,0.45)"}
                  />
                ))}
                {/* Penalty area */}
                <rect x={235} y={14} width={115} height={92} fill="none" stroke="rgba(255,255,255,0.75)" strokeWidth={2} />
                <rect x={305} y={36} width={45} height={48} fill="none" stroke="rgba(255,255,255,0.75)" strokeWidth={2} />
                <circle cx={275} cy={60} r={2.5} fill="#ffffff" />

                {ceremony.focusKind === "offside_line" && (
                  <>
                    {/* Animated calibration lines */}
                    <line
                      x1={232 + Math.round(progress * 0.14)}
                      y1={0}
                      x2={232 + Math.round(progress * 0.14)}
                      y2={120}
                      stroke="#38bdf8"
                      strokeWidth={2.5}
                      strokeDasharray="6 4"
                    />
                    <line
                      x1={252 - Math.round(progress * 0.08)}
                      y1={0}
                      x2={252 - Math.round(progress * 0.08)}
                      y2={120}
                      stroke="#f43f5e"
                      strokeWidth={2.5}
                    />
                    <circle cx={244} cy={52} r={6} fill="#facc15" stroke="#0f172a" strokeWidth={1.5} />
                    <circle cx={248} cy={68} r={6} fill="#38bdf8" stroke="#0f172a" strokeWidth={1.5} />
                  </>
                )}

                {ceremony.focusKind === "goal_line" && (() => {
                  const ballCx = 316 + Math.round(progress * 0.24);
                  const crossed = progress >= 55;
                  return (
                    <>
                      {/* Goal mouth & net area */}
                      <rect
                        x={330}
                        y={32}
                        width={26}
                        height={56}
                        fill="rgba(255,255,255,0.12)"
                        stroke="rgba(255,255,255,0.65)"
                        strokeWidth={1.5}
                        strokeDasharray="3 2"
                      />
                      {/* Goal line & emerald laser sensor */}
                      <line x1={330} y1={28} x2={330} y2={92} stroke="#ffffff" strokeWidth={3} />
                      <line
                        x1={330}
                        y1={28}
                        x2={330}
                        y2={92}
                        stroke="#34d399"
                        strokeWidth={crossed ? 4 : 2}
                        strokeDasharray="4 2"
                        opacity={0.9}
                      />
                      {/* Confirmation ring once ball fully crosses */}
                      {crossed && (
                        <circle
                          cx={ballCx}
                          cy={60}
                          r={14 + Math.round((progress - 55) * 0.2)}
                          fill="none"
                          stroke="#34d399"
                          strokeWidth={2.5}
                          opacity={0.85}
                        />
                      )}
                      {/* Animated soccer ball crossing the line */}
                      <circle cx={ballCx} cy={60} r={8} fill="#f8fafc" stroke="#0f172a" strokeWidth={1.5} />
                      <circle cx={ballCx} cy={60} r={2.8} fill="#0f172a" />
                      {/* Sensor readout label */}
                      <rect x={14} y={88} width={88} height={20} rx={4} fill="rgba(2,6,23,0.82)" stroke="#34d399" strokeWidth={1} />
                      <text x={58} y={102} textAnchor="middle" fill="#6ee7b7" fontSize={10} fontWeight="800" letterSpacing="1.2">
                        GOAL-LINE
                      </text>
                    </>
                  );
                })()}

                {ceremony.focusKind === "penalty_box" && (
                  <>
                    <circle
                      cx={275}
                      cy={60}
                      r={24 - Math.min(8, Math.round(progress * 0.08))}
                      fill="none"
                      stroke="#facc15"
                      strokeWidth={2.5}
                      strokeDasharray="5 3"
                    />
                    <circle cx={271} cy={58} r={6} fill="#f43f5e" stroke="#ffffff" strokeWidth={1.5} />
                    <circle cx={280} cy={63} r={6} fill="#38bdf8" stroke="#ffffff" strokeWidth={1.5} />
                  </>
                )}

                {ceremony.focusKind === "foul_replay" && (
                  <>
                    <circle
                      cx={180}
                      cy={60}
                      r={28 - Math.min(10, Math.round(progress * 0.1))}
                      fill="none"
                      stroke="#fb923c"
                      strokeWidth={2.5}
                      strokeDasharray="6 3"
                    />
                    <circle cx={173} cy={60} r={7} fill="#f43f5e" stroke="#ffffff" strokeWidth={1.5} />
                    <circle cx={187} cy={60} r={7} fill="#facc15" stroke="#0f172a" strokeWidth={1.5} />
                  </>
                )}
              </svg>

              {/* Corner REC indicator */}
              <div className="pointer-events-none absolute left-5 top-5 inline-flex items-center gap-1.5 rounded bg-black/70 px-2 py-0.5 font-mono text-[10px] font-bold text-rose-400">
                <span className="h-2 w-2 animate-ping rounded-full bg-rose-500" />
                REPLAY · CÂMERA VAR
              </div>
            </div>

            <div className="space-y-2 text-center">
              <p className="text-sm font-black text-fuchsia-200">
                {reviewSteps[subStep] ?? reviewSteps[0]}
              </p>
              <div className="mx-auto h-2 w-full max-w-sm overflow-hidden rounded-full bg-white/10">
                <div
                  className="h-full bg-gradient-to-r from-fuchsia-500 via-sky-400 to-fuchsia-400 transition-all duration-100"
                  style={{ width: `${progress}%` }}
                />
              </div>
            </div>
          </div>
        )}

        {stage === "verdict" && (
          <div className="space-y-4 py-6 text-center">
            <div className="mx-auto flex h-16 w-16 items-center justify-center rounded-2xl border border-white/20 bg-white/10">
              <verdictTheme.Icon className={`h-10 w-10 ${verdictTheme.accent}`} />
            </div>
            <h2 className={`text-3xl font-black tracking-tight sm:text-4xl ${verdictTheme.accent}`}>
              {verdictTheme.title}
            </h2>
            <p className="mx-auto max-w-md text-sm text-slate-100">
              {ceremony.verdictDescription}
            </p>
          </div>
        )}

        {/* Footer Action */}
        <div className="flex items-center justify-between border-t border-white/15 pt-3 text-xs">
          {!isVerdict ? (
            <>
              <span className="text-[11px] text-slate-300">
                Aguarde a revisão oficial da arbitragem...
              </span>
              <button
                type="button"
                onClick={() => setStage("verdict")}
                className="rounded-lg border border-white/20 bg-white/10 px-3 py-1.5 font-semibold text-white hover:bg-white/20"
              >
                Ver decisão agora
              </button>
            </>
          ) : (
            <>
              <span className="text-[11px] text-slate-300">
                Retomando a partida automaticamente...
              </span>
              <button
                type="button"
                onClick={onComplete}
                className="inline-flex items-center gap-1.5 rounded-xl bg-white px-4 py-2 font-black text-slate-950 hover:bg-slate-200"
              >
                <Play className="h-3.5 w-3.5 fill-current" />
                Continuar Partida
              </button>
            </>
          )}
        </div>
      </div>
    </div>
  );
}

