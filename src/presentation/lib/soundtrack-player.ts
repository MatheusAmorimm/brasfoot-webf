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
  readonly ducked: boolean;
  readonly loaded: boolean;
}

type Listener = (snapshot: SoundtrackSnapshot) => void;

const STORAGE_VOL_KEY = "brasfoot-web:music-volume";
const STORAGE_MUTE_KEY = "brasfoot-web:music-muted";
const STORAGE_SHUFFLE_KEY = "brasfoot-web:music-shuffle";

class SoundtrackController {
  private audio: HTMLAudioElement | null = null;
  private tracks: SoundtrackTrack[] = [];
  private currentIndex = 0;
  private playing = false;
  private userPaused = false;
  private muted = false;
  private shuffle = true;
  private volume = 0.35;
  private ducked = false;
  private loaded = false;
  private consecutiveErrors = 0;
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

  private ensureAudio(): HTMLAudioElement | null {
    if (typeof window === "undefined" || typeof Audio === "undefined") return null;
    if (!this.audio) {
      this.audio = new Audio();
      this.audio.preload = "metadata";
      this.audio.addEventListener("ended", () => this.next());
      this.audio.addEventListener("error", () => {
        if (!this.playing && !this.tracks.length) return;
        const maxRetries = Math.min(3, this.tracks.length);
        if (this.consecutiveErrors < maxRetries && this.tracks.length > 1) {
          this.consecutiveErrors += 1;
          this.next();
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
    if (audio.dataset.trackId !== track.id) {
      audio.src = track.url;
      audio.dataset.trackId = track.id;
    }
    this.syncVolume();
    void audio
      .play()
      .then(() => {
        this.consecutiveErrors = 0;
        this.clearUnlockListener();
        this.playing = true;
        this.emit();
      })
      .catch(() => {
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
    this.clearUnlockListener();
    if (this.audio) {
      this.audio.pause();
    }
    this.playing = false;
    this.userPaused = false;
    this.emit();
  }

  public togglePlay(): void {
    if (this.tracks.length === 0) return;
    const audio = this.ensureAudio();
    if (!audio) return;
    if (this.playing) {
      this.userPaused = true;
      this.clearUnlockListener();
      audio.pause();
      this.playing = false;
      this.emit();
    } else {
      this.userPaused = false;
      this.clearUnlockListener();
      this.loadAndPlayCurrent();
    }
  }

  public next(): void {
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
    if (this.playing) {
      this.loadAndPlayCurrent();
    } else {
      this.emit();
    }
  }

  public prev(): void {
    if (this.tracks.length === 0) return;
    this.currentIndex = (this.currentIndex - 1 + this.tracks.length) % this.tracks.length;
    if (this.playing) {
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
