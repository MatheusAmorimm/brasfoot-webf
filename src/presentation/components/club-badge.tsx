"use client";

import { useState } from "react";
import { getRefAssetUrl } from "@/presentation/lib/assets-url";

interface ClubBadgeProps {
  readonly assetKey?: string;
  readonly name: string;
  readonly primaryColor?: string;
  readonly secondaryColor?: string;
  readonly size?: number;
  readonly variant?: "escudo" | "camisa";
}

export function ClubBadge({
  assetKey,
  name,
  primaryColor = "#16a34a",
  secondaryColor = "#ffffff",
  size = 32,
  variant = "escudo",
}: ClubBadgeProps) {
  const [failed, setFailed] = useState(false);
  const src =
    assetKey && !failed
      ? getRefAssetUrl(`${variant === "camisa" ? "camisas" : "escudos"}/${assetKey}.png`)
      : null;

  if (src) {
    return (
      // eslint-disable-next-line @next/next/no-img-element
      <img
        src={src}
        alt={name}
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

  const initials = name
    .replace(/[^A-Za-zÀ-ÿ0-9 ]/g, "")
    .split(/\s+/)
    .slice(0, 2)
    .map((w) => w[0]?.toUpperCase() ?? "")
    .join("");

  return (
    <svg
      width={size}
      height={size}
      viewBox="0 0 36 36"
      aria-label={name}
      className="shrink-0"
    >
      <path
        d="M18 2 L32 7 V19 C32 27 25.5 32 18 34 C10.5 32 4 27 4 19 V7 Z"
        fill={primaryColor}
        stroke={secondaryColor}
        strokeWidth="2.5"
      />
      <text
        x="18"
        y="22"
        textAnchor="middle"
        fontSize="11"
        fontWeight="700"
        fill={secondaryColor}
      >
        {initials || "FC"}
      </text>
    </svg>
  );
}

