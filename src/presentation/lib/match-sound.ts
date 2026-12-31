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
  volume = 0.5,
): void {
  if (!whistleBufferPromise) {
    whistleBufferPromise = loadWhistleTrack();
  }
  void whistleBufferPromise.then((loaded) => {
    const ctx = getAudioContext();
    if (!loaded || !ctx) {
      // Fallback: play via HTMLAudioElement with estimated offset if Web Audio fails.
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

    const seg = loaded.segments[slot];
    const duration = Math.max(0.15, seg.endSec - seg.startSec);
    const source = ctx.createBufferSource();
    source.buffer = loaded.buffer;

    const gain = ctx.createGain();
    const now = ctx.currentTime;
    const fade = Math.min(0.015, duration * 0.15);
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
    case "foul":
    case "yellow_card":
    case "penalty":
      playWhistleSlot("first", 0.45);
      return;
    case "halftime":
    case "offside":
      playWhistleSlot("second", 0.45);
      return;
    case "substitution":
      playWhistleSlot("second", 0.35);
      playRawAudio(SOUND_PATHS.substitution ?? "/audio/substitution.wav", 0.3);
      return;
    case "fulltime":
      playWhistleSlot("longestFifth", 0.52);
      return;
    default: {
      const path = SOUND_PATHS[effect];
      if (!path) return;
      const vol = effect === "deal_signed" ? 0.32 : effect === "trophy" ? 0.42 : 0.45;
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
    audio.volume = kind === "rain" ? 0.16 : 0.14;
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
