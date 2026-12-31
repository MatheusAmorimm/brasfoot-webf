"use client";

import { useEffect, useRef } from "react";
import type { Club } from "@/domain/entities/club";
import type { MatchWeatherSnapshot } from "@/domain/entities/fixture";

interface MatchPitchCanvasProps {
  readonly homeClub: Club;
  readonly awayClub: Club;
  readonly weather: MatchWeatherSnapshot;
  readonly minute: number;
  readonly goalFlash: boolean;
  readonly attackingSide?: "home" | "away" | "neutral";
}

interface Particle {
  x: number;
  y: number;
  vx: number;
  vy: number;
  size: number;
  color: string;
}

const HOME_FORM = [
  [0.06, 0.5],
  [0.18, 0.2], [0.18, 0.4], [0.18, 0.6], [0.18, 0.8],
  [0.32, 0.28], [0.32, 0.5], [0.32, 0.72],
  [0.44, 0.25], [0.46, 0.5], [0.44, 0.75],
] as const;

const AWAY_FORM = [
  [0.94, 0.5],
  [0.82, 0.2], [0.82, 0.4], [0.82, 0.6], [0.82, 0.8],
  [0.68, 0.28], [0.68, 0.5], [0.68, 0.72],
  [0.56, 0.25], [0.54, 0.5], [0.56, 0.75],
] as const;

export function MatchPitchCanvas({
  homeClub,
  awayClub,
  weather,
  minute,
  goalFlash,
  attackingSide = "neutral",
}: MatchPitchCanvasProps) {
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const minuteRef = useRef(minute);
  const flashRef = useRef(goalFlash);
  const attackRef = useRef(attackingSide);
  minuteRef.current = minute;
  flashRef.current = goalFlash;
  attackRef.current = attackingSide;

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext("2d");
    if (!ctx) return;

    const width = canvas.width;
    const height = canvas.height;
    const particles: Particle[] = [];

    const isRain = weather.type === "rain" || weather.type === "heavy_rain";
    const isSnow = weather.type === "snow";
    const isWind = weather.type === "wind";
    const pCount =
      weather.type === "heavy_rain" ? 95 : isRain ? 50 : isSnow ? 70 : isWind ? 28 : 0;

    for (let i = 0; i < pCount; i++) {
      particles.push({
        x: Math.random() * width,
        y: Math.random() * height,
        vx: isRain ? -1.8 : isWind ? 5.2 : 0.4,
        vy: isRain ? (weather.type === "heavy_rain" ? 7.5 : 5.2) : isSnow ? 1.15 : 0.3,
        size: isSnow ? 2 + Math.random() * 2.5 : isRain ? 8 + Math.random() * 6 : 16,
        color: isSnow ? "rgba(255,255,255,0.85)" : "rgba(186,230,253,0.55)",
      });
    }

    const confetti: Particle[] = [];
    let rafId = 0;
    let tick = 0;

    // Optional photographic grass texture & ball sprite loaded asynchronously
    let grassPattern: CanvasPattern | null = null;
    const grassImg = new Image();
    grassImg.src = "/assets/pitch/grass-texture.png";
    grassImg.onload = () => {
      try {
        grassPattern = ctx.createPattern(grassImg, "repeat");
      } catch {
        grassPattern = null;
      }
    };

    let ballReady = false;
    const ballImg = new Image();
    ballImg.src = "/assets/pitch/ball.png";
    ballImg.onload = () => {
      ballReady = true;
    };

    const draw = () => {
      tick += 1;
      const m = minuteRef.current;
      const attackBias =
        attackRef.current === "home" ? 0.14 : attackRef.current === "away" ? -0.14 : 0;
      const shadowDx = weather.timeOfDay === "day" ? 3 : weather.timeOfDay === "dusk" ? 6 : 2;
      const shadowDy = weather.timeOfDay === "day" ? 4 : weather.timeOfDay === "dusk" ? 3 : 2;

      // Base grass texture pattern + mowed stripes overlay
      if (grassPattern) {
        ctx.fillStyle = grassPattern;
        ctx.fillRect(0, 0, width, height);
      }
      const stripeCount = 12;
      const stripeW = width / stripeCount;
      for (let i = 0; i < stripeCount; i++) {
        if (grassPattern) {
          ctx.fillStyle =
            weather.type === "snow"
              ? i % 2 === 0 ? "rgba(77,124,95,0.45)" : "rgba(68,112,85,0.55)"
              : i % 2 === 0 ? "rgba(22,128,61,0.32)" : "rgba(15,82,42,0.42)";
        } else {
          ctx.fillStyle =
            weather.type === "snow"
              ? i % 2 === 0 ? "#4d7c5f" : "#447055"
              : i % 2 === 0 ? "#16803d" : "#156d35";
        }
        ctx.fillRect(i * stripeW, 0, stripeW + 1, height);
      }

      if (isSnow) {
        ctx.fillStyle = "rgba(241, 245, 249, 0.2)";
        ctx.fillRect(0, 0, width, height);
      } else if (weather.type === "extreme_heat") {
        ctx.fillStyle = "rgba(251, 146, 60, 0.1)";
        ctx.fillRect(0, 0, width, height);
      }

      // Wet puddle glints during rain
      if (isRain) {
        ctx.fillStyle = "rgba(186, 230, 253, 0.12)";
        ctx.beginPath();
        ctx.ellipse(width * 0.28, height * 0.34, 28, 12, 0.2, 0, Math.PI * 2);
        ctx.ellipse(width * 0.72, height * 0.68, 32, 14, -0.1, 0, Math.PI * 2);
        ctx.fill();
      }

      // Pitch wear patches
      if (homeClub.pitchCondition < 80) {
        ctx.fillStyle = `rgba(120, 82, 42, ${Math.min(0.4, (80 - homeClub.pitchCondition) / 140)})`;
        ctx.beginPath();
        ctx.ellipse(width * 0.5, height * 0.5, 58, 30, 0, 0, Math.PI * 2);
        ctx.ellipse(width * 0.12, height * 0.5, 24, 34, 0, 0, Math.PI * 2);
        ctx.ellipse(width * 0.88, height * 0.5, 24, 34, 0, 0, Math.PI * 2);
        ctx.fill();
      }

      // Pitch lines
      const pad = 16;
      ctx.strokeStyle = "rgba(255,255,255,0.8)";
      ctx.lineWidth = 2;
      ctx.strokeRect(pad, pad, width - pad * 2, height - pad * 2);
      ctx.beginPath();
      ctx.moveTo(width / 2, pad);
      ctx.lineTo(width / 2, height - pad);
      ctx.stroke();
      ctx.beginPath();
      ctx.arc(width / 2, height / 2, 34, 0, Math.PI * 2);
      ctx.stroke();
      ctx.strokeRect(pad, height * 0.25, 64, height * 0.5);
      ctx.strokeRect(width - pad - 64, height * 0.25, 64, height * 0.5);

      // Animated corner flags reacting to wind
      const flagFlutter = isWind ? Math.sin(tick * 0.25) * 6 + 6 : Math.sin(tick * 0.05) * 2 + 2;
      const drawFlag = (cx: number, cy: number) => {
        ctx.fillStyle = "#facc15";
        ctx.beginPath();
        ctx.moveTo(cx, cy);
        ctx.lineTo(cx + flagFlutter, cy - 3);
        ctx.lineTo(cx, cy - 7);
        ctx.closePath();
        ctx.fill();
      };
      drawFlag(pad, pad);
      drawFlag(width - pad, pad);
      drawFlag(pad, height - pad);
      drawFlag(width - pad, height - pad);

      // Night floodlights glow
      if (weather.timeOfDay === "night") {
        const grad = ctx.createRadialGradient(width / 2, height / 2, 60, width / 2, height / 2, width * 0.65);
        grad.addColorStop(0, "rgba(255,255,255,0.06)");
        grad.addColorStop(1, "rgba(2,6,23,0.42)");
        ctx.fillStyle = grad;
        ctx.fillRect(0, 0, width, height);
      }

      // Players (with distinct goalkeeper jerseys)
      const drawPlayer = (px: number, py: number, club: Club, idx: number, isGk: boolean) => {
        const shift = isGk ? 0 : attackBias * (width - pad * 2);
        const swayX = Math.sin(tick * 0.045 + idx * 1.4 + m * 0.2) * (isGk ? 2 : 8);
        const swayY = Math.cos(tick * 0.04 + idx * 1.9) * (isGk ? 9 : 6);
        const x = Math.min(width - pad - 8, Math.max(pad + 8, pad + 8 + px * (width - pad * 2 - 16) + shift + swayX));
        const y = Math.min(height - pad - 8, Math.max(pad + 8, pad + 8 + py * (height - pad * 2 - 16) + swayY));

        ctx.fillStyle = "rgba(0,0,0,0.34)";
        ctx.beginPath();
        ctx.ellipse(x + shadowDx, y + shadowDy, 7, 4.5, 0, 0, Math.PI * 2);
        ctx.fill();

        ctx.fillStyle = isGk ? "#facc15" : (club.primaryColor || "#16a34a");
        ctx.strokeStyle = isGk ? "#0f172a" : (club.secondaryColor || "#ffffff");
        ctx.lineWidth = 2;
        ctx.beginPath();
        ctx.arc(x, y, 6.5, 0, Math.PI * 2);
        ctx.fill();
        ctx.stroke();
      };

      HOME_FORM.forEach(([fx, fy], idx) => drawPlayer(fx, fy, homeClub, idx, idx === 0));
      AWAY_FORM.forEach(([fx, fy], idx) => drawPlayer(fx, fy, awayClub, idx + 15, idx === 0));

      // Moving ball synced with attacking side (sprite with smooth rotation)
      const bxTarget = width / 2 + attackBias * width * 1.9;
      const bx = Math.min(width - pad - 6, Math.max(pad + 6, bxTarget + Math.sin(tick * 0.055) * (width * 0.16)));
      const by = height / 2 + Math.cos(tick * 0.075) * (height * 0.22);
      ctx.fillStyle = "rgba(0,0,0,0.35)";
      ctx.beginPath();
      ctx.arc(bx + shadowDx * 0.6, by + shadowDy * 0.6, 5.2, 0, Math.PI * 2);
      ctx.fill();
      if (ballReady) {
        ctx.save();
        ctx.translate(bx, by);
        ctx.rotate(tick * 0.09);
        ctx.drawImage(ballImg, -6, -6, 12, 12);
        ctx.restore();
      } else {
        ctx.fillStyle = "#ffffff";
        ctx.beginPath();
        ctx.arc(bx, by, 4.2, 0, Math.PI * 2);
        ctx.fill();
      }

      // Goal confetti
      if (flashRef.current && confetti.length < 40) {
        for (let i = 0; i < 7; i++) {
          confetti.push({
            x: attackRef.current === "home" ? width - 48 : attackRef.current === "away" ? 48 : width / 2,
            y: height / 2,
            vx: (Math.random() - 0.5) * 6,
            vy: (Math.random() - 0.5) * 6,
            size: 4,
            color: ["#facc15", "#38bdf8", "#4ade80", "#f43f5e"][i % 4] ?? "#fff",
          });
        }
      }
      for (let i = confetti.length - 1; i >= 0; i--) {
        const c = confetti[i];
        if (!c) continue;
        c.x += c.vx;
        c.y += c.vy;
        c.vy += 0.12;
        ctx.fillStyle = c.color;
        ctx.fillRect(c.x, c.y, c.size, c.size);
        if (c.y > height + 10) confetti.splice(i, 1);
      }

      // Weather particles
      for (const p of particles) {
        p.x += p.vx;
        p.y += p.vy;
        if (p.y > height) {
          p.y = -8;
          p.x = Math.random() * width;
        }
        if (p.x < 0) p.x = width;
        if (p.x > width) p.x = 0;

        if (isRain) {
          ctx.strokeStyle = p.color;
          ctx.lineWidth = 1.2;
          ctx.beginPath();
          ctx.moveTo(p.x, p.y);
          ctx.lineTo(p.x + p.vx * 1.6, p.y + p.size);
          ctx.stroke();
        } else if (isWind) {
          ctx.strokeStyle = "rgba(255,255,255,0.22)";
          ctx.lineWidth = 1;
          ctx.beginPath();
          ctx.moveTo(p.x, p.y);
          ctx.lineTo(p.x + p.size, p.y);
          ctx.stroke();
        } else {
          ctx.fillStyle = p.color;
          ctx.beginPath();
          ctx.arc(p.x, p.y, p.size * 0.5, 0, Math.PI * 2);
          ctx.fill();
        }
      }

      rafId = requestAnimationFrame(draw);
    };

    rafId = requestAnimationFrame(draw);
    return () => cancelAnimationFrame(rafId);
  }, [homeClub, awayClub, weather]);

  return (
    <canvas
      ref={canvasRef}
      width={680}
      height={240}
      className="h-auto w-full rounded-xl border border-[var(--border-subtle)] bg-emerald-950 shadow-inner"
    />
  );
}
