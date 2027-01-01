"use client";

import { useEffect, useState } from "react";
import { Shield, Target } from "lucide-react";
import type { Club } from "@/domain/entities/club";
import type {
  PenaltyMissVariant,
  PenaltySide,
  PenaltyTargetZone,
} from "@/domain/types/enums";

export type PenaltyScenePhase = "choose" | "runup" | "flight" | "impact";

interface PenaltyGoalSceneProps {
  readonly side: PenaltySide;
  readonly phase: PenaltyScenePhase;
  readonly selectedZone: PenaltyTargetZone | null;
  readonly kickerZone: PenaltyTargetZone | null;
  readonly keeperZone: PenaltyTargetZone | null;
  readonly outcome: "goal" | "saved" | "missed" | null;
  readonly missVariant: PenaltyMissVariant | null;
  readonly kickerClub: Club;
  readonly defendingClub: Club;
  readonly kickerName: string;
  readonly keeperName: string;
  readonly onSelectZone: (zone: PenaltyTargetZone) => void;
  readonly onDoubleClickZone?: (zone: PenaltyTargetZone) => void;
}

interface ZoneMeta {
  readonly id: PenaltyTargetZone;
  readonly x: number;
  readonly y: number;
  readonly label: string;
  readonly shortLabel: string;
}

// Center button sits cleanly above the goalkeeper's head (cy=160) and below crossbar (y=76).
const ZONE_META: readonly ZoneMeta[] = [
  { id: "top_left", x: 168, y: 112, label: "Ângulo Esq.", shortLabel: "Sup. Esq." },
  { id: "bottom_left", x: 168, y: 202, label: "Inf. Esq.", shortLabel: "Inf. Esq." },
  { id: "center", x: 320, y: 104, label: "Meio", shortLabel: "Meio" },
  { id: "top_right", x: 472, y: 112, label: "Ângulo Dir.", shortLabel: "Sup. Dir." },
  { id: "bottom_right", x: 472, y: 202, label: "Inf. Dir.", shortLabel: "Inf. Dir." },
];

const ZONE_COORDS: Record<PenaltyTargetZone, { readonly x: number; readonly y: number }> = {
  top_left: { x: 168, y: 112 },
  bottom_left: { x: 168, y: 202 },
  center: { x: 320, y: 104 },
  top_right: { x: 472, y: 112 },
  bottom_right: { x: 472, y: 202 },
};

interface KeeperPose {
  readonly dx: number;
  readonly dy: number;
  readonly rot: number;
  readonly scaleX: number;
  readonly scaleY: number;
  readonly armLift: number;
}

const KEEPER_IDLE: KeeperPose = {
  dx: 0,
  dy: 0,
  rot: 0,
  scaleX: 1,
  scaleY: 1,
  armLift: 0,
};

const KEEPER_CROUCH: KeeperPose = {
  dx: 0,
  dy: 8,
  rot: 0,
  scaleX: 1.04,
  scaleY: 0.94,
  armLift: 6,
};

const KEEPER_DIVE_TARGET: Record<PenaltyTargetZone, KeeperPose> = {
  top_left: { dx: -136, dy: -66, rot: -62, scaleX: 1.04, scaleY: 1.04, armLift: -28 },
  bottom_left: { dx: -144, dy: 14, rot: -84, scaleX: 1.05, scaleY: 1.02, armLift: -18 },
  center: { dx: 0, dy: -26, rot: 0, scaleX: 1.08, scaleY: 1.08, armLift: -32 },
  top_right: { dx: 136, dy: -66, rot: 62, scaleX: 1.04, scaleY: 1.04, armLift: -28 },
  bottom_right: { dx: 144, dy: 14, rot: 84, scaleX: 1.05, scaleY: 1.02, armLift: -18 },
};

const BALL_START = { x: 320, y: 330 };

function getBallTarget(
  kickerZone: PenaltyTargetZone | null,
  outcome: "goal" | "saved" | "missed" | null,
  missVariant: PenaltyMissVariant | null,
): { readonly x: number; readonly y: number } {
  if (outcome === "missed" && missVariant) {
    if (missVariant === "over_bar") return { x: 320, y: 34 };
    if (missVariant === "hit_post_left") return { x: 118, y: 122 };
    return { x: 522, y: 122 };
  }
  if (kickerZone) return ZONE_COORDS[kickerZone];
  return ZONE_COORDS.center;
}

function getReboundTarget(
  start: { readonly x: number; readonly y: number },
  outcome: "goal" | "saved" | "missed" | null,
  missVariant: PenaltyMissVariant | null,
): { readonly x: number; readonly y: number; readonly scale: number } {
  if (outcome === "goal") {
    return {
      x: start.x + (start.x < 320 ? 12 : start.x > 320 ? -12 : 0),
      y: 224,
      scale: 0.44,
    };
  }
  if (outcome === "saved") {
    const dir = start.x < 320 ? -1 : start.x > 320 ? 1 : -1;
    return { x: start.x + dir * 74, y: Math.min(258, start.y + 52), scale: 0.56 };
  }
  if (missVariant === "over_bar") {
    return { x: start.x + 28, y: -14, scale: 0.34 };
  }
  const postDir = missVariant === "hit_post_left" ? -1 : 1;
  return { x: start.x + postDir * 78, y: start.y + 66, scale: 0.62 };
}

function resolveKeeperJerseyColor(club: Club): string {
  const sec = (club.secondaryColor || "").toLowerCase();
  const pri = (club.primaryColor || "").toLowerCase();
  if (sec && sec !== "#ffffff" && sec !== "#fff" && sec !== pri) {
    return club.secondaryColor;
  }
  return pri.startsWith("#10b") || pri.startsWith("#16a") || pri.startsWith("#22c")
    ? "#38bdf8"
    : "#a3e635";
}

function easeOutCubic(t: number): number {
  return 1 - Math.pow(1 - t, 3);
}

function lerp(a: number, b: number, t: number): number {
  return a + (b - a) * t;
}

function lerpKeeper(from: KeeperPose, to: KeeperPose, t: number): KeeperPose {
  return {
    dx: lerp(from.dx, to.dx, t),
    dy: lerp(from.dy, to.dy, t),
    rot: lerp(from.rot, to.rot, t),
    scaleX: lerp(from.scaleX, to.scaleX, t),
    scaleY: lerp(from.scaleY, to.scaleY, t),
    armLift: lerp(from.armLift, to.armLift, t),
  };
}

interface BallState {
  readonly x: number;
  readonly y: number;
  readonly scale: number;
  readonly rot: number;
  readonly shadowY: number;
  readonly shadowOpacity: number;
}

interface AnimState {
  readonly ball: BallState;
  readonly keeper: KeeperPose;
  readonly trailPoints: string;
  readonly showTrail: boolean;
}

const REST_BALL: BallState = {
  x: BALL_START.x,
  y: BALL_START.y,
  scale: 1.04,
  rot: 0,
  shadowY: BALL_START.y + 14,
  shadowOpacity: 0.52,
};

const REST_ANIM: AnimState = {
  ball: REST_BALL,
  keeper: KEEPER_IDLE,
  trailPoints: "",
  showTrail: false,
};

export function PenaltyGoalScene({
  side,
  phase,
  selectedZone,
  kickerZone,
  keeperZone,
  outcome,
  missVariant,
  kickerClub,
  defendingClub,
  kickerName,
  keeperName,
  onSelectZone,
  onDoubleClickZone,
}: PenaltyGoalSceneProps) {
  const [anim, setAnim] = useState<AnimState>(REST_ANIM);

  useEffect(() => {
    if (phase === "choose") {
      setAnim(REST_ANIM);
      return;
    }

    if (phase === "runup") {
      setAnim({
        ball: REST_BALL,
        keeper: KEEPER_CROUCH,
        trailPoints: "",
        showTrail: false,
      });
      return;
    }

    const target = getBallTarget(kickerZone, outcome, missVariant);
    const diveTarget = keeperZone ? KEEPER_DIVE_TARGET[keeperZone] : KEEPER_IDLE;
    let rafId = 0;
    let firstTs: number | null = null;

    if (phase === "flight") {
      const duration = 780;
      const arcHeight = outcome === "missed" && missVariant === "over_bar" ? 64 : 40;
      const trailSamples: string[] = [];

      const tick = (now: number) => {
        if (firstTs === null) firstTs = now;
        const raw = Math.min(1, (now - firstTs) / duration);
        const t = easeOutCubic(raw);
        const x = lerp(BALL_START.x, target.x, t);
        const y = lerp(BALL_START.y, target.y, t) - Math.sin(raw * Math.PI) * arcHeight;
        const scale = lerp(1.04, 0.48, t);
        const rot = 720 * t;
        const shadowY = lerp(BALL_START.y + 14, 240, t);
        const shadowOpacity = lerp(0.52, 0.25, t);

        trailSamples.push(`${x.toFixed(1)},${y.toFixed(1)}`);
        if (trailSamples.length > 14) trailSamples.shift();

        setAnim({
          ball: { x, y, scale, rot, shadowY, shadowOpacity },
          keeper: lerpKeeper(KEEPER_CROUCH, diveTarget, t),
          trailPoints: trailSamples.join(" "),
          showTrail: trailSamples.length > 1,
        });

        if (raw < 1) {
          rafId = requestAnimationFrame(tick);
        }
      };

      rafId = requestAnimationFrame(tick);
      return () => cancelAnimationFrame(rafId);
    }

    // phase === "impact": keeper stays landed while ball follows through
    const rebound = getReboundTarget(target, outcome, missVariant);
    const duration = 520;

    const tick = (now: number) => {
      if (firstTs === null) firstTs = now;
      const raw = Math.min(1, (now - firstTs) / duration);
      const t = easeOutCubic(raw);
      const x = lerp(target.x, rebound.x, t);
      const y = lerp(target.y, rebound.y, t);
      const scale = lerp(0.48, rebound.scale, t);
      const rot = 720 + 280 * t;
      const shadowY = lerp(240, outcome === "goal" ? 240 : 258, t);

      setAnim({
        ball: {
          x,
          y,
          scale,
          rot,
          shadowY,
          shadowOpacity: outcome === "missed" && missVariant === "over_bar" ? 0 : 0.26,
        },
        keeper: diveTarget,
        trailPoints: "",
        showTrail: false,
      });

      if (raw < 1) {
        rafId = requestAnimationFrame(tick);
      }
    };

    rafId = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(rafId);
  }, [phase, kickerZone, keeperZone, outcome, missVariant]);

  const { ball, keeper } = anim;
  const gkJersey = resolveKeeperJerseyColor(defendingClub);
  const keeperSvgTransform = `translate(${320 + keeper.dx}, ${214 + keeper.dy}) rotate(${keeper.rot}) scale(${keeper.scaleX}, ${keeper.scaleY}) translate(-320, -214)`;

  const impactCoords = getBallTarget(kickerZone, outcome, missVariant);
  const isGoal = phase === "impact" && outcome === "goal";
  const isSaved = phase === "impact" && outcome === "saved";
  const isMissed = phase === "impact" && outcome === "missed";
  const isPost = isMissed && (missVariant === "hit_post_left" || missVariant === "hit_post_right");

  const stampText = isGoal
    ? "GOOOOOL!"
    : isSaved
      ? "DEFENDEU!!"
      : isPost
        ? "NA TRAVE!"
        : "PARA FORA!";

  const stampColorClass = isGoal
    ? side === "for"
      ? "border-emerald-300 bg-emerald-500/90 text-slate-950"
      : "border-rose-300 bg-rose-600/90 text-white"
    : isSaved
      ? side === "against"
        ? "border-emerald-300 bg-emerald-500/90 text-slate-950"
        : "border-amber-300 bg-amber-500/90 text-slate-950"
      : "border-slate-300 bg-slate-800/95 text-white";

  const isAttack = side === "for";

  return (
    <div className="relative w-full overflow-hidden rounded-2xl border border-white/15 bg-slate-950 shadow-2xl select-none">
      <div className="relative aspect-[16/9] w-full">
        <svg
          viewBox="0 0 640 360"
          className="block h-full w-full"
          aria-label="Campo e gol para cobrança de pênalti"
        >
          <defs>
            <linearGradient id="penSky" x1="0" y1="0" x2="0" y2="1">
              <stop offset="0%" stopColor="#050b18" />
              <stop offset="55%" stopColor="#0e1b33" />
              <stop offset="100%" stopColor="#162944" />
            </linearGradient>
            <radialGradient id="penLightL" cx="50%" cy="50%" r="50%">
              <stop offset="0%" stopColor="#fef9c3" stopOpacity="0.45" />
              <stop offset="100%" stopColor="#fef9c3" stopOpacity="0" />
            </radialGradient>
            <linearGradient id="penPitch" x1="0" y1="0" x2="0" y2="1">
              <stop offset="0%" stopColor="#166534" />
              <stop offset="45%" stopColor="#15803d" />
              <stop offset="100%" stopColor="#14532d" />
            </linearGradient>
            <linearGradient id="penNetBg" x1="0" y1="0" x2="0" y2="1">
              <stop offset="0%" stopColor="#020617" stopOpacity="0.72" />
              <stop offset="100%" stopColor="#0f172a" stopOpacity="0.42" />
            </linearGradient>
            <pattern id="penNetGrid" width="16" height="16" patternUnits="userSpaceOnUse">
              <path d="M 16 0 L 0 0 0 16" fill="none" stroke="rgba(255,255,255,0.28)" strokeWidth="1" />
            </pattern>
            <radialGradient id="penGoalFlash" cx="50%" cy="50%" r="50%">
              <stop offset="0%" stopColor={isAttack ? "#34d399" : "#fb7185"} stopOpacity="0.65" />
              <stop offset="100%" stopColor={isAttack ? "#34d399" : "#fb7185"} stopOpacity="0" />
            </radialGradient>
          </defs>

          {/* Night sky & stands */}
          <rect x="0" y="0" width="640" height="240" fill="url(#penSky)" />
          <ellipse cx="90" cy="36" rx="115" ry="70" fill="url(#penLightL)" />
          <ellipse cx="550" cy="36" rx="115" ry="70" fill="url(#penLightL)" />
          <circle cx="88" cy="28" r="10" fill="#fef9c3" opacity="0.92" />
          <circle cx="552" cy="28" r="10" fill="#fef9c3" opacity="0.92" />

          {/* Blurred crowd tiers */}
          <path d="M0 112 Q320 96 640 112 L640 202 L0 202 Z" fill="#1e293b" opacity="0.75" />
          <path d="M0 144 Q320 132 640 144 L640 202 L0 202 Z" fill="#0f172a" opacity="0.82" />
          <rect x="0" y="196" width="640" height="18" fill="#0f172a" />
          <line x1="0" y1="197" x2="640" y2="197" stroke={isAttack ? "#f59e0b" : "#f43f5e"} strokeWidth="2" opacity="0.65" />
          <text x="58" y="209" fill="#94a3b8" fontSize="9" fontWeight="800" letterSpacing="1.2">
            {kickerClub.name.slice(0, 14).toUpperCase()}
          </text>
          <text x="582" y="209" textAnchor="end" fill="#94a3b8" fontSize="9" fontWeight="800" letterSpacing="1.2">
            {defendingClub.name.slice(0, 14).toUpperCase()}
          </text>

          {/* Perspective striped pitch */}
          <rect x="0" y="214" width="640" height="146" fill="url(#penPitch)" />
          <polygon points="0,238 640,238 640,264 0,264" fill="#166534" opacity="0.45" />
          <polygon points="0,292 640,292 640,328 0,328" fill="#166534" opacity="0.42" />

          {/* Pitch markings */}
          <line x1="0" y1="238" x2="640" y2="238" stroke="rgba(255,255,255,0.88)" strokeWidth="3" />
          <polygon points="108,238 532,238 616,360 24,360" fill="none" stroke="rgba(255,255,255,0.5)" strokeWidth="2.5" />
          <polygon points="178,238 462,238 492,282 148,282" fill="none" stroke="rgba(255,255,255,0.72)" strokeWidth="2.5" />
          {/* Penalty spot */}
          <ellipse cx="320" cy="336" rx="10" ry="3.5" fill="rgba(255,255,255,0.88)" />

          {/* Goal back net & 3D depth */}
          <polygon points="130,86 510,86 522,238 118,238" fill="url(#penNetBg)" />
          <polygon points="130,86 510,86 522,238 118,238" fill="url(#penNetGrid)" />
          <polygon points="118,76 130,86 118,238" fill="rgba(255,255,255,0.08)" />
          <polygon points="522,76 510,86 522,238" fill="rgba(255,255,255,0.08)" />

          {/* Net ripple / flash on goal */}
          {isGoal && (
            <>
              <circle cx={impactCoords.x} cy={impactCoords.y} r="72" fill="url(#penGoalFlash)" className="animate-ping" />
              <ellipse
                cx={impactCoords.x}
                cy={impactCoords.y}
                rx="34"
                ry="26"
                fill="none"
                stroke="#ffffff"
                strokeWidth="2.5"
                opacity="0.7"
              />
            </>
          )}

          {/* Goal frame posts & crossbar */}
          <line x1="118" y1="238" x2="118" y2="76" stroke="#f8fafc" strokeWidth="9" strokeLinecap="round" />
          <line x1="522" y1="238" x2="522" y2="76" stroke="#f8fafc" strokeWidth="9" strokeLinecap="round" />
          <line x1="118" y1="76" x2="522" y2="76" stroke="#f8fafc" strokeWidth="9" strokeLinecap="round" />
          <line x1="118" y1="238" x2="118" y2="76" stroke="#cbd5e1" strokeWidth="2" />
          <line x1="522" y1="238" x2="522" y2="76" stroke="#cbd5e1" strokeWidth="2" />
          <line x1="118" y1="76" x2="522" y2="76" stroke="#cbd5e1" strokeWidth="2" />

          {/* Articulated Goalkeeper — native SVG transform for reliable cross-browser dives */}
          <g transform={keeperSvgTransform}>
            {/* Ground shadow */}
            <ellipse cx="320" cy="240" rx="22" ry="6" fill="#000000" opacity="0.4" />
            {/* Legs & socks */}
            <rect x="307" y="214" width="9" height="24" rx="4" fill="#0f172a" />
            <rect x="324" y="214" width="9" height="24" rx="4" fill="#0f172a" />
            <rect x="307" y="224" width="9" height="12" rx="2" fill={gkJersey} />
            <rect x="324" y="224" width="9" height="12" rx="2" fill={gkJersey} />
            {/* Boots */}
            <ellipse cx="310" cy="238" rx="6" ry="3.5" fill="#1e293b" />
            <ellipse cx="330" cy="238" rx="6" ry="3.5" fill="#1e293b" />
            {/* Shorts */}
            <rect x="303" y="202" width="34" height="14" rx="4" fill="#0f172a" />
            {/* Torso */}
            <path d="M298 174 L342 174 L338 204 L302 204 Z" fill={gkJersey} stroke="#0f172a" strokeWidth="1.5" />
            <text x="320" y="195" textAnchor="middle" fill="#0f172a" fontSize="13" fontWeight="900">
              1
            </text>
            {/* Outstretched arms + bright gloves */}
            <line x1="299" y1="180" x2="269" y2={162 + keeper.armLift} stroke={gkJersey} strokeWidth="9" strokeLinecap="round" />
            <line x1="341" y1="180" x2="371" y2={162 + keeper.armLift} stroke={gkJersey} strokeWidth="9" strokeLinecap="round" />
            <circle cx="266" cy={160 + keeper.armLift} r="7.5" fill="#f8fafc" stroke="#0f172a" strokeWidth="1.5" />
            <circle cx="374" cy={160 + keeper.armLift} r="7.5" fill="#f8fafc" stroke="#0f172a" strokeWidth="1.5" />
            {/* Head */}
            <circle cx="320" cy="160" r="12" fill="#e5b899" stroke="#0f172a" strokeWidth="1.5" />
            <path d="M308 158 Q320 144 332 158" fill="#1e293b" />
          </g>

          {/* Save glove shockwave or post spark */}
          {isSaved && (
            <circle
              cx={impactCoords.x}
              cy={impactCoords.y}
              r="28"
              fill="none"
              stroke={side === "against" ? "#34d399" : "#fbbf24"}
              strokeWidth="4"
              className="animate-ping"
            />
          )}
          {isPost && (
            <g>
              <circle cx={impactCoords.x} cy={impactCoords.y} r="18" fill="#fef08a" opacity="0.85" className="animate-ping" />
              <circle cx={impactCoords.x} cy={impactCoords.y} r="7" fill="#ffffff" />
            </g>
          )}

          {/* Ball pulse ring during runup */}
          {phase === "runup" && (
            <circle
              cx={BALL_START.x}
              cy={BALL_START.y}
              r="20"
              fill="none"
              stroke={isAttack ? "#fbbf24" : "#22d3ee"}
              strokeWidth="2.5"
              opacity="0.7"
              className="animate-ping"
            />
          )}

          {/* Glowing ball trajectory trail during flight */}
          {anim.showTrail && (
            <polyline
              points={anim.trailPoints}
              fill="none"
              stroke={isAttack ? "#fde68a" : "#67e8f9"}
              strokeWidth="5"
              strokeLinecap="round"
              strokeLinejoin="round"
              opacity="0.55"
            />
          )}

          {/* Ball dynamic shadow */}
          <ellipse
            cx={ball.x}
            cy={ball.shadowY}
            rx={17 * ball.scale}
            ry={5.5 * ball.scale}
            fill="#000000"
            opacity={ball.shadowOpacity}
          />

          {/* Soccer ball */}
          <g transform={`translate(${ball.x}, ${ball.y}) scale(${ball.scale}) rotate(${ball.rot})`}>
            <circle cx="0" cy="0" r="15" fill="#f8fafc" stroke="#0f172a" strokeWidth="2" />
            <polygon points="0,-6 6,-1.5 3.8,5 -3.8,5 -6,-1.5" fill="#0f172a" />
            <path d="M0,-6 L0,-14 M6,-1.5 L13,-4.5 M3.8,5 L8.5,12 M-3.8,5 L-8.5,12 M-6,-1.5 L-13,-4.5" stroke="#0f172a" strokeWidth="1.8" />
          </g>
        </svg>

        {/* Interactive target buttons during choose phase */}
        {phase === "choose" &&
          ZONE_META.map((zone) => {
            const isSelected = selectedZone === zone.id;
            return (
              <button
                key={zone.id}
                type="button"
                onClick={() => onSelectZone(zone.id)}
                onDoubleClick={() => onDoubleClickZone?.(zone.id)}
                style={{
                  left: `${(zone.x / 640) * 100}%`,
                  top: `${(zone.y / 360) * 100}%`,
                }}
                aria-label={`${isAttack ? "Chutar no" : "Pular no"} ${zone.label}`}
                className={`group absolute -translate-x-1/2 -translate-y-1/2 flex flex-col items-center gap-0.5 rounded-full border-2 px-2.5 py-2 text-[10px] font-black uppercase tracking-wide backdrop-blur-sm transition-all duration-150 ${
                  isSelected
                    ? isAttack
                      ? "scale-110 border-amber-300 bg-amber-400/90 text-slate-950 shadow-[0_0_24px_rgba(251,191,36,0.75)]"
                      : "scale-110 border-cyan-200 bg-cyan-400/90 text-slate-950 shadow-[0_0_24px_rgba(34,211,238,0.75)]"
                    : isAttack
                      ? "border-amber-300/75 bg-slate-950/60 text-amber-200 hover:scale-105 hover:border-amber-300 hover:bg-amber-400/30"
                      : "border-cyan-300/75 bg-slate-950/60 text-cyan-200 hover:scale-105 hover:border-cyan-300 hover:bg-cyan-400/30"
                }`}
              >
                {isAttack ? (
                  <Target className="h-4 w-4" />
                ) : (
                  <Shield className="h-4 w-4" />
                )}
                <span className="whitespace-nowrap text-[9px] leading-none">
                  {zone.shortLabel}
                </span>
              </button>
            );
          })}

        {/* Corner labels footer inside scene */}
        <div className="pointer-events-none absolute inset-x-0 bottom-2 flex items-center justify-between px-4 text-[10px] font-bold">
          <span className="rounded-full bg-black/65 px-2.5 py-1 text-white/90 backdrop-blur-sm">
            Cobrador: <strong className="text-amber-300">{kickerName}</strong>
          </span>
          <span className="rounded-full bg-black/65 px-2.5 py-1 text-white/90 backdrop-blur-sm">
            Goleiro: <strong className="text-cyan-300">{keeperName}</strong>
          </span>
        </div>

        {/* Dramatic result stamp */}
        {phase === "impact" && outcome && (
          <div className="pointer-events-none absolute inset-x-0 top-5 flex justify-center">
            <div
              className={`rounded-2xl border-2 px-6 py-2 text-2xl font-black uppercase tracking-widest shadow-2xl animate-bounce ${stampColorClass}`}
            >
              {stampText}
            </div>
          </div>
        )}
      </div>
    </div>
  );
}
