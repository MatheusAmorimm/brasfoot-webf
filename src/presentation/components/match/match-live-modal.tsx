"use client";

import { useEffect, useMemo, useState } from "react";
import { CloudRain, FastForward, Pause, Play, RefreshCw, Eye, EyeOff } from "lucide-react";
import { WEATHER_LABELS_PT, type TacticalMentality } from "@/domain/types/enums";
import { ClubBadge } from "@/presentation/components/club-badge";
import { MatchPitchCanvas } from "@/presentation/components/match/match-pitch-canvas";
import { CustomSelect } from "@/presentation/components/ui/custom-select";
import { useGameStore } from "@/presentation/stores/game-store";

export function MatchLiveModal() {
  const liveMatch = useGameStore((s) => s.liveMatch);
  const activeSave = useGameStore((s) => s.activeSave);
  const commitLiveMatchday = useGameStore((s) => s.commitLiveMatchday);

  const [minute, setMinute] = useState(0);
  const [speed, setSpeed] = useState<0 | 1 | 2 | 4>(2);
  const [showPitch, setShowPitch] = useState(true);
  const [mentality, setMentality] = useState<TacticalMentality>("balanced");
  const [subsUsed, setSubsUsed] = useState<string[]>([]);

  useEffect(() => {
    setMinute(0);
    setSpeed(2);
    setSubsUsed([]);
  }, [liveMatch?.fixture.id]);

  useEffect(() => {
    if (!liveMatch || speed === 0 || minute >= 90) return;
    const ms = speed === 1 ? 420 : speed === 2 ? 200 : 80;
    const timer = setTimeout(() => setMinute((m) => Math.min(90, m + 1)), ms);
    return () => clearTimeout(timer);
  }, [liveMatch, speed, minute]);

  const visibleEvents = useMemo(() => {
    if (!liveMatch) return [];
    return liveMatch.events.filter((e) => e.minute <= minute).reverse();
  }, [liveMatch, minute]);

  const { currentHomeGoals, currentAwayGoals, recentGoal } = useMemo(() => {
    if (!liveMatch) return { currentHomeGoals: 0, currentAwayGoals: 0, recentGoal: false };
    let h = 0;
    let a = 0;
    let flash = false;
    for (const e of liveMatch.events) {
      if (e.minute > minute || e.type !== "goal") continue;
      if (e.clubId === liveMatch.homeClub.id) h += 1;
      else if (e.clubId === liveMatch.awayClub.id) a += 1;
      if (minute - e.minute <= 2) flash = true;
    }
    if (minute >= 90) {
      h = liveMatch.finalHomeGoals;
      a = liveMatch.finalAwayGoals;
    }
    return { currentHomeGoals: h, currentAwayGoals: a, recentGoal: flash };
  }, [liveMatch, minute]);

  if (!liveMatch || !activeSave) return null;

  const userClub = activeSave.world.clubs.find((c) => c.id === activeSave.userClubId);
  const bench = activeSave.world.players
    .filter(
      (p) =>
        p.clubId === activeSave.userClubId &&
        !(userClub?.tactics.starterIds.includes(p.id) ?? false) &&
        !subsUsed.includes(p.id),
    )
    .slice(0, 6);

  const handleSub = (playerId: string, playerName: string) => {
    if (subsUsed.length >= 5) return;
    setSubsUsed((prev) => [...prev, playerId]);
    void playerName;
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/80 p-4">
      <div className="flex max-h-[92vh] w-full max-w-4xl flex-col overflow-hidden rounded-2xl border border-[var(--border-subtle)] bg-[var(--bg-surface)] shadow-2xl">
        {/* Classic Brasfoot Scoreboard */}
        <div className="border-b border-[var(--border-subtle)] bg-[var(--bg-elevated)] px-6 py-4">
          <div className="flex flex-wrap items-center justify-between gap-2 text-xs text-[var(--text-secondary)]">
            <span className="font-semibold text-[var(--accent-secondary)]">
              {liveMatch.competitionName} · Rodada {liveMatch.fixture.round}
            </span>
            <span className="inline-flex items-center gap-1.5 rounded-full border border-[var(--border-subtle)] bg-[var(--bg-surface)] px-2.5 py-0.5">
              <CloudRain className="h-3.5 w-3.5 text-sky-400" />
              {WEATHER_LABELS_PT[liveMatch.weather.type]} · {liveMatch.weather.temperatureC}°C
            </span>
          </div>

          <div className="mt-3 flex items-center justify-between gap-4">
            <div className="flex flex-1 items-center justify-end gap-3 text-right">
              <span className="text-base font-bold sm:text-lg">{liveMatch.homeClub.name}</span>
              <ClubBadge
                assetKey={liveMatch.homeClub.assetKey}
                name={liveMatch.homeClub.name}
                primaryColor={liveMatch.homeClub.primaryColor}
                secondaryColor={liveMatch.homeClub.secondaryColor}
                size={44}
              />
            </div>

            <div className="rounded-xl border border-[var(--border-subtle)] bg-slate-950 px-5 py-2 text-center shadow-inner">
              <div className="text-3xl font-black tracking-wider text-amber-400">
                {currentHomeGoals} : {currentAwayGoals}
              </div>
              <div className="text-[11px] font-bold text-emerald-400">
                {minute >= 90 ? "ENCERRADO" : `${minute}'`}
              </div>
            </div>

            <div className="flex flex-1 items-center justify-start gap-3">
              <ClubBadge
                assetKey={liveMatch.awayClub.assetKey}
                name={liveMatch.awayClub.name}
                primaryColor={liveMatch.awayClub.primaryColor}
                secondaryColor={liveMatch.awayClub.secondaryColor}
                size={44}
              />
              <span className="text-base font-bold sm:text-lg">{liveMatch.awayClub.name}</span>
            </div>
          </div>

          {/* Progress bar */}
          <div className="mt-3 h-2 w-full overflow-hidden rounded-full bg-slate-900">
            <div
              className="h-full bg-[var(--accent-primary)] transition-all duration-150"
              style={{ width: `${(minute / 90) * 100}%` }}
            />
          </div>
        </div>

        {/* Controls */}
        <div className="flex flex-wrap items-center justify-between gap-2 border-b border-[var(--border-subtle)] px-6 py-2.5 text-xs">
          <div className="flex items-center gap-1.5">
            <button
              type="button"
              onClick={() => setSpeed(0)}
              className={`rounded-md border px-2.5 py-1 ${speed === 0 ? "border-[var(--accent-primary)] bg-[var(--accent-primary)]/20" : "border-[var(--border-subtle)]"}`}
            >
              <Pause className="h-3.5 w-3.5" />
            </button>
            <button
              type="button"
              onClick={() => setSpeed(1)}
              className={`rounded-md border px-2.5 py-1 font-semibold ${speed === 1 ? "border-[var(--accent-primary)] bg-[var(--accent-primary)] text-slate-950" : "border-[var(--border-subtle)]"}`}
            >
              <Play className="inline h-3 w-3 mr-0.5" />1x
            </button>
            <button
              type="button"
              onClick={() => setSpeed(2)}
              className={`rounded-md border px-2.5 py-1 font-semibold ${speed === 2 ? "border-[var(--accent-primary)] bg-[var(--accent-primary)] text-slate-950" : "border-[var(--border-subtle)]"}`}
            >
              2x
            </button>
            <button
              type="button"
              onClick={() => setSpeed(4)}
              className={`rounded-md border px-2.5 py-1 font-semibold ${speed === 4 ? "border-[var(--accent-primary)] bg-[var(--accent-primary)] text-slate-950" : "border-[var(--border-subtle)]"}`}
            >
              4x
            </button>
            <button
              type="button"
              onClick={() => setMinute(90)}
              className="inline-flex items-center gap-1 rounded-md border border-[var(--border-subtle)] bg-[var(--bg-elevated)] px-2.5 py-1 font-semibold hover:border-[var(--accent-secondary)]"
            >
              <FastForward className="h-3.5 w-3.5" />
              Resultado Rápido
            </button>
          </div>

          <div className="flex items-center gap-2">
            <CustomSelect
              value={mentality}
              onChange={(v) => setMentality(v as TacticalMentality)}
              className="w-36"
              options={[
                { value: "defensive", label: "Defensiva" },
                { value: "balanced", label: "Equilibrada" },
                { value: "attacking", label: "Ofensiva" },
              ]}
            />
            <button
              type="button"
              onClick={() => setShowPitch((v) => !v)}
              className="inline-flex items-center gap-1 rounded-md border border-[var(--border-subtle)] bg-[var(--bg-elevated)] px-2.5 py-1 font-medium"
            >
              {showPitch ? <EyeOff className="h-3.5 w-3.5" /> : <Eye className="h-3.5 w-3.5" />}
              {showPitch ? "Ocultar Campo 2D" : "Mostrar Campo 2D"}
            </button>
          </div>
        </div>

        {/* Body */}
        <div className="flex-1 space-y-4 overflow-y-auto px-6 py-4">
          {showPitch && (
            <MatchPitchCanvas
              homeClub={liveMatch.homeClub}
              awayClub={liveMatch.awayClub}
              weather={liveMatch.weather}
              minute={minute}
              goalFlash={recentGoal}
            />
          )}

          <div className="grid gap-4 md:grid-cols-3">
            {/* Live ticker */}
            <div className="md:col-span-2 rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-elevated)]/60 p-3">
              <h3 className="mb-2 text-xs font-bold uppercase tracking-wider text-[var(--text-secondary)]">
                Lance a Lance
              </h3>
              {visibleEvents.length === 0 ? (
                <p className="text-xs text-[var(--text-secondary)]">Bola rolando... aguardando lances importantes.</p>
              ) : (
                <ul className="max-h-48 space-y-1.5 overflow-y-auto text-xs">
                  {visibleEvents.map((e, i) => (
                    <li
                      key={`${e.minute}-${e.type}-${i}`}
                      className={`rounded-md px-2 py-1 ${
                        e.type === "goal"
                          ? "bg-emerald-500/20 font-bold text-emerald-200"
                          : e.type === "red_card"
                            ? "bg-rose-500/20 text-rose-200"
                            : e.type === "yellow_card"
                              ? "bg-amber-500/15 text-amber-200"
                              : "bg-[var(--bg-surface)]/70"
                      }`}
                    >
                      <span className="mr-2 font-mono font-bold text-[var(--text-secondary)]">{e.minute}&apos;</span>
                      {e.description}
                    </li>
                  ))}
                </ul>
              )}
            </div>

            {/* Quick substitutions */}
            <div className="rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-elevated)]/60 p-3">
              <h3 className="mb-2 inline-flex items-center gap-1 text-xs font-bold uppercase tracking-wider text-[var(--text-secondary)]">
                <RefreshCw className="h-3.5 w-3.5" />
                Substituições ({subsUsed.length}/5)
              </h3>
              <div className="space-y-1.5 text-xs">
                {bench.map((p) => (
                  <button
                    key={p.id}
                    type="button"
                    disabled={subsUsed.length >= 5 || minute >= 90}
                    onClick={() => handleSub(p.id, p.name)}
                    className="flex w-full items-center justify-between rounded-md border border-[var(--border-subtle)] bg-[var(--bg-surface)] px-2.5 py-1.5 text-left hover:border-[var(--accent-primary)] disabled:opacity-40"
                  >
                    <span className="truncate font-medium">{p.name}</span>
                    <span className="text-[10px] text-[var(--text-secondary)]">
                      {p.primaryPosition} · {p.overall}
                    </span>
                  </button>
                ))}
              </div>
            </div>
          </div>

          {minute >= 90 && liveMatch.roundSummary.length > 0 && (
            <div className="rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-elevated)]/50 p-3">
              <h3 className="mb-2 text-xs font-bold uppercase tracking-wider text-[var(--text-secondary)]">
                Resultados da Rodada
              </h3>
              <div className="grid gap-1.5 text-xs sm:grid-cols-2">
                {liveMatch.roundSummary.map((r) => (
                  <div key={r.fixtureId} className="flex items-center justify-between rounded bg-[var(--bg-surface)] px-3 py-1.5">
                    <span className="truncate">{r.homeName}</span>
                    <span className="mx-2 font-black text-[var(--accent-primary)]">
                      {r.homeGoals} x {r.awayGoals}
                    </span>
                    <span className="truncate text-right">{r.awayName}</span>
                  </div>
                ))}
              </div>
            </div>
          )}
        </div>

        <div className="flex items-center justify-end border-t border-[var(--border-subtle)] px-6 py-3">
          <button
            type="button"
            disabled={minute < 90}
            onClick={() => void commitLiveMatchday(mentality)}
            className="rounded-xl bg-[var(--accent-primary)] px-6 py-2.5 text-sm font-bold text-slate-950 transition hover:opacity-90 disabled:opacity-40"
          >
            Concluir Rodada
          </button>
        </div>
      </div>
    </div>
  );
}

