"use client";

import { useState } from "react";
import { Award, Trophy } from "lucide-react";

const AWARD_IMAGE_SLUGS: Readonly<Record<string, string>> = {
  ballon_dor: "ballon-dor",
  fifa_the_best: "fifa-the-best",
  puskas: "puskas",
  golden_shoe: "golden-shoe",
  golden_glove: "golden-glove",
};

const AVAILABLE_FLAG_CODES = new Set([
  "ALE", "ARG", "AUS", "BEL", "BRA", "CAM", "CAN", "CHI",
  "COL", "COR", "CRO", "DIN", "EGI", "EQU", "ESP", "EUA",
  "FRA", "HOL", "ING", "ITA", "JAP", "MAR", "MEX", "NIG",
  "PAR", "PER", "POL", "POR", "SEN", "SUE", "SUI", "URU",
]);

interface CountryFlagProps {
  readonly code: string;
  readonly name?: string;
  readonly size?: number;
}

export function CountryFlag({ code, name, size = 20 }: CountryFlagProps) {
  const [failed, setFailed] = useState(false);
  const upper = code.toUpperCase();
  const height = Math.round(size * 0.72);

  if (!failed && AVAILABLE_FLAG_CODES.has(upper)) {
    return (
      // eslint-disable-next-line @next/next/no-img-element
      <img
        src={`/assets/flags/${upper}.png`}
        alt={name ?? upper}
        width={size}
        height={height}
        loading="lazy"
        decoding="async"
        onError={() => setFailed(true)}
        className="inline-block shrink-0 rounded-[2px] border border-white/15 object-cover"
        style={{ width: size, height }}
      />
    );
  }

  return (
    <span
      title={name ?? upper}
      className="inline-flex shrink-0 items-center justify-center rounded-[3px] border border-[var(--border-subtle)] bg-[var(--bg-elevated)] px-1 font-mono text-[9px] font-bold text-[var(--text-secondary)]"
      style={{ minWidth: size, height }}
    >
      {upper.slice(0, 3)}
    </span>
  );
}

interface StadiumPreviewProps {
  readonly level: number;
  readonly name: string;
  readonly capacity: number;
}

export function StadiumPreview({ level, name, capacity }: StadiumPreviewProps) {
  const clamped = Math.min(5, Math.max(1, level));
  const [src, setSrc] = useState(`/assets/stadiums/level-${clamped}.jpg`);

  return (
    <div className="relative h-28 w-full overflow-hidden rounded-xl border border-white/10">
      {/* eslint-disable-next-line @next/next/no-img-element */}
      <img
        src={src}
        alt={name}
        onError={() => setSrc("/assets/backgrounds/hero-stadium.jpg")}
        className="h-full w-full object-cover"
      />
      <div className="absolute inset-0 bg-gradient-to-t from-slate-950/90 via-slate-950/35 to-transparent" />
      <div className="absolute bottom-2 left-3 right-3 flex items-end justify-between text-white">
        <div className="min-w-0">
          <p className="truncate text-xs font-black">{name}</p>
          <p className="text-[10px] text-slate-300">
            {capacity.toLocaleString("pt-BR")} lugares
          </p>
        </div>
        <span className="shrink-0 rounded-full border border-amber-400/40 bg-amber-500/20 px-2 py-0.5 text-[10px] font-bold text-amber-300">
          Arena Nível {clamped}/5
        </span>
      </div>
    </div>
  );
}

interface AwardBadgeIconProps {
  readonly awardType: string;
  readonly size?: number;
}

export function AwardBadgeIcon({ awardType, size = 28 }: AwardBadgeIconProps) {
  const [failed, setFailed] = useState(false);
  const slug = AWARD_IMAGE_SLUGS[awardType];

  if (slug && !failed) {
    return (
      // eslint-disable-next-line @next/next/no-img-element
      <img
        src={`/assets/awards/${slug}.png`}
        alt={awardType}
        width={size}
        height={size}
        loading="lazy"
        decoding="async"
        onError={() => setFailed(true)}
        className="shrink-0 object-contain"
        style={{ width: size, height: size }}
      />
    );
  }

  const isGlobal = slug !== undefined;
  const Icon = isGlobal ? Trophy : Award;
  return (
    <Icon
      className={isGlobal ? "shrink-0 text-amber-400" : "shrink-0 text-[var(--accent-primary)]"}
      style={{ width: Math.max(16, Math.round(size * 0.7)), height: Math.max(16, Math.round(size * 0.7)) }}
    />
  );
}

