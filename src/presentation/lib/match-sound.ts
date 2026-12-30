export type MatchSoundEffect =
  | "user_goal"
  | "opponent_goal"
  | "red_card"
  | "yellow_card"
  | "injury"
  | "halftime"
  | "fulltime"
  | "penalty"
  | "kickoff"
  | "substitution"
  | "trophy"
  | "deal_signed";

export type AmbientSoundKind = "crowd" | "rain";

const SOUND_PATHS: Readonly<Record<MatchSoundEffect, string>> = {
  user_goal: "/assets/ref/sons/gol1.wav",
  opponent_goal: "/assets/ref/sons/goladv.wav",
  red_card: "/assets/ref/sons/expulsao.wav",
  injury: "/assets/ref/sons/contusao.wav",
  halftime: "/assets/ref/sons/intervalo.wav",
  fulltime: "/assets/ref/sons/fimjogo.wav",
  penalty: "/assets/ref/sons/penalty.wav",
  kickoff: "/assets/sons/kickoff_whistle.wav",
  yellow_card: "/assets/sons/yellow_card.wav",
  substitution: "/assets/sons/substitution.wav",
  trophy: "/assets/sons/trophy_fanfare.mp3",
  deal_signed: "/assets/sons/deal_signed.wav",
};

const AMBIENT_PATHS: Readonly<Record<AmbientSoundKind, string>> = {
  crowd: "/assets/sons/crowd_ambient.mp3",
  rain: "/assets/sons/rain_ambient.mp3",
};

const MUTE_KEY = "brasfoot-web:sound-muted";
const missingUrls = new Set<string>();
let activeAmbient: HTMLAudioElement | null = null;
let activeAmbientKind: AmbientSoundKind | null = null;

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
  const src = SOUND_PATHS[effect];
  if (missingUrls.has(src)) return;
  try {
    const audio = new Audio(src);
    audio.volume = effect === "deal_signed" || effect === "substitution" ? 0.3 : 0.45;
    audio.addEventListener("error", () => missingUrls.add(src), { once: true });
    void audio.play().catch(() => {
      // Autoplay policies or optional missing files may reject playback.
    });
  } catch {
    // Ignore audio playback errors gracefully.
  }
}

export function startAmbientSound(kind: AmbientSoundKind, muted?: boolean): void {
  if (typeof window === "undefined" || typeof Audio === "undefined") return;
  if (muted ?? isMatchSoundMuted()) {
    stopAmbientSounds();
    return;
  }
  const src = AMBIENT_PATHS[kind];
  if (missingUrls.has(src)) return;
  if (activeAmbient && activeAmbientKind === kind) return;
  stopAmbientSounds();
  try {
    const audio = new Audio(src);
    audio.loop = true;
    audio.volume = 0.18;
    audio.addEventListener("error", () => {
      missingUrls.add(src);
      if (activeAmbient === audio) stopAmbientSounds();
    }, { once: true });
    activeAmbient = audio;
    activeAmbientKind = kind;
    void audio.play().catch(() => {
      // Autoplay policies or optional missing files may reject playback.
    });
  } catch {
    // Ignore audio errors gracefully.
  }
}

export function stopAmbientSounds(): void {
  if (activeAmbient) {
    try {
      activeAmbient.pause();
      activeAmbient.currentTime = 0;
    } catch {
      // Ignore cleanup errors.
    }
  }
  activeAmbient = null;
  activeAmbientKind = null;
}
