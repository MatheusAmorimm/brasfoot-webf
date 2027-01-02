"use client";

import { useEffect, useMemo, useRef, useState } from "react";
import {
  CloudRain,
  FastForward,
  MonitorPlay,
  Pause,
  Play,
  RefreshCw,
  Shield,
  Volume2,
  VolumeX,
} from "lucide-react";
import type { LivePenaltyDecisionDto } from "@/application/dtos/game-view.dto";
import type { MatchEvent } from "@/domain/entities/fixture";
import type { Player } from "@/domain/entities/player";
import {
  WEATHER_LABELS_PT,
  type AttackFocus,
  type MarkingStyle,
  type PenaltySide,
  type TacticalFormation,
  type TacticalMentality,
} from "@/domain/types/enums";
import { ClubBadge } from "@/presentation/components/club-badge";
import {
  LivePenaltyModal,
  type ActivePenaltyPrompt,
} from "@/presentation/components/match/live-penalty-modal";
import { MatchClassicView } from "@/presentation/components/match/match-classic-view";
import {
  MatchTacticsPanel,
  type LiveSubRecord,
} from "@/presentation/components/match/match-tactics-panel";
import { VarDramaticOverlay } from "@/presentation/components/match/var-dramatic-overlay";
import { CustomSelect } from "@/presentation/components/ui/custom-select";
import { KNOCKOUT_STAGE_LABELS_PT } from "@/presentation/lib/format";
import {
  isMatchSoundMuted,
  playMatchSound,
  setMatchSoundMuted,
  startAmbientSound,
  stopAmbientSounds,
} from "@/presentation/lib/match-sound";
import {
  findVarCeremonyForEvent,
  type VarCeremonyData,
} from "@/presentation/lib/var-ceremony";
import { useGameStore } from "@/presentation/stores/game-store";

const MENTALITY_LABELS: Readonly<Record<TacticalMentality, string>> = {
  defensive: "Defensiva",
  balanced: "Equilibrada",
  attacking: "Ofensiva",
};

function resolveClubStarters(
  players: readonly Player[],
  clubId: string,
  starterIds: readonly string[],
): Player[] {
  const clubPlayers = players.filter((p) => p.clubId === clubId && !p.isYouth);
  const byId = new Map(clubPlayers.map((p) => [p.id, p]));
  const orderedChosen: Player[] = [];
  const chosenSet = new Set<string>();
  for (const id of starterIds) {
    const found = byId.get(id);
    if (found && !chosenSet.has(found.id)) {
      orderedChosen.push(found);
      chosenSet.add(found.id);
    }
  }
  if (orderedChosen.length >= 11) return orderedChosen.slice(0, 11);
  const remaining = clubPlayers
    .filter((p) => !chosenSet.has(p.id))
    .sort((a, b) => b.overall - a.overall);
  return [...orderedChosen, ...remaining].slice(0, 11);
}

export function MatchLiveModal() {
  const liveMatch = useGameStore((s) => s.liveMatch);
  const activeSave = useGameStore((s) => s.activeSave);
  const commitLiveMatchday = useGameStore((s) => s.commitLiveMatchday);

  const [minute, setMinute] = useState(0);
  const [speed, setSpeed] = useState<0 | 1 | 2 | 4>(1);
  const [muted, setMuted] = useState(false);
  const [formation, setFormation] = useState<TacticalFormation>("4-4-2");
  const [mentality, setMentality] = useState<TacticalMentality>("balanced");
  const [markingStyle, setMarkingStyle] = useState<MarkingStyle>("heavy");
  const [attackFocus, setAttackFocus] = useState<AttackFocus>("center");
  const [halftimePaused, setHalftimePaused] = useState(false);
  const [showTacticsPanel, setShowTacticsPanel] = useState(false);
  const [activeVarCeremony, setActiveVarCeremony] = useState<VarCeremonyData | null>(null);
  const [activePenaltyPrompt, setActivePenaltyPrompt] = useState<ActivePenaltyPrompt | null>(null);
  const [resolvedPenalties, setResolvedPenalties] = useState<LivePenaltyDecisionDto[]>([]);
  const [suppressedEventIndices, setSuppressedEventIndices] = useState<Set<number>>(new Set());
  const [subsUsed, setSubsUsed] = useState<LiveSubRecord[]>([]);
  const [liveUserStarters, setLiveUserStarters] = useState<Player[]>([]);
  const [tacticalEvents, setTacticalEvents] = useState<MatchEvent[]>([]);

  const playedKeysRef = useRef<Set<string>>(new Set());
  const triggeredVarKeysRef = useRef<Set<string>>(new Set());
  const triggeredPenaltyKeysRef = useRef<Set<string>>(new Set());
  const halftimeDoneRef = useRef(false);
  const lastActiveSpeedRef = useRef<1 | 2 | 4>(1);

  useEffect(() => {
    setMuted(isMatchSoundMuted());
  }, []);

  useEffect(() => {
    if (!liveMatch || !activeSave) return;
    setMinute(0);
    setSpeed(1);
    lastActiveSpeedRef.current = 1;
    setHalftimePaused(false);
    setShowTacticsPanel(false);
    setActiveVarCeremony(null);
    setActivePenaltyPrompt(null);
    setResolvedPenalties([]);
    setSuppressedEventIndices(new Set());
    halftimeDoneRef.current = false;
    setSubsUsed([]);
    setTacticalEvents([]);
    playedKeysRef.current.clear();
    triggeredVarKeysRef.current.clear();
    triggeredPenaltyKeysRef.current.clear();

    const uClub = liveMatch.isUserHome ? liveMatch.homeClub : liveMatch.awayClub;
    setFormation(uClub.tactics.formation);
    setMentality(uClub.tactics.mentality);
    setMarkingStyle(uClub.tactics.markingStyle ?? "heavy");
    setAttackFocus(uClub.tactics.attackFocus ?? "center");
    setLiveUserStarters(
      resolveClubStarters(
        activeSave.world.players,
        uClub.id,
        liveMatch.userLineup?.orderedStarterIds ?? uClub.tactics.starterIds,
      ),
    );
  }, [liveMatch?.fixture.id]); // eslint-disable-line react-hooks/exhaustive-deps

  // Clock progression with slower readable pace, dwell on notable plays, halftime pause, VAR & live penalty prompts
  useEffect(() => {
    if (
      !liveMatch ||
      speed === 0 ||
      minute >= 90 ||
      halftimePaused ||
      showTacticsPanel ||
      activeVarCeremony ||
      activePenaltyPrompt
    ) {
      return;
    }
    const notableTypes = new Set<MatchEvent["type"]>([
      "goal",
      "penalty_awarded",
      "red_card",
      "yellow_card",
      "offside",
      "injury",
      "var_goal_disallowed",
      "var_penalty_awarded",
      "var_foul_card",
      "big_chance",
      "penalty_saved",
    ]);
    const hasNotableAtMinute =
      liveMatch.events.some((e) => e.minute === minute && notableTypes.has(e.type)) ||
      tacticalEvents.some((e) => e.minute === minute) ||
      resolvedPenalties.some(
        (p) => Math.min(90, Math.max(p.penaltyMinute, p.originalOutcomeMinute)) === minute,
      );
    const baseMs = speed === 1 ? 950 : speed === 2 ? 500 : 220;
    const dwellMs = hasNotableAtMinute
      ? speed === 1
        ? 650
        : speed === 2
          ? 350
          : 120
      : 0;
    const timer = setTimeout(() => {
      setMinute((m) => {
        const next = Math.min(90, m + 1);
        if (next === 45 && !halftimeDoneRef.current) {
          halftimeDoneRef.current = true;
          setHalftimePaused(true);
          setSpeed(0);
        }
        return next;
      });
    }, baseMs + dwellMs);
    return () => clearTimeout(timer);
  }, [
    liveMatch,
    speed,
    minute,
    halftimePaused,
    showTacticsPanel,
    activeVarCeremony,
    activePenaltyPrompt,
    tacticalEvents,
    resolvedPenalties,
  ]);

  // Trigger dramatic VAR ceremony & pause playback on every `var_review`
  useEffect(() => {
    if (!liveMatch || minute >= 90 || activeVarCeremony) return;
    for (let i = 0; i < liveMatch.events.length; i++) {
      const ev = liveMatch.events[i];
      if (!ev || ev.type !== "var_review" || ev.minute !== minute) continue;
      const key = `${ev.minute}:${i}`;
      if (triggeredVarKeysRef.current.has(key)) continue;
      triggeredVarKeysRef.current.add(key);
      const ceremony = findVarCeremonyForEvent(liveMatch.events, i);
      if (ceremony) {
        if (speed === 1 || speed === 2 || speed === 4) {
          lastActiveSpeedRef.current = speed;
        }
        setSpeed(0);
        setActiveVarCeremony(ceremony);
        return;
      }
    }
  }, [liveMatch, minute, speed, activeVarCeremony]);

  // Trigger live interactive Penalty Taker prompt when the user's team wins a penalty
  useEffect(() => {
    if (
      !liveMatch ||
      !activeSave?.userClubId ||
      minute >= 90 ||
      activeVarCeremony ||
      activePenaltyPrompt
    ) {
      return;
    }
    const userClubId = activeSave.userClubId;
    const oppClubId = liveMatch.isUserHome ? liveMatch.awayClub.id : liveMatch.homeClub.id;

    for (let i = 0; i < liveMatch.events.length; i++) {
      const ev = liveMatch.events[i];
      if (!ev) continue;
      if (ev.type !== "penalty_awarded" && ev.type !== "var_penalty_awarded") continue;
      if ((ev.clubId !== userClubId && ev.clubId !== oppClubId) || ev.minute !== minute) continue;

      const key = `${ev.minute}:${ev.type}:${i}`;
      if (triggeredPenaltyKeysRef.current.has(key)) continue;
      triggeredPenaltyKeysRef.current.add(key);

      const side: PenaltySide = ev.clubId === userClubId ? "for" : "against";
      const kickingClubId = side === "for" ? userClubId : oppClubId;
      const defendingClubId = side === "for" ? oppClubId : userClubId;

      let originallyScored = false;
      let originalOutcomeMinute = Math.min(89, ev.minute + 1);
      let originalOutcomeIndex = -1;
      let originalScorerId: string | null = ev.playerId;

      for (let j = i + 1; j < liveMatch.events.length; j++) {
        const cand = liveMatch.events[j];
        if (!cand) continue;
        if (cand.minute > ev.minute + 2) break;
        if (cand.type === "goal" && cand.clubId === kickingClubId) {
          originallyScored = true;
          originalOutcomeMinute = cand.minute;
          originalOutcomeIndex = j;
          originalScorerId = cand.playerId;
          break;
        }
        if (cand.type === "penalty_saved" && cand.clubId === defendingClubId) {
          originallyScored = false;
          originalOutcomeMinute = cand.minute;
          originalOutcomeIndex = j;
          originalScorerId = cand.playerId;
          break;
        }
      }

      if (speed === 1 || speed === 2 || speed === 4) {
        lastActiveSpeedRef.current = speed;
      }
      setSpeed(0);
      setActivePenaltyPrompt({
        key,
        side,
        penaltyMinute: ev.minute,
        isVar: ev.type === "var_penalty_awarded",
        originallyScored,
        originalOutcomeMinute,
        originalOutcomeIndex,
        originalScorerId,
      });
      return;
    }
  }, [liveMatch, activeSave?.userClubId, minute, speed, activeVarCeremony, activePenaltyPrompt]);

  // Ambient stadium crowd (+ rain layer on rainy matches) — stable deps so audio never restarts each tick
  const isAmbientActive = Boolean(liveMatch) && !muted && minute < 90 && speed > 0;
  const ambientWeather = liveMatch?.weather.type ?? "clear";
  useEffect(() => {
    if (!isAmbientActive) {
      stopAmbientSounds();
      return;
    }
    startAmbientSound("crowd", muted);
    if (ambientWeather === "rain" || ambientWeather === "heavy_rain") {
      startAmbientSound("rain", muted);
    }
    return () => stopAmbientSounds();
  }, [isAmbientActive, ambientWeather, muted]);

  // Classic Brasfoot match keyboard shortcuts: Space/Enter (tactics), F1-F4 (speed)
  useEffect(() => {
    if (!liveMatch) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.target instanceof HTMLInputElement || e.target instanceof HTMLTextAreaElement) return;
      if (activeVarCeremony || activePenaltyPrompt) return;
      if (e.key === " " || e.key === "Enter") {
        if (minute >= 90) return;
        e.preventDefault();
        setShowTacticsPanel((prev) => {
          const next = !prev;
          if (next) {
            setSpeed(0);
          } else if (minute < 90) {
            setHalftimePaused(false);
            setMinute((m) => (m === 45 ? 46 : m));
            setSpeed(lastActiveSpeedRef.current);
          }
          return next;
        });
      } else if (e.key === "F1") {
        e.preventDefault();
        setSpeed(0);
      } else if (e.key === "F2") {
        e.preventDefault();
        lastActiveSpeedRef.current = 1;
        setSpeed(1);
      } else if (e.key === "F3") {
        e.preventDefault();
        lastActiveSpeedRef.current = 2;
        setSpeed(2);
      } else if (e.key === "F4") {
        e.preventDefault();
        lastActiveSpeedRef.current = 4;
        setSpeed(4);
      }
    };
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [liveMatch, minute, activeVarCeremony, activePenaltyPrompt]);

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
      if (!ev || ev.minute !== minute || suppressedEventIndices.has(i)) continue;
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
      } else if (ev.type === "var_review") {
        // Sound cues for var_review are orchestrated inside VarDramaticOverlay
      } else if (ev.type === "var_goal_disallowed") {
        if (!activeVarCeremony) playMatchSound("offside", muted);
      } else if (ev.type === "var_penalty_awarded") {
        if (!activeVarCeremony) playMatchSound("penalty", muted);
      } else if (ev.type === "penalty_awarded") {
        if (!activePenaltyPrompt) playMatchSound("penalty", muted);
      } else if (ev.type === "var_foul_card") {
        if (!activeVarCeremony) playMatchSound("foul", muted);
      } else if (ev.type === "penalty_shootout") {
        playMatchSound("penalty", muted);
      } else if (ev.type === "injury") {
        playMatchSound("injury", muted);
      }
    }
  }, [liveMatch, minute, muted, activeVarCeremony, activePenaltyPrompt, suppressedEventIndices]);

  const visibleEvents = useMemo(() => {
    if (!liveMatch) return [];
    const baseEvents = liveMatch.events.filter((_, idx) => !suppressedEventIndices.has(idx));
    const userClubIdVal = activeSave?.userClubId ?? null;
    const oppClubIdVal = liveMatch.isUserHome ? liveMatch.awayClub.id : liveMatch.homeClub.id;
    const penEvents: MatchEvent[] = resolvedPenalties.map((p) => {
      const isForUser = (p.side ?? "for") === "for";
      const kickingId = isForUser ? userClubIdVal : oppClubIdVal;
      const defendingId = isForUser ? oppClubIdVal : userClubIdVal;
      return {
        minute: Math.min(90, Math.max(p.penaltyMinute, p.originalOutcomeMinute)),
        type: p.scored ? ("goal" as const) : ("penalty_saved" as const),
        clubId: p.scored ? kickingId : defendingId,
        playerId: p.kickerId,
        secondaryPlayerId: null,
        description: p.description,
      };
    });
    const subEvents: MatchEvent[] = subsUsed.map((s) => ({
      minute: s.minute,
      type: "substitution" as const,
      clubId: userClubIdVal,
      playerId: s.playerId,
      secondaryPlayerId: s.outPlayerId,
      description: `Substituição: ${s.inName} entra no lugar de ${s.outName} aos ${s.minute}'.`,
    }));
    return [...baseEvents, ...penEvents, ...subEvents, ...tacticalEvents]
      .filter((e) => e.minute <= minute)
      .sort((a, b) => b.minute - a.minute);
  }, [
    liveMatch,
    minute,
    subsUsed,
    tacticalEvents,
    resolvedPenalties,
    suppressedEventIndices,
    activeSave?.userClubId,
  ]);

  const { currentHomeGoals, currentAwayGoals } = useMemo(() => {
    if (!liveMatch) {
      return { currentHomeGoals: 0, currentAwayGoals: 0 };
    }
    let netHomePenaltyDelta = 0;
    let netAwayPenaltyDelta = 0;
    for (const p of resolvedPenalties) {
      const isForUser = (p.side ?? "for") === "for";
      const isHomeKick = isForUser ? liveMatch.isUserHome : !liveMatch.isUserHome;
      const delta = (p.scored ? 1 : 0) - (p.originallyScored ? 1 : 0);
      if (isHomeKick) netHomePenaltyDelta += delta;
      else netAwayPenaltyDelta += delta;
    }
    let h = 0;
    let a = 0;
    for (let i = 0; i < liveMatch.events.length; i++) {
      if (suppressedEventIndices.has(i)) continue;
      const e = liveMatch.events[i];
      if (!e || e.minute > minute || e.type !== "goal") continue;
      if (e.clubId === liveMatch.homeClub.id) h += 1;
      else if (e.clubId === liveMatch.awayClub.id) a += 1;
    }
    for (const p of resolvedPenalties) {
      const outcomeMin = Math.min(90, Math.max(p.penaltyMinute, p.originalOutcomeMinute));
      if (outcomeMin > minute || !p.scored) continue;
      const isForUser = (p.side ?? "for") === "for";
      const isHomeKick = isForUser ? liveMatch.isUserHome : !liveMatch.isUserHome;
      if (isHomeKick) h += 1;
      else a += 1;
    }
    if (minute >= 90) {
      h = Math.max(0, liveMatch.finalHomeGoals + netHomePenaltyDelta);
      a = Math.max(0, liveMatch.finalAwayGoals + netAwayPenaltyDelta);
    }
    return { currentHomeGoals: h, currentAwayGoals: a };
  }, [liveMatch, minute, resolvedPenalties, suppressedEventIndices]);

  const oppStarters = useMemo(() => {
    if (!liveMatch || !activeSave) return [];
    const oppClub = liveMatch.isUserHome ? liveMatch.awayClub : liveMatch.homeClub;
    return resolveClubStarters(
      activeSave.world.players,
      oppClub.id,
      liveMatch.opponentLineup?.orderedStarterIds ?? oppClub.tactics.starterIds,
    );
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

  const userClubId = activeSave.userClubId;
  const userClubObjForBench = liveMatch.isUserHome ? liveMatch.homeClub : liveMatch.awayClub;
  const onPitchIds = new Set(liveUserStarters.map((p) => p.id));
  const subbedOutIds = new Set(subsUsed.map((s) => s.outPlayerId));
  const configuredBenchIds =
    liveMatch.userLineup?.orderedBenchIds ?? userClubObjForBench.tactics.benchIds;
  const seniorUserPlayers = activeSave.world.players.filter(
    (p) =>
      p.clubId === userClubId &&
      !p.isYouth &&
      !onPitchIds.has(p.id) &&
      !subbedOutIds.has(p.id),
  );
  const bench =
    configuredBenchIds !== undefined
      ? (() => {
          const byId = new Map(seniorUserPlayers.map((p) => [p.id, p]));
          return configuredBenchIds
            .map((id) => byId.get(id))
            .filter((p): p is Player => p !== undefined);
        })()
      : seniorUserPlayers.sort((a, b) => b.overall - a.overall).slice(0, 12);

  const effectiveHomeClub = liveMatch.isUserHome
    ? {
        ...liveMatch.homeClub,
        tactics: { ...liveMatch.homeClub.tactics, formation, mentality },
      }
    : liveMatch.homeClub;
  const effectiveAwayClub = !liveMatch.isUserHome
    ? {
        ...liveMatch.awayClub,
        tactics: { ...liveMatch.awayClub.tactics, formation, mentality },
      }
    : liveMatch.awayClub;

  const effectiveHomeStarters = liveMatch.isUserHome ? liveUserStarters : oppStarters;
  const effectiveAwayStarters = !liveMatch.isUserHome ? liveUserStarters : oppStarters;

  const setPlaybackSpeed = (nextSpeed: 0 | 1 | 2 | 4) => {
    if (nextSpeed === 1 || nextSpeed === 2 || nextSpeed === 4) {
      lastActiveSpeedRef.current = nextSpeed;
      if (halftimePaused) {
        setHalftimePaused(false);
        setMinute((m) => (m === 45 ? 46 : m));
      }
      if (showTacticsPanel) setShowTacticsPanel(false);
    }
    setSpeed(nextSpeed);
  };

  const openTacticsPanel = () => {
    if (speed === 1 || speed === 2 || speed === 4) {
      lastActiveSpeedRef.current = speed;
    }
    setSpeed(0);
    setShowTacticsPanel(true);
  };

  const resumeFromPause = () => {
    setShowTacticsPanel(false);
    if (halftimePaused) {
      setHalftimePaused(false);
      setMinute((m) => (m === 45 ? 46 : m));
    }
    if (minute < 90) {
      setSpeed(lastActiveSpeedRef.current);
    }
  };

  const handleFormationChange = (nextFormation: TacticalFormation) => {
    if (nextFormation === formation) return;
    setFormation(nextFormation);
    setTacticalEvents((prev) => [
      ...prev,
      {
        minute: Math.max(1, minute),
        type: "tactical_change" as MatchEvent["type"],
        clubId: userClubId,
        playerId: null,
        secondaryPlayerId: null,
        description: `Alteração tática: equipe passa a jogar no ${nextFormation} aos ${Math.max(1, minute)}'.`,
      },
    ]);
  };

  const handleMentalityChange = (nextMentality: TacticalMentality) => {
    if (nextMentality === mentality) return;
    setMentality(nextMentality);
    setTacticalEvents((prev) => [
      ...prev,
      {
        minute: Math.max(1, minute),
        type: "tactical_change" as MatchEvent["type"],
        clubId: userClubId,
        playerId: null,
        secondaryPlayerId: null,
        description: `Postura ajustada para ${MENTALITY_LABELS[nextMentality]} aos ${Math.max(1, minute)}'.`,
      },
    ]);
  };

  const handleSwapPitchSlots = (slotA: number, slotB: number) => {
    setLiveUserStarters((prev) => {
      if (slotA < 0 || slotB < 0 || slotA >= prev.length || slotB >= prev.length) return prev;
      const next = [...prev];
      const playerA = next[slotA];
      const playerB = next[slotB];
      if (!playerA || !playerB) return prev;
      next[slotA] = playerB;
      next[slotB] = playerA;
      return next;
    });
  };

  const handleSubstitute = (outPlayer: Player, inPlayer: Player) => {
    if (subsUsed.length >= 5 || minute >= 90) return;
    playMatchSound("substitution", muted);
    const subMinute = Math.max(1, minute);
    setLiveUserStarters((prev) =>
      prev.map((p) => (p.id === outPlayer.id ? inPlayer : p)),
    );
    setSubsUsed((prev) => [
      ...prev,
      {
        playerId: inPlayer.id,
        outPlayerId: outPlayer.id,
        minute: subMinute,
        inName: inPlayer.name,
        outName: outPlayer.name,
      },
    ]);
  };

  const handleFastFinish = () => {
    halftimeDoneRef.current = true;
    setHalftimePaused(false);
    setShowTacticsPanel(false);
    setActiveVarCeremony(null);
    setActivePenaltyPrompt(null);
    setMinute(90);
  };

  const handlePenaltyComplete = (decision: LivePenaltyDecisionDto) => {
    const prompt = activePenaltyPrompt;
    setActivePenaltyPrompt(null);
    setResolvedPenalties((prev) => [...prev, decision]);
    if (prompt && prompt.originalOutcomeIndex !== -1) {
      setSuppressedEventIndices((prev) => {
        const next = new Set(prev);
        next.add(prompt.originalOutcomeIndex);
        return next;
      });
    }
    const nextMin = Math.min(89, Math.max(decision.penaltyMinute, decision.originalOutcomeMinute));
    setMinute((m) => Math.max(m, nextMin));
    if (!halftimePaused && !showTacticsPanel && !activeVarCeremony && nextMin < 90) {
      setSpeed(lastActiveSpeedRef.current);
    }
  };

  const handleVarComplete = () => {
    const completed = activeVarCeremony;
    setActiveVarCeremony(null);
    if (completed) {
      setMinute((m) => Math.max(m, completed.verdictMinute));
    }
    if (!halftimePaused && !showTacticsPanel && minute < 90) {
      setSpeed(lastActiveSpeedRef.current);
    }
  };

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
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/80 p-4"
      style={{ backgroundColor: "rgba(2, 6, 23, 0.86)" }}
    >
      <div
        className={`flex max-h-[94vh] w-full flex-col overflow-hidden rounded-2xl border border-[var(--border-subtle)] bg-[var(--bg-surface)] shadow-2xl transition-all duration-200 ${
          showTacticsPanel ? "max-w-[96vw] xl:max-w-[1440px]" : "max-w-6xl"
        }`}
        style={{ maxHeight: "94vh", backgroundColor: "var(--bg-surface)" }}
      >
        {/* Scoreboard */}
        <div className="border-b border-[var(--border-subtle)] bg-[var(--bg-elevated)] px-5 py-2.5">
          <div className="flex flex-wrap items-center justify-between gap-2 text-xs text-[var(--text-secondary)]">
            <span className="font-bold text-[var(--accent-secondary)]">
              {liveMatch.competitionName} · {stageLabel}
            </span>
            <span className="inline-flex items-center gap-1.5 rounded-full border border-[var(--border-subtle)] bg-[var(--bg-surface)] px-2.5 py-0.5">
              <CloudRain className="h-3.5 w-3.5 text-sky-400" />
              {WEATHER_LABELS_PT[liveMatch.weather.type]} · {liveMatch.weather.temperatureC}°C
            </span>
          </div>

          <div className="mt-2 flex items-center justify-between gap-4">
            <div className="flex flex-1 items-center justify-end gap-3 text-right">
              <span className="text-base font-bold sm:text-lg">{liveMatch.homeClub.name}</span>
              <ClubBadge
                assetKey={liveMatch.homeClub.assetKey}
                name={liveMatch.homeClub.name}
                primaryColor={liveMatch.homeClub.primaryColor}
                secondaryColor={liveMatch.homeClub.secondaryColor}
                size={36}
              />
            </div>

            <div className="rounded-xl border border-[var(--border-subtle)] bg-slate-950 px-5 py-2 text-center shadow-inner">
              <div className="text-2xl font-black tracking-wider text-amber-400">
                {currentHomeGoals} : {currentAwayGoals}
              </div>
              {hasPenalties && (
                <div className="text-[11px] font-bold text-sky-300">
                  Pênaltis: {liveMatch.penaltyHomeGoals} x {liveMatch.penaltyAwayGoals}
                </div>
              )}
              <div className="text-[11px] font-bold text-emerald-400">
                {minute >= 90 ? "ENCERRADO" : halftimePaused ? "INTERVALO · 45'" : `${minute}'`}
              </div>
            </div>

            <div className="flex flex-1 items-center justify-start gap-3">
              <ClubBadge
                assetKey={liveMatch.awayClub.assetKey}
                name={liveMatch.awayClub.name}
                primaryColor={liveMatch.awayClub.primaryColor}
                secondaryColor={liveMatch.awayClub.secondaryColor}
                size={36}
              />
              <span className="text-base font-bold sm:text-lg">{liveMatch.awayClub.name}</span>
            </div>
          </div>

          <div className="mt-2 h-2 w-full overflow-hidden rounded-full bg-slate-900">
            <div
              className="h-full bg-[var(--accent-primary)] transition-all duration-150"
              style={{ width: `${(minute / 90) * 100}%` }}
            />
          </div>
        </div>

        {/* Controls */}
        <div className="flex flex-wrap items-center justify-between gap-2 border-b border-[var(--border-subtle)] px-5 py-2.5 text-xs">
          <div className="flex flex-wrap items-center gap-1.5">
            <button
              type="button"
              onClick={() => setPlaybackSpeed(0)}
              className={`rounded-md border px-2.5 py-1 ${speed === 0 ? "border-[var(--accent-primary)] bg-[var(--accent-primary)]/20" : "border-[var(--border-subtle)]"}`}
              title="Pausar"
            >
              <Pause className="h-3.5 w-3.5" />
            </button>
            <button
              type="button"
              onClick={() => setPlaybackSpeed(1)}
              className={`rounded-md border px-2.5 py-1 font-semibold ${speed === 1 ? "border-[var(--accent-primary)] bg-[var(--accent-primary)] text-[var(--accent-contrast)]" : "border-[var(--border-subtle)]"}`}
            >
              <Play className="mr-0.5 inline h-3 w-3" />1x
            </button>
            <button
              type="button"
              onClick={() => setPlaybackSpeed(2)}
              className={`rounded-md border px-2.5 py-1 font-semibold ${speed === 2 ? "border-[var(--accent-primary)] bg-[var(--accent-primary)] text-[var(--accent-contrast)]" : "border-[var(--border-subtle)]"}`}
            >
              2x
            </button>
            <button
              type="button"
              onClick={() => setPlaybackSpeed(4)}
              className={`rounded-md border px-2.5 py-1 font-semibold ${speed === 4 ? "border-[var(--accent-primary)] bg-[var(--accent-primary)] text-[var(--accent-contrast)]" : "border-[var(--border-subtle)]"}`}
            >
              4x
            </button>
            <button
              type="button"
              onClick={handleFastFinish}
              className="inline-flex items-center gap-1 rounded-md border border-[var(--border-subtle)] bg-[var(--bg-elevated)] px-2.5 py-1 font-semibold hover:border-[var(--accent-secondary)]"
            >
              <FastForward className="h-3.5 w-3.5" />
              Fim rápido
            </button>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <button
              type="button"
              disabled={minute >= 90}
              onClick={() => (showTacticsPanel ? resumeFromPause() : openTacticsPanel())}
              className={`inline-flex items-center gap-1.5 rounded-lg border px-3 py-1 font-bold transition ${
                showTacticsPanel
                  ? "border-[var(--accent-primary)] bg-[var(--accent-primary)] text-slate-950"
                  : "border-[var(--accent-primary)]/50 bg-[var(--accent-primary)]/15 text-[var(--accent-primary)] hover:bg-[var(--accent-primary)]/25"
              } disabled:opacity-40`}
            >
              <Shield className="h-3.5 w-3.5" />
              Tática &amp; Trocas ({subsUsed.length}/5)
            </button>

            <CustomSelect
              value={formation}
              onChange={(v) => handleFormationChange(v as TacticalFormation)}
              className="w-24"
              options={[
                { value: "5-4-1", label: "5-4-1" },
                { value: "5-3-2", label: "5-3-2" },
                { value: "4-5-1", label: "4-5-1" },
                { value: "4-4-2", label: "4-4-2" },
                { value: "4-3-3", label: "4-3-3" },
                { value: "3-5-2", label: "3-5-2" },
                { value: "3-4-3", label: "3-4-3" },
                { value: "4-2-3-1", label: "4-2-3-1" },
                { value: "4-1-4-1", label: "4-1-4-1" },
              ]}
            />

            <CustomSelect
              value={mentality}
              onChange={(v) => handleMentalityChange(v as TacticalMentality)}
              className="w-32"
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
          </div>
        </div>

        {/* Body */}
        <div className="flex-1 space-y-4 overflow-y-auto px-5 py-4">
          {/* Halftime Locker Room Banner */}
          {halftimePaused && !showTacticsPanel && (
            <div className="flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-amber-400/50 bg-amber-500/15 px-5 py-3.5 shadow-lg">
              <div>
                <p className="text-xs font-black uppercase tracking-wider text-amber-300">
                  Intervalo — Fim do 1º Tempo (45&apos;)
                </p>
                <p className="text-xs text-amber-100/90">
                  Placar parcial: <strong>{liveMatch.homeClub.name} {currentHomeGoals} x {currentAwayGoals} {liveMatch.awayClub.name}</strong>
                </p>
              </div>
              <div className="flex flex-wrap gap-2">
                <button
                  type="button"
                  onClick={openTacticsPanel}
                  className="inline-flex items-center gap-1.5 rounded-xl border border-amber-300/60 bg-amber-400/20 px-4 py-2 text-xs font-bold text-amber-100 hover:bg-amber-400/30"
                >
                  <Shield className="h-3.5 w-3.5" />
                  Ajustar Tática &amp; Trocas
                </button>
                <button
                  type="button"
                  onClick={resumeFromPause}
                  className="inline-flex items-center gap-1.5 rounded-xl bg-[var(--accent-primary)] px-4 py-2 text-xs font-black text-slate-950 hover:opacity-90"
                >
                  <Play className="h-3.5 w-3.5 fill-current" />
                  Iniciar 2º Tempo (46&apos;)
                </button>
              </div>
            </div>
          )}

          {/* Full Interactive Tactics & Substitution Panel (Dual-Pitch Brasfoot Layout!) */}
          {showTacticsPanel && (() => {
            const userClubObj = liveMatch.isUserHome ? liveMatch.homeClub : liveMatch.awayClub;
            const oppClubObj = liveMatch.isUserHome ? liveMatch.awayClub : liveMatch.homeClub;
            const shirtNumbers = liveMatch.userLineup?.shirtNumbersByPlayerId ?? {};
            const oppShirtNumbers = liveMatch.opponentLineup?.shirtNumbersByPlayerId ?? {};
            const roles = liveMatch.userLineup?.roles ?? {
              captainId: userClubObj.tactics.captainId,
              freeKickTakerId: userClubObj.tactics.freeKickTakerId ?? null,
              cornerTakerId: userClubObj.tactics.cornerTakerId ?? null,
            };
            const oppRoles = liveMatch.opponentLineup?.roles ?? {
              captainId: oppClubObj.tactics.captainId,
              freeKickTakerId: oppClubObj.tactics.freeKickTakerId ?? null,
              cornerTakerId: oppClubObj.tactics.cornerTakerId ?? null,
            };

            return (
              <MatchTacticsPanel
                userClub={userClubObj}
                opponentClub={oppClubObj}
                homeClub={liveMatch.homeClub}
                awayClub={liveMatch.awayClub}
                currentHomeGoals={currentHomeGoals}
                currentAwayGoals={currentAwayGoals}
                isUserHome={liveMatch.isUserHome}
                stadiumName={liveMatch.homeClub.stadiumName}
                attendance={liveMatch.attendance ?? 0}
                gateRevenue={liveMatch.gateRevenue ?? 0}
                homePossession={liveMatch.homePossession}
                homeShots={liveMatch.homeShots}
                awayShots={liveMatch.awayShots}
                homeXg={liveMatch.homeXg}
                awayXg={liveMatch.awayXg}
                currentDate={activeSave.currentDate}
                formation={formation}
                mentality={mentality}
                markingStyle={markingStyle}
                attackFocus={attackFocus}
                onFormationChange={handleFormationChange}
                onMentalityChange={handleMentalityChange}
                onMarkingStyleChange={setMarkingStyle}
                onAttackFocusChange={setAttackFocus}
                onPitchPlayers={liveUserStarters}
                opponentStarters={oppStarters}
                benchPlayers={bench}
                shirtNumbersByPlayerId={shirtNumbers}
                opponentShirtNumbersByPlayerId={oppShirtNumbers}
                roles={roles}
                opponentRoles={oppRoles}
                formationLayouts={liveMatch.formationLayouts}
                events={visibleEvents}
                minute={minute}
                subsUsed={subsUsed}
                isHalftime={halftimePaused}
                onSwapPitchSlots={handleSwapPitchSlots}
                onSubstitute={handleSubstitute}
                onResume={resumeFromPause}
              />
            );
          })()}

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

          {!showTacticsPanel && (() => {
            const latestEvent = visibleEvents[0] ?? null;
            const eventToneClass = (type: MatchEvent["type"]) =>
              type === "goal"
                ? "border-emerald-400/50 bg-emerald-500/20 font-bold text-emerald-200"
                : type === "var_review"
                  ? "border-fuchsia-400/50 bg-fuchsia-500/20 font-bold text-fuchsia-200"
                  : type === "var_goal_disallowed"
                    ? "border-rose-500/50 bg-rose-600/25 font-bold text-rose-200"
                    : type === "var_penalty_awarded" || type === "penalty_awarded"
                      ? "border-amber-400/50 bg-amber-500/25 font-bold text-amber-200"
                      : type === "var_foul_card"
                        ? "border-orange-400/50 bg-orange-500/25 font-semibold text-orange-200"
                        : type === "penalty_shootout" || type === "penalty_saved"
                          ? "border-sky-400/50 bg-sky-500/20 font-bold text-sky-200"
                          : type === "big_chance"
                            ? "border-cyan-400/35 bg-cyan-500/15 font-semibold text-cyan-100"
                            : type === "substitution"
                              ? "border-indigo-400/40 bg-indigo-500/20 text-indigo-200"
                              : type === "offside"
                                ? "border-orange-400/35 bg-orange-500/15 text-orange-200"
                                : type === "red_card"
                                  ? "border-rose-500/40 bg-rose-500/20 text-rose-200"
                                  : type === "yellow_card"
                                    ? "border-amber-400/35 bg-amber-500/15 text-amber-200"
                                    : "border-[var(--border-subtle)] bg-[var(--bg-surface)]/80 text-[var(--text-primary)]";

            return (
              <>
                {/* Brasfoot-style Lance a Lance directly below scoreboard */}
                <div className="space-y-2 rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-elevated)]/75 p-3 shadow-inner">
                  <div className="flex items-center justify-between gap-2">
                    <h3 className="text-[11px] font-black uppercase tracking-wider text-[var(--accent-secondary)]">
                      Lance a Lance
                    </h3>
                    <span className="font-mono text-[10px] font-bold text-[var(--text-secondary)]">
                      {visibleEvents.length} lance(s) · {minute}&apos;
                    </span>
                  </div>

                  {/* Live Highlight Strip */}
                  <div
                    className={`flex items-center gap-2.5 rounded-lg border px-3 py-2 text-xs transition-all ${
                      latestEvent
                        ? eventToneClass(latestEvent.type)
                        : "border-[var(--border-subtle)] bg-[var(--bg-surface)]/90 text-[var(--text-secondary)]"
                    }`}
                  >
                    <span className="shrink-0 rounded bg-slate-950/80 px-2 py-0.5 font-mono text-[11px] font-black text-amber-400">
                      {latestEvent ? `${latestEvent.minute}'` : `${minute}'`}
                    </span>
                    <span className="min-w-0 flex-1 truncate sm:whitespace-normal">
                      {latestEvent
                        ? latestEvent.description
                        : minute === 0
                          ? "Apita o árbitro! Bola rolando no gramado..."
                          : minute === 45
                            ? "Fim do 1º tempo! Equipes descem para o vestiário."
                            : minute >= 90
                              ? "Apito final! Confira o resumo da partida."
                              : "Bola rolando... aguardando as próximas emoções."}
                    </span>
                  </div>

                  {/* Compact Chronological Ticker (newest first) */}
                  {visibleEvents.length > 0 && (
                    <ul className="max-h-36 space-y-1 overflow-y-auto pr-1 text-[11px]">
                      {visibleEvents.map((e, i) => (
                        <li
                          key={`${e.minute}-${e.type}-${i}`}
                          className={`rounded-md border border-transparent px-2.5 py-1 ${eventToneClass(e.type)}`}
                        >
                          <span className="mr-2 font-mono font-bold opacity-80">{e.minute}&apos;</span>
                          {e.description}
                        </li>
                      ))}
                    </ul>
                  )}
                </div>

                <MatchClassicView
                  homeClub={effectiveHomeClub}
                  awayClub={effectiveAwayClub}
                  homeStarters={effectiveHomeStarters}
                  awayStarters={effectiveAwayStarters}
                  events={liveMatch.events}
                  minute={minute}
                  homePossession={liveMatch.homePossession}
                  homeShots={liveMatch.homeShots}
                  awayShots={liveMatch.awayShots}
                  homeXg={liveMatch.homeXg}
                  awayXg={liveMatch.awayXg}
                  currentHomeGoals={currentHomeGoals}
                  currentAwayGoals={currentAwayGoals}
                  roundSummary={liveMatch.roundSummary}
                  competitionName={liveMatch.competitionName}
                  subsUsed={subsUsed.map((s) => ({
                    playerId: s.playerId,
                    outPlayerId: s.outPlayerId,
                    minute: s.minute,
                    name: `${s.outName} ⇄ ${s.inName}`,
                  }))}
                  userClubId={activeSave.userClubId}
                />

                {/* Compact Substitutions Strip */}
                <div className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-elevated)]/60 px-4 py-2.5 text-xs">
                  <div className="flex min-w-0 flex-1 flex-wrap items-center gap-2">
                    <span className="inline-flex shrink-0 items-center gap-1 font-bold uppercase tracking-wider text-[var(--text-secondary)]">
                      <RefreshCw className="h-3.5 w-3.5" />
                      Trocas ({subsUsed.length}/5):
                    </span>
                    {subsUsed.length === 0 ? (
                      <span className="text-[11px] text-[var(--text-secondary)]">
                        Nenhuma substituição realizada ainda.
                      </span>
                    ) : (
                      <span className="truncate text-[11px]">
                        {subsUsed.map((s) => `${s.minute}' ${s.outName} ⇄ ${s.inName}`).join(" · ")}
                      </span>
                    )}
                  </div>
                  <button
                    type="button"
                    disabled={minute >= 90}
                    onClick={openTacticsPanel}
                    className="shrink-0 rounded-lg border border-[var(--accent-primary)]/50 bg-[var(--accent-primary)]/15 px-3.5 py-1.5 text-xs font-bold text-[var(--accent-primary)] hover:bg-[var(--accent-primary)]/25 disabled:opacity-40"
                  >
                    Abrir Prancheta / Substituir
                  </button>
                </div>
              </>
            );
          })()}

        </div>

        <div className="flex items-center justify-end border-t border-[var(--border-subtle)] px-6 py-3">
          <button
            type="button"
            disabled={minute < 90}
            onClick={() =>
              void commitLiveMatchday(
                mentality,
                subsUsed.map(({ playerId, outPlayerId, minute: m }) => ({
                  playerId,
                  outPlayerId,
                  minute: m,
                })),
                formation,
                resolvedPenalties,
                markingStyle,
                attackFocus,
              )
            }
            className="rounded-xl bg-[var(--accent-primary)] px-6 py-2.5 text-sm font-bold text-[var(--accent-contrast)] transition hover:opacity-90 disabled:opacity-40"
          >
            Concluir Rodada
          </button>
        </div>
      </div>

      {activeVarCeremony && (
        <VarDramaticOverlay
          ceremony={activeVarCeremony}
          club={
            activeVarCeremony.clubId === liveMatch.homeClub.id
              ? liveMatch.homeClub
              : activeVarCeremony.clubId === liveMatch.awayClub.id
                ? liveMatch.awayClub
                : null
          }
          isUserTeam={activeVarCeremony.clubId === activeSave.userClubId}
          muted={muted}
          onComplete={handleVarComplete}
        />
      )}

      {activePenaltyPrompt && (() => {
        const userClubObj = liveMatch.isUserHome ? liveMatch.homeClub : liveMatch.awayClub;
        const oppClubObj = liveMatch.isUserHome ? liveMatch.awayClub : liveMatch.homeClub;
        const sentOffIds = new Set(
          liveMatch.events
            .filter((e) => e.type === "red_card" && e.minute <= activePenaltyPrompt.penaltyMinute && e.playerId)
            .map((e) => e.playerId as string),
        );
        const eligibleUserPlayers = liveUserStarters.filter((p) => !sentOffIds.has(p.id));
        const eligibleOppPlayers = oppStarters.filter((p) => !sentOffIds.has(p.id));
        const isAttack = activePenaltyPrompt.side === "for";

        const oppKicker =
          eligibleOppPlayers.find((p) => p.id === activePenaltyPrompt.originalScorerId) ??
          [...eligibleOppPlayers]
            .filter((p) => p.primaryPosition !== "GOL")
            .sort((a, b) => b.overall - a.overall)[0] ??
          eligibleOppPlayers[0] ??
          oppStarters[0];

        const oppGk =
          oppStarters.find((p) => p.primaryPosition === "GOL") ?? oppStarters[0] ?? null;
        const userGk =
          liveUserStarters.find((p) => p.primaryPosition === "GOL") ?? liveUserStarters[0] ?? null;

        return (
          <LivePenaltyModal
            prompt={activePenaltyPrompt}
            userClub={userClubObj}
            opponentClub={oppClubObj}
            eligibleKickers={
              isAttack
                ? eligibleUserPlayers.length > 0
                  ? eligibleUserPlayers
                  : liveUserStarters
                : oppKicker
                  ? [oppKicker]
                  : []
            }
            goalkeeper={isAttack ? oppGk : userGk}
            captainId={isAttack ? userClubObj.tactics.captainId : oppClubObj.tactics.captainId}
            muted={muted}
            seedBase={activeSave.rngState + activePenaltyPrompt.penaltyMinute * 97}
            onComplete={handlePenaltyComplete}
          />
        );
      })()}
    </div>
  );
}
