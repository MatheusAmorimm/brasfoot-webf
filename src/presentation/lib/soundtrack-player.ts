export interface SoundtrackTrack {
  readonly id: string;
  readonly title: string;
  readonly url: string;
}

export interface SoundtrackSnapshot {
  readonly tracks: readonly SoundtrackTrack[];
  readonly currentIndex: number;
  readonly currentTrack: SoundtrackTrack | null;
  readonly playing: boolean;
  readonly muted: boolean;
  readonly shuffle: boolean;
  readonly volume: number;
  readonly currentTime: number;
  readonly duration: number;
  readonly ducked: boolean;
  readonly loaded: boolean;
}

type Listener = (snapshot: SoundtrackSnapshot) => void;

const STORAGE_VOL_KEY = "brasfoot-web:music-volume";
const STORAGE_MUTE_KEY = "brasfoot-web:music-muted";
const STORAGE_SHUFFLE_KEY = "brasfoot-web:music-shuffle";
const SILENT_WAV_DATA_URI =
  "data:audio/wav;base64,UklGRigAAABXQVZFZm10IBIAAAABAAEARKwAAIhYAQACABAAAABkYXRhAgAAAAEA";

class SoundtrackController {
  private audio: HTMLAudioElement | null = null;
  private tracks: SoundtrackTrack[] = [];
  private currentIndex = 0;
  private playing = false;
  private wantPlay = false;
  private unlocked = false;
  private userPaused = false;
  private muted = false;
  private shuffle = true;
  private volume = 0.35;
  private currentTime = 0;
  private duration = 0;
  private lastTimeEmitAt = 0;
  private ducked = false;
  private loaded = false;
  private consecutiveErrors = 0;
  private playSeq = 0;
  private stallTimer: ReturnType<typeof setTimeout> | null = null;
  private loadPromise: Promise<void> | null = null;
  private unlockHandler: (() => void) | null = null;
  private listeners = new Set<Listener>();

  constructor() {
    if (typeof window !== "undefined" && window.localStorage) {
      const savedVol = Number(window.localStorage.getItem(STORAGE_VOL_KEY));
      if (!Number.isNaN(savedVol) && savedVol >= 0 && savedVol <= 1) {
        this.volume = savedVol;
      }
      this.muted = window.localStorage.getItem(STORAGE_MUTE_KEY) === "1";
      const savedShuffle = window.localStorage.getItem(STORAGE_SHUFFLE_KEY);
      if (savedShuffle === "0") this.shuffle = false;
    }
  }

  private clearStallTimer(): void {
    if (this.stallTimer) {
      clearTimeout(this.stallTimer);
      this.stallTimer = null;
    }
  }

  private ensureAudio(): HTMLAudioElement | null {
    if (typeof window === "undefined" || typeof Audio === "undefined") return null;
    if (!this.audio) {
      this.audio = new Audio();
      this.audio.preload = "auto";
      this.audio.addEventListener("ended", () => this.next(true));
      this.audio.addEventListener("loadedmetadata", () => {
        if (!this.audio) return;
        if (Number.isFinite(this.audio.duration) && this.audio.duration > 0) {
          this.duration = this.audio.duration;
        }
        this.emit();
      });
      this.audio.addEventListener("durationchange", () => {
        if (!this.audio) return;
        if (Number.isFinite(this.audio.duration) && this.audio.duration > 0) {
          this.duration = this.audio.duration;
          this.emit();
        }
      });
      this.audio.addEventListener("timeupdate", () => {
        if (!this.audio) return;
        if (Number.isFinite(this.audio.duration) && this.audio.duration > 0) {
          this.duration = this.audio.duration;
        }
        const nextTime = Number.isFinite(this.audio.currentTime) ? this.audio.currentTime : 0;
        const delta = Math.abs(nextTime - this.currentTime);
        this.currentTime = nextTime;
        const now = Date.now();
        if (now - this.lastTimeEmitAt >= 250 || delta >= 1 || nextTime >= this.duration) {
          this.lastTimeEmitAt = now;
          this.emit();
        }
      });
      this.audio.addEventListener("pause", () => {
        if (!this.audio) return;
        this.playing = false;
        this.currentTime = Number.isFinite(this.audio.currentTime) ? this.audio.currentTime : 0;
        this.emit();
      });
      this.audio.addEventListener("playing", () => {
        this.clearStallTimer();
        this.consecutiveErrors = 0;
        this.playing = true;
        this.emit();
      });
      this.audio.addEventListener("error", () => {
        this.clearStallTimer();
        if (!this.wantPlay && !this.playing) return;
        if (!this.audio?.dataset.trackId) return;
        const maxRetries = Math.min(3, this.tracks.length);
        if (this.consecutiveErrors < maxRetries && this.tracks.length > 1) {
          this.consecutiveErrors += 1;
          this.next(true);
        } else {
          this.playing = false;
          this.emit();
        }
      });
      this.syncVolume();
    }
    return this.audio;
  }

  private syncVolume(): void {
    if (!this.audio) return;
    if (this.muted) {
      this.audio.volume = 0;
      return;
    }
    this.audio.volume = this.ducked ? Math.max(0.03, this.volume * 0.22) : this.volume;
  }

  private emit(): void {
    const snap = this.getSnapshot();
    for (const listener of this.listeners) listener(snap);
  }

  public subscribe(listener: Listener): () => void {
    this.listeners.add(listener);
    listener(this.getSnapshot());
    return () => {
      this.listeners.delete(listener);
    };
  }

  public getSnapshot(): SoundtrackSnapshot {
    return {
      tracks: this.tracks,
      currentIndex: this.currentIndex,
      currentTrack: this.tracks[this.currentIndex] ?? null,
      playing: this.playing,
      muted: this.muted,
      shuffle: this.shuffle,
      volume: this.volume,
      currentTime: this.currentTime,
      duration: this.duration,
      ducked: this.ducked,
      loaded: this.loaded,
    };
  }

  public async loadTracks(): Promise<void> {
    if (this.loaded) return;
    if (this.loadPromise) return this.loadPromise;
    this.loadPromise = fetch("/api/audio/soundtrack")
      .then((res) => (res.ok ? res.json() : { tracks: [] }))
      .then((data: { tracks?: SoundtrackTrack[] }) => {
        this.tracks = Array.isArray(data.tracks) ? data.tracks : [];
        this.loaded = true;
        if (this.tracks.length > 0 && this.shuffle) {
          this.currentIndex = Math.floor(Math.random() * this.tracks.length);
        } else {
          this.currentIndex = 0;
        }
        this.emit();
      })
      .catch(() => {
        this.loaded = true;
        this.emit();
      })
      .finally(() => {
        this.loadPromise = null;
      });
    return this.loadPromise;
  }

  /**
   * Synchronously unlocks the shared HTMLAudioElement during a user click
   * so delayed playback after async login is allowed by browser autoplay rules.
   */
  public unlockFromUserGesture(): void {
    void this.loadTracks();
    const audio = this.ensureAudio();
    if (!audio || this.unlocked || this.playing) return;
    audio.volume = 0;
    audio.src = SILENT_WAV_DATA_URI;
    delete audio.dataset.trackId;
    void audio
      .play()
      .then(() => {
        this.unlocked = true;
        if (!this.wantPlay) {
          audio.pause();
        }
        this.syncVolume();
      })
      .catch(() => {
        this.syncVolume();
      });
  }

  private clearUnlockListener(): void {
    if (typeof window === "undefined" || !this.unlockHandler) return;
    window.removeEventListener("pointerdown", this.unlockHandler);
    window.removeEventListener("keydown", this.unlockHandler);
    this.unlockHandler = null;
  }

  private armUnlockOnGesture(): void {
    if (typeof window === "undefined" || this.unlockHandler || this.userPaused || this.muted) {
      return;
    }
    this.unlockHandler = () => {
      this.clearUnlockListener();
      if (!this.userPaused && !this.muted && !this.playing && this.tracks.length > 0) {
        this.loadAndPlayCurrent();
      }
    };
    window.addEventListener("pointerdown", this.unlockHandler, { once: true });
    window.addEventListener("keydown", this.unlockHandler, { once: true });
  }

  private loadAndPlayCurrent(): void {
    const track = this.tracks[this.currentIndex];
    const audio = this.ensureAudio();
    if (!track || !audio) return;

    this.clearStallTimer();
    const seq = ++this.playSeq;
    this.wantPlay = true;

    const isSilentPlaceholder = audio.src.startsWith("data:audio/wav");
    if (audio.dataset.trackId !== track.id || isSilentPlaceholder) {
      this.currentTime = 0;
      this.duration = 0;
      this.lastTimeEmitAt = 0;
      audio.src = track.url;
      audio.dataset.trackId = track.id;
      audio.load();
      this.emit();
    }

    this.syncVolume();
    void audio
      .play()
      .then(() => {
        if (seq !== this.playSeq) return;
        this.unlocked = true;
        this.consecutiveErrors = 0;
        this.clearUnlockListener();
        this.playing = true;
        this.emit();

        // Watchdog for MP3s with oversized ID3v2 headers that stall at 0:00 until nudged
        this.stallTimer = setTimeout(() => {
          if (
            seq === this.playSeq &&
            this.wantPlay &&
            !audio.paused &&
            audio.currentTime < 0.05 &&
            audio.readyState >= 2
          ) {
            try {
              audio.currentTime = 0.25;
              void audio.play();
            } catch {
              // ignore seek errors on non-seekable streams
            }
          }
        }, 1800);
      })
      .catch(() => {
        if (seq !== this.playSeq) return;
        this.playing = false;
        if (!this.userPaused && !this.muted) {
          this.armUnlockOnGesture();
        }
        this.emit();
      });
  }

  public async startAutoPlay(): Promise<void> {
    if (this.userPaused || this.playing || this.muted) return;
    await this.loadTracks();
    if (this.tracks.length === 0 || this.userPaused || this.playing || this.muted) return;
    this.loadAndPlayCurrent();
  }

  public stop(): void {
    this.clearStallTimer();
    this.clearUnlockListener();
    this.playSeq += 1;
    this.wantPlay = false;
    if (this.audio) {
      this.audio.pause();
    }
    this.playing = false;
    this.userPaused = false;
    this.currentTime = 0;
    this.duration = 0;
    this.emit();
  }

  public seek(seconds: number): void {
    const audio = this.ensureAudio();
    if (!audio) return;
    const maxDur =
      Number.isFinite(audio.duration) && audio.duration > 0 ? audio.duration : this.duration;
    if (maxDur <= 0 || !Number.isFinite(seconds)) return;
    const target = Math.max(0, Math.min(maxDur, seconds));
    try {
      audio.currentTime = target;
      this.currentTime = target;
      this.lastTimeEmitAt = Date.now();
      this.emit();
    } catch {
      // Ignore seek errors on non-seekable streams
    }
  }

  public togglePlay(): void {
    if (this.tracks.length === 0) return;
    const audio = this.ensureAudio();
    if (!audio) return;
    if (this.playing) {
      this.userPaused = true;
      this.wantPlay = false;
      this.clearStallTimer();
      this.clearUnlockListener();
      this.playSeq += 1;
      audio.pause();
      this.playing = false;
      this.emit();
    } else {
      this.userPaused = false;
      this.clearUnlockListener();
      this.loadAndPlayCurrent();
    }
  }

  public next(forcePlay = false): void {
    if (this.tracks.length === 0) return;
    if (this.shuffle && this.tracks.length > 1) {
      let nextIdx = this.currentIndex;
      while (nextIdx === this.currentIndex) {
        nextIdx = Math.floor(Math.random() * this.tracks.length);
      }
      this.currentIndex = nextIdx;
    } else {
      this.currentIndex = (this.currentIndex + 1) % this.tracks.length;
    }
    if (forcePlay || this.playing || this.wantPlay || !this.userPaused) {
      this.loadAndPlayCurrent();
    } else {
      this.emit();
    }
  }

  public prev(forcePlay = false): void {
    if (this.tracks.length === 0) return;
    this.currentIndex = (this.currentIndex - 1 + this.tracks.length) % this.tracks.length;
    if (forcePlay || this.playing || this.wantPlay || !this.userPaused) {
      this.loadAndPlayCurrent();
    } else {
      this.emit();
    }
  }

  public toggleShuffle(): void {
    this.shuffle = !this.shuffle;
    if (typeof window !== "undefined" && window.localStorage) {
      window.localStorage.setItem(STORAGE_SHUFFLE_KEY, this.shuffle ? "1" : "0");
    }
    this.emit();
  }

  public toggleMute(): void {
    this.muted = !this.muted;
    if (typeof window !== "undefined" && window.localStorage) {
      window.localStorage.setItem(STORAGE_MUTE_KEY, this.muted ? "1" : "0");
    }
    this.syncVolume();
    this.emit();
  }

  public setVolume(value: number): void {
    this.volume = Math.max(0, Math.min(1, value));
    if (this.volume > 0 && this.muted) {
      this.muted = false;
      if (typeof window !== "undefined" && window.localStorage) {
        window.localStorage.setItem(STORAGE_MUTE_KEY, "0");
      }
    }
    if (typeof window !== "undefined" && window.localStorage) {
      window.localStorage.setItem(STORAGE_VOL_KEY, String(this.volume));
    }
    this.syncVolume();
    this.emit();
  }

  public setDucked(ducked: boolean): void {
    if (this.ducked === ducked) return;
    this.ducked = ducked;
    this.syncVolume();
    this.emit();
  }
}

export const soundtrackPlayer = new SoundtrackController();
