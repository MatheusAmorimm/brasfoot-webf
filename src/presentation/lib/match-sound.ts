export type MatchSoundEffect =
  | "user_goal"
  | "opponent_goal"
  | "red_card"
  | "injury"
  | "halftime"
  | "fulltime"
  | "penalty";

const SOUND_PATHS: Readonly<Record<MatchSoundEffect, string>> = {
  user_goal: "/assets/ref/sons/gol1.wav",
  opponent_goal: "/assets/ref/sons/goladv.wav",
  red_card: "/assets/ref/sons/expulsao.wav",
  injury: "/assets/ref/sons/contusao.wav",
  halftime: "/assets/ref/sons/intervalo.wav",
  fulltime: "/assets/ref/sons/fimjogo.wav",
  penalty: "/assets/ref/sons/penalty.wav",
};

const MUTE_KEY = "brasfoot-web:sound-muted";

export function isMatchSoundMuted(): boolean {
  if (typeof window === "undefined" || !window.localStorage) return false;
  return window.localStorage.getItem(MUTE_KEY) === "1";
}

export function setMatchSoundMuted(muted: boolean): void {
  if (typeof window === "undefined" || !window.localStorage) return;
  window.localStorage.setItem(MUTE_KEY, muted ? "1" : "0");
}

export function playMatchSound(effect: MatchSoundEffect, muted?: boolean): void {
  if (typeof window === "undefined" || typeof Audio === "undefined") return;
  if (muted ?? isMatchSoundMuted()) return;
  try {
    const audio = new Audio(SOUND_PATHS[effect]);
    audio.volume = 0.45;
    void audio.play().catch(() => {
      // Autoplay policies may block audio prior to user gesture.
    });
  } catch {
    // Ignore audio playback errors gracefully.
  }
}

