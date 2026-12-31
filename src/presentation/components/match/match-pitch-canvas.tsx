"use client";

import { useEffect, useRef } from "react";
import type { Club } from "@/domain/entities/club";
import type { MatchEvent, MatchWeatherSnapshot } from "@/domain/entities/fixture";
import type { Player } from "@/domain/entities/player";
import type { TacticalFormation } from "@/domain/types/enums";
import {
  createPitchSimState,
  GOAL_HALF_HEIGHT,
  PITCH_HEIGHT,
  PITCH_PAD_X,
  PITCH_PAD_Y,
  PITCH_WIDTH,
  stepPitchSim,
  syncPitchLineupAndFormation,
  type PitchSimState,
} from "@/presentation/lib/pitch-2d-engine";

interface MatchPitchCanvasProps {
  readonly homeClub: Club;
  readonly awayClub: Club;
  readonly homeStarters: readonly Player[];
  readonly awayStarters: readonly Player[];
  readonly homeFormation?: TacticalFormation;
  readonly awayFormation?: TacticalFormation;
  readonly events: readonly MatchEvent[];
  readonly homePossession: number;
  readonly weather: MatchWeatherSnapshot;
  readonly minute: number;
  readonly speed: 0 | 1 | 2 | 4;
}

interface WeatherParticle {
  x: number;
  y: number;
  vx: number;
  vy: number;
  size: number;
  color: string;
}

export function MatchPitchCanvas({
  homeClub,
  awayClub,
  homeStarters,
  awayStarters,
  homeFormation,
  awayFormation,
  events,
  homePossession,
  weather,
  minute,
  speed,
}: MatchPitchCanvasProps) {
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const simRef = useRef<PitchSimState | null>(null);
  const minuteRef = useRef(minute);
  const speedRef = useRef(speed);
  const eventsRef = useRef(events);
  const startersRef = useRef({ home: homeStarters, away: awayStarters });

  minuteRef.current = minute;
  speedRef.current = speed;
  eventsRef.current = events;
  startersRef.current = { home: homeStarters, away: awayStarters };

  useEffect(() => {
    const sim = simRef.current;
    if (!sim) return;
    syncPitchLineupAndFormation(
      sim,
      "home",
      homeFormation ?? homeClub.tactics.formation,
      homeStarters,
    );
    syncPitchLineupAndFormation(
      sim,
      "away",
      awayFormation ?? awayClub.tactics.formation,
      awayStarters,
    );
  }, [
    homeFormation,
    awayFormation,
    homeClub.tactics.formation,
    awayClub.tactics.formation,
    homeStarters,
    awayStarters,
  ]);

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext("2d");
    if (!ctx) return;

    const width = PITCH_WIDTH;
    const height = PITCH_HEIGHT;
    const padX = PITCH_PAD_X;
    const padY = PITCH_PAD_Y;

    const sim = createPitchSimState({
      homeClub,
      awayClub,
      homeStarters: startersRef.current.home,
      awayStarters: startersRef.current.away,
      homePossession,
    });
    simRef.current = sim;

    const isRain = weather.type === "rain" || weather.type === "heavy_rain";
    const isSnow = weather.type === "snow";
    const isWind = weather.type === "wind";
    const pCount =
      weather.type === "heavy_rain" ? 110 : isRain ? 60 : isSnow ? 80 : isWind ? 30 : 0;

    const weatherParticles: WeatherParticle[] = Array.from({ length: pCount }, () => ({
      x: Math.random() * width,
      y: Math.random() * height,
      vx: isRain ? -1.8 : isWind ? 5.2 : 0.4,
      vy: isRain ? (weather.type === "heavy_rain" ? 7.5 : 5.2) : isSnow ? 1.15 : 0.3,
      size: isSnow ? 2 + Math.random() * 2.5 : isRain ? 8 + Math.random() * 6 : 16,
      color: isSnow ? "rgba(255,255,255,0.85)" : "rgba(186,230,253,0.5)",
    }));

    const confetti: WeatherParticle[] = [];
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

    let rafId = 0;
    let lastTs = performance.now();
    let tick = 0;

    const drawGoalNet = (side: "left" | "right", shaking: boolean) => {
      const gx = side === "left" ? padX - 18 : width - padX;
      const gy = height / 2 - GOAL_HALF_HEIGHT;
      const gw = 18;
      const gh = GOAL_HALF_HEIGHT * 2;
      const wave = shaking ? Math.sin(tick * 0.65) * 4.5 : 0;

      ctx.save();
      ctx.fillStyle = "rgba(255,255,255,0.12)";
      ctx.fillRect(gx + (side === "left" ? -Math.abs(wave) : 0), gy, gw + Math.abs(wave), gh);

      ctx.strokeStyle = "rgba(255,255,255,0.45)";
      ctx.lineWidth = 0.8;
      for (let i = 0; i <= 6; i++) {
        const y = gy + (gh / 6) * i;
        ctx.beginPath();
        ctx.moveTo(gx, y);
        ctx.lineTo(gx + gw + wave * 0.5, y);
        ctx.stroke();
      }
      for (let j = 0; j <= 3; j++) {
        const x = gx + (gw / 3) * j + wave * (j / 3);
        ctx.beginPath();
        ctx.moveTo(x, gy);
        ctx.lineTo(x, gy + gh);
        ctx.stroke();
      }

      // Goalposts
      ctx.strokeStyle = "#ffffff";
      ctx.lineWidth = 2.6;
      ctx.strokeRect(gx, gy, gw, gh);
      ctx.restore();
    };

    const draw = (now: number) => {
      tick += 1;
      const rawDt = Math.min(0.05, Math.max(0.001, (now - lastTs) / 1000));
      lastTs = now;

      const curSpeed = speedRef.current;
      if (curSpeed > 0 && minuteRef.current < 90) {
        const simScale = curSpeed === 4 ? 1.45 : curSpeed === 2 ? 1.15 : 0.95;
        stepPitchSim(
          sim,
          rawDt * simScale,
          minuteRef.current,
          eventsRef.current,
          homeClub.id,
          awayClub.id,
        );
      }

      const shadowDx = weather.timeOfDay === "day" ? 2.5 : weather.timeOfDay === "dusk" ? 5 : 2;
      const shadowDy = weather.timeOfDay === "day" ? 3.5 : weather.timeOfDay === "dusk" ? 2.5 : 2;

      // 1. Stadium apron & mowed grass stripes
      ctx.fillStyle = "#0b2e1b";
      ctx.fillRect(0, 0, width, height);

      const fieldW = width - padX * 2;
      const fieldH = height - padY * 2;

      if (grassPattern) {
        ctx.save();
        ctx.beginPath();
        ctx.rect(padX, padY, fieldW, fieldH);
        ctx.clip();
        ctx.fillStyle = grassPattern;
        ctx.fillRect(padX, padY, fieldW, fieldH);
        ctx.restore();
      }

      const stripeCount = 14;
      const stripeW = fieldW / stripeCount;
      for (let i = 0; i < stripeCount; i++) {
        if (grassPattern) {
          ctx.fillStyle =
            weather.type === "snow"
              ? i % 2 === 0 ? "rgba(95,140,115,0.45)" : "rgba(75,120,95,0.55)"
              : i % 2 === 0 ? "rgba(22,128,61,0.3)" : "rgba(14,82,42,0.42)";
        } else {
          ctx.fillStyle =
            weather.type === "snow"
              ? i % 2 === 0 ? "#4d7c5f" : "#447055"
              : i % 2 === 0 ? "#16803d" : "#156d35";
        }
        ctx.fillRect(padX + i * stripeW, padY, stripeW + 1, fieldH);
      }

      // Weather surface tints
      if (isSnow) {
        ctx.fillStyle = "rgba(241,245,249,0.22)";
        ctx.fillRect(padX, padY, fieldW, fieldH);
      } else if (weather.type === "extreme_heat") {
        ctx.fillStyle = "rgba(251,146,60,0.08)";
        ctx.fillRect(padX, padY, fieldW, fieldH);
      }
      if (isRain) {
        ctx.fillStyle = "rgba(186,230,253,0.12)";
        ctx.beginPath();
        ctx.ellipse(width * 0.3, height * 0.34, 34, 14, 0.15, 0, Math.PI * 2);
        ctx.ellipse(width * 0.71, height * 0.68, 38, 15, -0.1, 0, Math.PI * 2);
        ctx.fill();
      }
      if (homeClub.pitchCondition < 80) {
        ctx.fillStyle = `rgba(120,82,42,${Math.min(0.38, (80 - homeClub.pitchCondition) / 140)})`;
        ctx.beginPath();
        ctx.ellipse(width / 2, height / 2, 62, 32, 0, 0, Math.PI * 2);
        ctx.ellipse(padX + 58, height / 2, 26, 36, 0, 0, Math.PI * 2);
        ctx.ellipse(width - padX - 58, height / 2, 26, 36, 0, 0, Math.PI * 2);
        ctx.fill();
      }

      // 2. Authentic Pitch Markings
      ctx.strokeStyle = "rgba(255,255,255,0.85)";
      ctx.lineWidth = 2;
      ctx.strokeRect(padX, padY, fieldW, fieldH);

      // Halfway line & center circle
      ctx.beginPath();
      ctx.moveTo(width / 2, padY);
      ctx.lineTo(width / 2, height - padY);
      ctx.stroke();
      ctx.beginPath();
      ctx.arc(width / 2, height / 2, 48, 0, Math.PI * 2);
      ctx.stroke();
      ctx.fillStyle = "#ffffff";
      ctx.beginPath();
      ctx.arc(width / 2, height / 2, 3, 0, Math.PI * 2);
      ctx.fill();

      // Penalty boxes & 6-yard boxes
      const penW = 112;
      const penH = 212;
      const sixW = 42;
      const sixH = 104;
      const penSpotDist = 80;

      ctx.strokeRect(padX, height / 2 - penH / 2, penW, penH);
      ctx.strokeRect(width - padX - penW, height / 2 - penH / 2, penW, penH);
      ctx.strokeRect(padX, height / 2 - sixH / 2, sixW, sixH);
      ctx.strokeRect(width - padX - sixW, height / 2 - sixH / 2, sixW, sixH);

      // Penalty spots & D arcs
      ctx.beginPath();
      ctx.arc(padX + penSpotDist, height / 2, 2.5, 0, Math.PI * 2);
      ctx.arc(width - padX - penSpotDist, height / 2, 2.5, 0, Math.PI * 2);
      ctx.fill();
      ctx.beginPath();
      ctx.arc(padX + penSpotDist, height / 2, 48, -0.68, 0.68);
      ctx.stroke();
      ctx.beginPath();
      ctx.arc(width - padX - penSpotDist, height / 2, 48, Math.PI - 0.68, Math.PI + 0.68);
      ctx.stroke();

      // Corner arcs
      const cArc = 10;
      ctx.beginPath();
      ctx.arc(padX, padY, cArc, 0, Math.PI / 2);
      ctx.stroke();
      ctx.beginPath();
      ctx.arc(width - padX, padY, cArc, Math.PI / 2, Math.PI);
      ctx.stroke();
      ctx.beginPath();
      ctx.arc(width - padX, height - padY, cArc, Math.PI, Math.PI * 1.5);
      ctx.stroke();
      ctx.beginPath();
      ctx.arc(padX, height - padY, cArc, Math.PI * 1.5, Math.PI * 2);
      ctx.stroke();

      // Animated goals & shaking nets
      drawGoalNet("left", sim.netShakeSide === "left");
      drawGoalNet("right", sim.netShakeSide === "right");

      // Night floodlights vignette
      if (weather.timeOfDay === "night") {
        const grad = ctx.createRadialGradient(
          width / 2,
          height / 2,
          100,
          width / 2,
          height / 2,
          width * 0.62,
        );
        grad.addColorStop(0, "rgba(255,255,255,0.05)");
        grad.addColorStop(1, "rgba(2,6,23,0.42)");
        ctx.fillStyle = grad;
        ctx.fillRect(0, 0, width, height);
      }

      // 3. Pass / shot subtle trail line
      if (sim.trail.length >= 2 && (sim.ball.state === "pass" || sim.ball.state === "shot")) {
        ctx.save();
        ctx.strokeStyle =
          sim.ball.state === "shot"
            ? "rgba(250,204,21,0.55)"
            : "rgba(255,255,255,0.35)";
        ctx.lineWidth = sim.ball.state === "shot" ? 2.6 : 1.6;
        ctx.beginPath();
        ctx.moveTo(sim.trail[0]!.x, sim.trail[0]!.y);
        for (let i = 1; i < sim.trail.length; i++) {
          ctx.lineTo(sim.trail[i]!.x, sim.trail[i]!.y);
        }
        ctx.stroke();
        ctx.restore();
      }

      // 4. Render all 22 numbered players with real positions & carrier highlight
      let carrierName: string | null = null;
      let carrierTeamColor = homeClub.primaryColor || "#16a34a";

      for (const p of sim.players) {
        const club = p.team === "home" ? homeClub : awayClub;
        const isGk = p.role === "gk";
        const isOwner = sim.ball.ownerId === p.id;
        const isTarget = sim.ball.state === "pass" && sim.ball.targetId === p.id;

        if (isOwner) {
          carrierName = p.shortName;
          carrierTeamColor = club.primaryColor || "#16a34a";
        }

        // Ground shadow
        ctx.fillStyle = "rgba(0,0,0,0.38)";
        ctx.beginPath();
        ctx.ellipse(p.x + shadowDx, p.y + shadowDy, 9.5, 6, 0, 0, Math.PI * 2);
        ctx.fill();

        // Possession / pass-target glowing ring
        if (isOwner || isTarget) {
          ctx.strokeStyle = isOwner ? "rgba(250,204,21,0.92)" : "rgba(255,255,255,0.55)";
          ctx.lineWidth = isOwner ? 2.4 : 1.6;
          ctx.beginPath();
          ctx.arc(p.x, p.y, isOwner ? 13 : 11.5, 0, Math.PI * 2);
          ctx.stroke();
        }

        // Jersey disc
        const fill = isGk
          ? p.team === "home"
            ? "#facc15"
            : "#22d3ee"
          : club.primaryColor || (p.team === "home" ? "#16a34a" : "#2563eb");
        const stroke = isGk ? "#0f172a" : club.secondaryColor || "#ffffff";

        ctx.fillStyle = fill;
        ctx.strokeStyle = stroke;
        ctx.lineWidth = 2;
        ctx.beginPath();
        ctx.arc(p.x, p.y, 9.5, 0, Math.PI * 2);
        ctx.fill();
        ctx.stroke();

        // Shirt number
        ctx.fillStyle = isGk ? "#0f172a" : "#ffffff";
        ctx.font = "bold 9px ui-sans-serif, system-ui, sans-serif";
        ctx.textAlign = "center";
        ctx.textBaseline = "middle";
        ctx.fillText(String(p.number), p.x, p.y + 0.5);

        // Name pill only for active ball carrier (keeps pitch crisp & readable)
        if (isOwner) {
          ctx.font = "bold 10px ui-sans-serif, system-ui, sans-serif";
          const labelW = ctx.measureText(p.shortName).width + 10;
          const lx = Math.max(4, Math.min(width - labelW - 4, p.x - labelW / 2));
          const ly = p.y - 26;
          ctx.fillStyle = "rgba(2,6,23,0.82)";
          ctx.beginPath();
          ctx.roundRect(lx, ly, labelW, 14, 5);
          ctx.fill();
          ctx.fillStyle = "#f8fafc";
          ctx.fillText(p.shortName, lx + labelW / 2, ly + 7.5);
        }
      }

      // 5. Ball with elevation shadow
      const bScale = 1 + sim.ball.z * 0.45;
      const bRadius = 5.2 * bScale;
      ctx.fillStyle = "rgba(0,0,0,0.4)";
      ctx.beginPath();
      ctx.arc(
        sim.ball.x + shadowDx * (0.7 + sim.ball.z * 1.4),
        sim.ball.y + shadowDy * (0.7 + sim.ball.z * 1.4),
        4.6,
        0,
        Math.PI * 2,
      );
      ctx.fill();

      if (ballReady) {
        ctx.save();
        ctx.translate(sim.ball.x, sim.ball.y - sim.ball.z * 10);
        ctx.rotate(tick * 0.14);
        ctx.drawImage(ballImg, -bRadius, -bRadius, bRadius * 2, bRadius * 2);
        ctx.restore();
      } else {
        ctx.fillStyle = "#ffffff";
        ctx.strokeStyle = "#0f172a";
        ctx.lineWidth = 1.2;
        ctx.beginPath();
        ctx.arc(sim.ball.x, sim.ball.y - sim.ball.z * 10, bRadius, 0, Math.PI * 2);
        ctx.fill();
        ctx.stroke();
      }

      // Goal confetti burst
      if (sim.netShakeSide && confetti.length < 44) {
        for (let i = 0; i < 6; i++) {
          confetti.push({
            x: sim.netShakeSide === "right" ? width - padX - 8 : padX + 8,
            y: height / 2,
            vx: (sim.netShakeSide === "right" ? -1 : 1) * (1.5 + Math.random() * 4),
            vy: (Math.random() - 0.5) * 6,
            size: 4,
            color: ["#facc15", "#38bdf8", "#4ade80", "#f43f5e"][i % 4] ?? "#fff",
          });
        }
      }
      for (let i = confetti.length - 1; i >= 0; i--) {
        const c = confetti[i]!;
        c.x += c.vx;
        c.y += c.vy;
        c.vy += 0.12;
        ctx.fillStyle = c.color;
        ctx.fillRect(c.x, c.y, c.size, c.size);
        if (c.y > height + 12) confetti.splice(i, 1);
      }

      // Weather particles
      for (const p of weatherParticles) {
        if (curSpeed > 0) {
          p.x += p.vx;
          p.y += p.vy;
        }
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
          ctx.strokeStyle = "rgba(255,255,255,0.2)";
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

      // 6. Top-left compact live possession pill
      if (carrierName) {
        const statusText = `Posse: ${carrierName}`;
        ctx.font = "bold 11px ui-sans-serif, system-ui, sans-serif";
        const pw = ctx.measureText(statusText).width + 28;
        ctx.fillStyle = "rgba(2,6,23,0.78)";
        ctx.beginPath();
        ctx.roundRect(12, 8, pw, 22, 11);
        ctx.fill();
        ctx.fillStyle = carrierTeamColor;
        ctx.beginPath();
        ctx.arc(24, 19, 5, 0, Math.PI * 2);
        ctx.fill();
        ctx.fillStyle = "#f8fafc";
        ctx.textAlign = "left";
        ctx.fillText(statusText, 34, 19.5);
      }

      // 7. Dramatic centered Goal / VAR / Penalty banner
      if (sim.activeBanner) {
        const text = sim.activeBanner.text;
        const toneColor =
          sim.activeBanner.tone === "goal"
            ? "#10b981"
            : sim.activeBanner.tone === "var"
              ? "#c026d3"
              : sim.activeBanner.tone === "penalty"
                ? "#f59e0b"
                : sim.activeBanner.tone === "card"
                  ? "#f43f5e"
                  : "#fb923c";

        ctx.save();
        ctx.font = "900 18px ui-sans-serif, system-ui, sans-serif";
        const bw = Math.max(190, ctx.measureText(text).width + 44);
        const bh = 38;
        const bx = (width - bw) / 2;
        const by = 26;
        ctx.fillStyle = "rgba(2,6,23,0.9)";
        ctx.strokeStyle = toneColor;
        ctx.lineWidth = 2.5;
        ctx.beginPath();
        ctx.roundRect(bx, by, bw, bh, 12);
        ctx.fill();
        ctx.stroke();

        ctx.fillStyle = toneColor;
        ctx.textAlign = "center";
        ctx.textBaseline = "middle";
        ctx.fillText(text, width / 2, by + bh / 2 + 1);
        ctx.restore();
      }

      rafId = requestAnimationFrame(draw);
    };

    rafId = requestAnimationFrame(draw);
    return () => cancelAnimationFrame(rafId);
  }, [homeClub, awayClub, homePossession, weather]);

  return (
    <canvas
      ref={canvasRef}
      width={PITCH_WIDTH}
      height={PITCH_HEIGHT}
      className="h-auto w-full rounded-xl border border-[var(--border-subtle)] bg-emerald-950 shadow-inner"
    />
  );
}
