"use client";

import { useEffect, useMemo, useRef, useState } from "react";
import {
  CloudRain,
  FastForward,
  LayoutGrid,
  MonitorPlay,
  Pause,
  Play,
  RefreshCw,
  Tv,
  Volume2,
  VolumeX,
} from "lucide-react";
import { WEATHER_LABELS_PT, type TacticalMentality } from "@/domain/types/enums";
import { ClubBadge } from "@/presentation/components/club-badge";
import { MatchClassicView } from "@/presentation/components/match/match-classic-view";
import { MatchPitchCanvas } from "@/presentation/components/match/match-pitch-canvas";
import { CustomSelect } from "@/presentation/components/ui/custom-select";
import { KNOCKOUT_STAGE_LABELS_PT } from "@/presentation/lib/format";
import {
  isMatchSoundMuted,
  playMatchSound,
  setMatchSoundMuted,
  startAmbientSound,
  stopAmbientSounds,
} from "@/presentation/lib/match-sound";
import { useGameStore } from "@/presentation/stores/game-store";

const VIEW_MODE_KEY = "brasfoot-web:match-view-mode";

export function MatchLiveModal() {
  const liveMatch = useGameStore((s) => s.liveMatch);
  const activeSave = useGameStore((s) => s.activeSave);
  const commitLiveMatchday = useGameStore((s) => s.commitLiveMatchday);

  const [minute, setMinute] = useState(0);
  const [speed, setSpeed] = useState<0 | 1 | 2 | 4>(2);
  const [viewMode, setViewMode] = useState<"pitch" | "classic">("pitch");
  const [muted, setMuted] = useState(false);
  const [mentality, setMentality] = useState<TacticalMentality>("balanced");
  const [subsUsed, setSubsUsed] = useState<Array<{ playerId: string; minute: number; name: string }>>([]);
  const playedKeysRef = useRef<Set<string>>(new Set());

  useEffect(() => {
    setMuted(isMatchSoundMuted());
    if (typeof window !== "undefined") {
      const savedMode = window.localStorage.getItem(VIEW_MODE_KEY);
      if (savedMode === "pitch" || savedMode === "classic") setViewMode(savedMode);
    }
  }, []);

  const switchViewMode = (mode: "pitch" | "classic") => {
    setViewMode(mode);
    if (typeof window !== "undefined") {
      window.localStorage.setItem(VIEW_MODE_KEY, mode);
    }
  };

  useEffect(() => {
    setMinute(0);
    setSpeed(2);
    setSubsUsed([]);
    playedKeysRef.current.clear();
  }, [liveMatch?.fixture.id]);

  useEffect(() => {
    if (!liveMatch || speed === 0 || minute >= 90) return;
    const ms = speed === 1 ? 420 : speed === 2 ? 200 : 80;
    const timer = setTimeout(() => setMinute((m) => Math.min(90, m + 1)), ms);
    return () => clearTimeout(timer);
  }, [liveMatch, speed, minute]);

  // Ambient stadium crowd (+ rain layer on rainy matches) during active playback
  useEffect(() => {
    if (!liveMatch || muted || minute >= 90 || speed === 0) {
      stopAmbientSounds();
      return;
    }
    startAmbientSound("crowd", muted);
    const isRain =
      liveMatch.weather.type === "rain" || liveMatch.weather.type === "heavy_rain";
    if (isRain) {
      startAmbientSound("rain", muted);
    }
    return () => stopAmbientSounds();
  }, [liveMatch, muted, minute, speed]);

  // Classic & metal whistle audio triggers
  useEffect(() => {
    if (!liveMatch || muted) return;
    const played = playedKeysRef.current;

    if (minute === 1 && !played.has("ko")) {
      played.add("ko");
      playMatchSound("kickoff", muted);
    }
    if (minute === 45 && !played.has("ht")) {
      played.add("ht");
      playMatchSound("halftime", muted);
    }
    if (minute === 90 && !played.has("ft")) {
      played.add("ft");
      playMatchSound("fulltime", muted);
      const userWon = liveMatch.isUserHome
        ? liveMatch.finalHomeGoals > liveMatch.finalAwayGoals ||
          (liveMatch.penaltyHomeGoals ?? 0) > (liveMatch.penaltyAwayGoals ?? 0)
        : liveMatch.finalAwayGoals > liveMatch.finalHomeGoals ||
          (liveMatch.penaltyAwayGoals ?? 0) > (liveMatch.penaltyHomeGoals ?? 0);
      if (liveMatch.stage === "final" && userWon) {
        setTimeout(() => playMatchSound("trophy", muted), 600);
      }
    }

    for (let i = 0; i < liveMatch.events.length; i++) {
      const ev = liveMatch.events[i];
      if (!ev || ev.minute !== minute) continue;
      const key = `${ev.minute}:${ev.type}:${i}`;
      if (played.has(key)) continue;
      played.add(key);

      if (ev.type === "goal") {
        const isUserGoal =
          (liveMatch.isUserHome && ev.clubId === liveMatch.homeClub.id) ||
          (!liveMatch.isUserHome && ev.clubId === liveMatch.awayClub.id);
        playMatchSound(isUserGoal ? "user_goal" : "opponent_goal", muted);
      } else if (ev.type === "red_card") {
        playMatchSound("red_card", muted);
      } else if (ev.type === "yellow_card") {
        playMatchSound("yellow_card", muted);
      } else if (ev.type === "offside") {
        playMatchSound("offside", muted);
      } else if (ev.type === "var_review" || ev.type === "var_goal_disallowed") {
        playMatchSound("offside", muted);
      } else if (ev.type === "var_penalty_awarded") {
        playMatchSound("penalty", muted);
      } else if (ev.type === "var_foul_card") {
        playMatchSound("foul", muted);
      } else if (ev.type === "penalty_shootout") {
        playMatchSound("penalty", muted);
      } else if (ev.type === "injury") {
        playMatchSound("injury", muted);
      }
    }
  }, [liveMatch, minute, muted]);

  const visibleEvents = useMemo(() => {
    if (!liveMatch) return [];
    const subEvents = subsUsed.map((s) => ({
      minute: s.minute,
      type: "substitution" as const,
      clubId: activeSave?.userClubId ?? null,
      playerId: s.playerId,
      secondaryPlayerId: null,
      description: `Substituição: ${s.name} entra em campo aos ${s.minute}'.`,
    }));
    return [...liveMatch.events, ...subEvents]
      .filter((e) => e.minute <= minute)
      .sort((a, b) => b.minute - a.minute);
  }, [liveMatch, minute, subsUsed, activeSave?.userClubId]);

  const { currentHomeGoals, currentAwayGoals } = useMemo(() => {
    if (!liveMatch) {
      return { currentHomeGoals: 0, currentAwayGoals: 0 };
    }
    let h = 0;
    let a = 0;
    for (const e of liveMatch.events) {
      if (e.minute > minute || e.type !== "goal") continue;
      if (e.clubId === liveMatch.homeClub.id) h += 1;
      else if (e.clubId === liveMatch.awayClub.id) a += 1;
    }
    if (minute >= 90) {
      h = liveMatch.finalHomeGoals;
      a = liveMatch.finalAwayGoals;
    }
    return { currentHomeGoals: h, currentAwayGoals: a };
  }, [liveMatch, minute]);

  const { homeStarters, awayStarters } = useMemo(() => {
    if (!liveMatch || !activeSave) {
      return { homeStarters: [], awayStarters: [] };
    }
    const pickStarters = (clubId: string, starterIds: readonly string[]) => {
      const clubPlayers = activeSave.world.players.filter(
        (p) => p.clubId === clubId && !p.isYouth,
      );
      const idSet = new Set(starterIds);
      const chosen = clubPlayers.filter((p) => idSet.has(p.id));
      if (chosen.length >= 11) return chosen.slice(0, 11);
      const remaining = clubPlayers
        .filter((p) => !idSet.has(p.id))
        .sort((a, b) => b.overall - a.overall);
      return [...chosen, ...remaining].slice(0, 11);
    };
    return {
      homeStarters: pickStarters(liveMatch.homeClub.id, liveMatch.homeClub.tactics.starterIds),
      awayStarters: pickStarters(liveMatch.awayClub.id, liveMatch.awayClub.tactics.starterIds),
    };
  }, [liveMatch, activeSave]);

  const activeVarBanner = useMemo(() => {
    if (!liveMatch) return null;
    const recent = [...liveMatch.events]
      .filter(
        (e) =>
          (e.type === "var_review" ||
            e.type === "var_goal_disallowed" ||
            e.type === "var_penalty_awarded" ||
            e.type === "var_foul_card") &&
          e.minute <= minute &&
          minute - e.minute <= 3,
      )
      .sort((a, b) => b.minute - a.minute)[0];
    return recent ?? null;
  }, [liveMatch, minute]);

  if (!liveMatch || !activeSave) return null;

  const userClub = activeSave.world.clubs.find((c) => c.id === activeSave.userClubId);
  const usedSubIds = new Set(subsUsed.map((s) => s.playerId));
  const bench = activeSave.world.players
    .filter(
      (p) =>
        p.clubId === activeSave.userClubId &&
        !(userClub?.tactics.starterIds.includes(p.id) ?? false) &&
        !usedSubIds.has(p.id),
    )
    .slice(0, 6);

  const toggleMute = () => {
    const next = !muted;
    setMuted(next);
    setMatchSoundMuted(next);
  };

  const stageLabel = KNOCKOUT_STAGE_LABELS_PT[liveMatch.stage] ?? `Rodada ${liveMatch.fixture.round}`;
  const hasPenalties =
    minute >= 90 &&
    liveMatch.penaltyHomeGoals !== null &&
    liveMatch.penaltyAwayGoals !== null;

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/80 p-4">
      <div className="flex max-h-[92vh] w-full max-w-4xl flex-col overflow-hidden rounded-2xl border border-[var(--border-subtle)] bg-[var(--bg-surface)] shadow-2xl">
        {/* Scoreboard */}
        <div className="border-b border-[var(--border-subtle)] bg-[var(--bg-elevated)] px-6 py-4">
          <div className="flex flex-wrap items-center justify-between gap-2 text-xs text-[var(--text-secondary)]">
            <span className="font-bold text-[var(--accent-secondary)]">
              {liveMatch.competitionName} · {stageLabel}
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
              {hasPenalties && (
                <div className="text-[11px] font-bold text-sky-300">
                  Pênaltis: {liveMatch.penaltyHomeGoals} x {liveMatch.penaltyAwayGoals}
                </div>
              )}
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
              className={`rounded-md border px-2.5 py-1 font-semibold ${speed === 1 ? "border-[var(--accent-primary)] bg-[var(--accent-primary)] text-[var(--accent-contrast)]" : "border-[var(--border-subtle)]"}`}
            >
              <Play className="mr-0.5 inline h-3 w-3" />1x
            </button>
            <button
              type="button"
              onClick={() => setSpeed(2)}
              className={`rounded-md border px-2.5 py-1 font-semibold ${speed === 2 ? "border-[var(--accent-primary)] bg-[var(--accent-primary)] text-[var(--accent-contrast)]" : "border-[var(--border-subtle)]"}`}
            >
              2x
            </button>
            <button
              type="button"
              onClick={() => setSpeed(4)}
              className={`rounded-md border px-2.5 py-1 font-semibold ${speed === 4 ? "border-[var(--accent-primary)] bg-[var(--accent-primary)] text-[var(--accent-contrast)]" : "border-[var(--border-subtle)]"}`}
            >
              4x
            </button>
            <button
              type="button"
              onClick={() => setMinute(90)}
              className="inline-flex items-center gap-1 rounded-md border border-[var(--border-subtle)] bg-[var(--bg-elevated)] px-2.5 py-1 font-semibold hover:border-[var(--accent-secondary)]"
            >
              <FastForward className="h-3.5 w-3.5" />
              Fim rápido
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
              onClick={toggleMute}
              title={muted ? "Ativar som" : "Silenciar"}
              className="rounded-md border border-[var(--border-subtle)] bg-[var(--bg-elevated)] p-1.5"
            >
              {muted ? <VolumeX className="h-3.5 w-3.5 text-rose-400" /> : <Volume2 className="h-3.5 w-3.5 text-[var(--accent-primary)]" />}
            </button>
            <div className="flex items-center overflow-hidden rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-elevated)] p-0.5">
              <button
                type="button"
                onClick={() => switchViewMode("pitch")}
                className={`inline-flex items-center gap-1 rounded-md px-2.5 py-1 font-semibold transition ${
                  viewMode === "pitch"
                    ? "bg-[var(--accent-primary)] text-[var(--accent-contrast)]"
                    : "text-[var(--text-secondary)] hover:text-[var(--text-primary)]"
                }`}
              >
                <Tv className="h-3.5 w-3.5" />
                Campo 2D
              </button>
              <button
                type="button"
                onClick={() => switchViewMode("classic")}
                className={`inline-flex items-center gap-1 rounded-md px-2.5 py-1 font-semibold transition ${
                  viewMode === "classic"
                    ? "bg-[var(--accent-primary)] text-[var(--accent-contrast)]"
                    : "text-[var(--text-secondary)] hover:text-[var(--text-primary)]"
                }`}
              >
                <LayoutGrid className="h-3.5 w-3.5" />
                Clássico Brasfoot
              </button>
            </div>
          </div>
        </div>

        {/* Body */}
        <div className="flex-1 space-y-4 overflow-y-auto px-6 py-4">
          {activeVarBanner && (
            <div
              className={`flex items-center gap-3 rounded-xl border px-4 py-3 text-xs shadow-lg ${
                activeVarBanner.type === "var_goal_disallowed"
                  ? "border-rose-500/60 bg-rose-950/75 text-rose-100"
                  : activeVarBanner.type === "var_penalty_awarded"
                    ? "border-amber-400/60 bg-amber-950/75 text-amber-100"
                    : activeVarBanner.type === "var_foul_card"
                      ? "border-orange-400/60 bg-orange-950/75 text-orange-100"
                      : "animate-pulse border-fuchsia-400/60 bg-fuchsia-950/75 text-fuchsia-100"
              }`}
            >
              <MonitorPlay className="h-5 w-5 shrink-0" />
              <div className="min-w-0">
                <p className="text-[11px] font-black uppercase tracking-wider">
                  {activeVarBanner.type === "var_goal_disallowed"
                    ? "VAR — Gol Anulado!"
                    : activeVarBanner.type === "var_penalty_awarded"
                      ? "VAR — Pênalti Marcado!"
                      : activeVarBanner.type === "var_foul_card"
                        ? "VAR — Falta Confirmada!"
                        : "VAR Acionado — Revisão no Monitor"}
                </p>
                <p className="text-[11px] opacity-90">{activeVarBanner.description}</p>
              </div>
            </div>
          )}

          {viewMode === "pitch" ? (
            <MatchPitchCanvas
              homeClub={liveMatch.homeClub}
              awayClub={liveMatch.awayClub}
              homeStarters={homeStarters}
              awayStarters={awayStarters}
              events={liveMatch.events}
              homePossession={liveMatch.homePossession}
              weather={liveMatch.weather}
              minute={minute}
              speed={speed}
            />
          ) : (
            <MatchClassicView
              homeClub={liveMatch.homeClub}
              awayClub={liveMatch.awayClub}
              homeStarters={homeStarters}
              awayStarters={awayStarters}
              events={liveMatch.events}
              minute={minute}
              homePossession={liveMatch.homePossession}
              subsUsed={subsUsed}
              userClubId={activeSave.userClubId}
            />
          )}

          {/* Live Match Stats Bar */}
          <div className="grid grid-cols-3 gap-2 rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-elevated)]/60 p-3 text-center text-xs">
            <div>
              <p className="text-[10px] uppercase text-[var(--text-secondary)]">Posse de Bola</p>
              <p className="font-black">
                {liveMatch.homePossession}% <span className="text-[var(--text-secondary)]">/</span> {100 - liveMatch.homePossession}%
              </p>
            </div>
            <div>
              <p className="text-[10px] uppercase text-[var(--text-secondary)]">Finalizações</p>
              <p className="font-black">
                {liveMatch.homeShots} <span className="text-[var(--text-secondary)]">x</span> {liveMatch.awayShots}
              </p>
            </div>
            <div>
              <p className="text-[10px] uppercase text-[var(--text-secondary)]">xG Esperado</p>
              <p className="font-black text-[var(--accent-secondary)]">
                {liveMatch.homeXg.toFixed(2)} <span className="text-[var(--text-secondary)]">x</span> {liveMatch.awayXg.toFixed(2)}
              </p>
            </div>
          </div>

          <div className="grid gap-4 md:grid-cols-3">
            {/* Live ticker */}
            <div className="md:col-span-2 rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-elevated)]/60 p-3">
              <h3 className="mb-2 text-xs font-bold uppercase tracking-wider text-[var(--text-secondary)]">
                Lance a Lance
              </h3>
              {visibleEvents.length === 0 ? (
                <p className="text-xs text-[var(--text-secondary)]">Bola rolando... aguardando emoções.</p>
              ) : (
                <ul className="max-h-48 space-y-1.5 overflow-y-auto text-xs">
                  {visibleEvents.map((e, i) => (
                    <li
                      key={`${e.minute}-${e.type}-${i}`}
                      className={`rounded-md px-2 py-1 ${
                        e.type === "goal"
                          ? "bg-emerald-500/20 font-bold text-emerald-200"
                          : e.type === "var_review"
                            ? "bg-fuchsia-500/20 font-bold text-fuchsia-200"
                            : e.type === "var_goal_disallowed"
                              ? "bg-rose-600/25 font-bold text-rose-200"
                              : e.type === "var_penalty_awarded"
                                ? "bg-amber-500/25 font-bold text-amber-200"
                                : e.type === "var_foul_card"
                                  ? "bg-orange-500/25 font-semibold text-orange-200"
                                  : e.type === "penalty_shootout"
                                    ? "bg-sky-500/20 font-bold text-sky-200"
                                    : e.type === "substitution"
                                      ? "bg-indigo-500/20 text-indigo-200"
                                      : e.type === "offside"
                                        ? "bg-orange-500/15 text-orange-200"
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
                Trocas ({subsUsed.length}/5)
              </h3>
              <div className="space-y-1.5 text-xs">
                {bench.map((p) => (
                  <button
                    key={p.id}
                    type="button"
                    disabled={subsUsed.length >= 5 || minute >= 90}
                    onClick={() => {
                      playMatchSound("substitution", muted);
                      setSubsUsed((prev) => [
                        ...prev,
                        { playerId: p.id, minute: Math.max(1, minute), name: p.name },
                      ]);
                    }}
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
                Outros Resultados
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
            onClick={() =>
              void commitLiveMatchday(
                mentality,
                subsUsed.map(({ playerId, minute: m }) => ({ playerId, minute: m })),
              )
            }
            className="rounded-xl bg-[var(--accent-primary)] px-6 py-2.5 text-sm font-bold text-[var(--accent-contrast)] transition hover:opacity-90 disabled:opacity-40"
          >
            Concluir Rodada
          </button>
        </div>
      </div>
    </div>
  );
}
