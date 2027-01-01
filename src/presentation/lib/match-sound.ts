import { getRefAssetUrl } from "@/presentation/lib/assets-url";
import {
  detectAudioBursts,
  selectWhistleSegments,
  type AudioSegment,
} from "@/presentation/lib/whistle-slicer";

export type MatchSoundEffect =
  | "user_goal"
  | "opponent_goal"
  | "red_card"
  | "yellow_card"
  | "foul"
  | "offside"
  | "injury"
  | "halftime"
  | "fulltime"
  | "penalty"
  | "kickoff"
  | "substitution"
  | "trophy"
  | "deal_signed";

export type AmbientSoundKind = "crowd" | "rain";

const WHISTLE_TRACK_URL = "/audio/freesound_community-metal-whistle-6121.mp3";

const SOUND_PATHS: Readonly<Partial<Record<MatchSoundEffect, string>>> = {
  user_goal: getRefAssetUrl("sons/gol1.wav"),
  opponent_goal: getRefAssetUrl("sons/goladv.wav"),
  red_card: getRefAssetUrl("sons/expulsao.wav"),
  injury: getRefAssetUrl("sons/contusao.wav"),
  substitution: "/audio/substitution.wav",
  trophy: "/audio/vencendo_gol_campeao.mp3",
  deal_signed: "/audio/deal_signed.wav",
};

const AMBIENT_PATHS: Readonly<Record<AmbientSoundKind, string>> = {
  crowd: "/audio/crowd_stadium.mp3",
  rain: "/audio/rain_ambient.mp3",
};

const MUTE_KEY = "brasfoot-web:sound-muted";
const missingUrls = new Set<string>();
const activeAmbients = new Map<AmbientSoundKind, HTMLAudioElement>();

let audioCtx: AudioContext | null = null;
let activeWhistleSource: AudioBufferSourceNode | null = null;
let lastWhistleAtMs = 0;
let lastRawSfxAtMs = 0;
let lastRawSfxKey = "";
let whistleBufferPromise: Promise<{
  buffer: AudioBuffer;
  segments: {
    first: AudioSegment;
    second: AudioSegment;
    longestFifth: AudioSegment;
  };
} | null> | null = null;

function getAudioContext(): AudioContext | null {
  if (typeof window === "undefined") return null;
  const Ctx =
    window.AudioContext ||
    (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
  if (!Ctx) return null;
  if (!audioCtx) audioCtx = new Ctx();
  if (audioCtx.state === "suspended") {
    void audioCtx.resume().catch(() => {});
  }
  return audioCtx;
}

async function loadWhistleTrack() {
  if (missingUrls.has(WHISTLE_TRACK_URL)) return null;
  const ctx = getAudioContext();
  if (!ctx) return null;
  try {
    const res = await fetch(WHISTLE_TRACK_URL);
    if (!res.ok) {
      missingUrls.add(WHISTLE_TRACK_URL);
      return null;
    }
    const arrayBuf = await res.arrayBuffer();
    const buffer = await ctx.decodeAudioData(arrayBuf);
    const channelData = buffer.getChannelData(0);
    const detected = detectAudioBursts(channelData, buffer.sampleRate);
    return { buffer, segments: selectWhistleSegments(detected) };
  } catch {
    return null;
  }
}

function playWhistleSlot(
  slot: "first" | "second" | "longestFifth",
  volume = 0.42,
  enforceCooldown = false,
): void {
  const nowMs = Date.now();
  if (enforceCooldown && nowMs - lastWhistleAtMs < 380) return;
  lastWhistleAtMs = nowMs;

  if (!whistleBufferPromise) {
    whistleBufferPromise = loadWhistleTrack();
  }
  void whistleBufferPromise.then((loaded) => {
    const ctx = getAudioContext();
    if (!loaded || !ctx) {
      const seg = selectWhistleSegments([])[slot];
      const fallback = new Audio(WHISTLE_TRACK_URL);
      fallback.volume = volume;
      fallback.currentTime = seg.startSec;
      void fallback.play().catch(() => {});
      const durationMs = Math.max(250, Math.round((seg.endSec - seg.startSec) * 1000));
      setTimeout(() => {
        fallback.pause();
      }, durationMs);
      return;
    }

    if (activeWhistleSource) {
      try {
        activeWhistleSource.stop();
      } catch {
        // Ignore already-stopped node
      }
      activeWhistleSource = null;
    }

    const seg = loaded.segments[slot];
    const duration = Math.max(0.15, seg.endSec - seg.startSec);
    const source = ctx.createBufferSource();
    source.buffer = loaded.buffer;
    activeWhistleSource = source;
    source.onended = () => {
      if (activeWhistleSource === source) activeWhistleSource = null;
    };

    const gain = ctx.createGain();
    const now = ctx.currentTime;
    const fade = Math.min(0.02, duration * 0.16);
    gain.gain.setValueAtTime(0.001, now);
    gain.gain.linearRampToValueAtTime(volume, now + fade);
    gain.gain.setValueAtTime(volume, Math.max(now + fade, now + duration - fade));
    gain.gain.linearRampToValueAtTime(0.001, now + duration);

    source.connect(gain);
    gain.connect(ctx.destination);
    source.start(now, seg.startSec, duration);
  });
}

function playRawAudio(src: string, volume: number): void {
  if (missingUrls.has(src)) return;
  const nowMs = Date.now();
  if (src === lastRawSfxKey && nowMs - lastRawSfxAtMs < 250) return;
  lastRawSfxKey = src;
  lastRawSfxAtMs = nowMs;
  try {
    const audio = new Audio(src);
    audio.volume = volume;
    audio.addEventListener("error", () => missingUrls.add(src), { once: true });
    void audio.play().catch(() => {
      // Autoplay policies or missing optional files may reject playback.
    });
  } catch {
    // Ignore audio playback errors gracefully.
  }
}

export function isMatchSoundMuted(): boolean {
  if (typeof window === "undefined" || !window.localStorage) return false;
  return window.localStorage.getItem(MUTE_KEY) === "1";
}

export function setMatchSoundMuted(muted: boolean): void {
  if (typeof window === "undefined" || !window.localStorage) return;
  window.localStorage.setItem(MUTE_KEY, muted ? "1" : "0");
  if (muted) stopAmbientSounds();
}

export function playMatchSound(effect: MatchSoundEffect, muted?: boolean): void {
  if (typeof window === "undefined" || typeof Audio === "undefined") return;
  if (muted ?? isMatchSoundMuted()) return;

  // Metal whistle mappings requested by user:
  // 1st whistle -> kickoff, foul/yellow card, penalty
  // 2nd whistle -> halftime, offside, substitution (layered with substitution.wav)
  // 5th (longest) whistle -> fulltime
  switch (effect) {
    case "kickoff":
    case "penalty":
      playWhistleSlot("first", 0.42, false);
      return;
    case "foul":
    case "yellow_card":
      playWhistleSlot("first", 0.36, true);
      return;
    case "halftime":
      playWhistleSlot("second", 0.4, false);
      return;
    case "offside":
      playWhistleSlot("second", 0.36, true);
      return;
    case "substitution":
      playWhistleSlot("second", 0.32, false);
      playRawAudio(SOUND_PATHS.substitution ?? "/audio/substitution.wav", 0.28);
      return;
    case "fulltime":
      playWhistleSlot("longestFifth", 0.46, false);
      return;
    default: {
      const path = SOUND_PATHS[effect];
      if (!path) return;
      const vol = effect === "deal_signed" ? 0.3 : effect === "trophy" ? 0.38 : 0.42;
      playRawAudio(path, vol);
    }
  }
}

export function startAmbientSound(kind: AmbientSoundKind, muted?: boolean): void {
  if (typeof window === "undefined" || typeof Audio === "undefined") return;
  if (muted ?? isMatchSoundMuted()) {
    stopAmbientSounds();
    return;
  }
  const src = AMBIENT_PATHS[kind];
  if (missingUrls.has(src) || activeAmbients.has(kind)) return;
  try {
    const audio = new Audio(src);
    audio.loop = true;
    audio.volume = kind === "rain" ? 0.12 : 0.11;
    audio.addEventListener(
      "error",
      () => {
        missingUrls.add(src);
        activeAmbients.delete(kind);
      },
      { once: true },
    );
    activeAmbients.set(kind, audio);
    void audio.play().catch(() => {});
  } catch {
    // Ignore audio errors gracefully.
  }
}

export function stopAmbientSounds(): void {
  for (const audio of activeAmbients.values()) {
    try {
      audio.pause();
      audio.currentTime = 0;
    } catch {
      // Ignore cleanup errors.
    }
  }
  activeAmbients.clear();
}
