"use client";

import { useEffect, useState } from "react";
import {
  Music,
  Pause,
  Play,
  Shuffle,
  SkipBack,
  SkipForward,
  Volume2,
  VolumeX,
} from "lucide-react";
import { CustomSlider } from "@/presentation/components/ui/custom-slider";
import {
  soundtrackPlayer,
  type SoundtrackSnapshot,
} from "@/presentation/lib/soundtrack-player";

function formatTrackTime(seconds: number): string {
  if (!Number.isFinite(seconds) || seconds <= 0) return "0:00";
  const total = Math.floor(seconds);
  const mins = Math.floor(total / 60);
  const secs = total % 60;
  return `${mins}:${String(secs).padStart(2, "0")}`;
}

export function SoundtrackBar({ compact = false }: { readonly compact?: boolean }) {
  const [snap, setSnap] = useState<SoundtrackSnapshot>(() =>
    soundtrackPlayer.getSnapshot(),
  );

  useEffect(() => {
    const unsub = soundtrackPlayer.subscribe(setSnap);
    void soundtrackPlayer.loadTracks();
    return unsub;
  }, []);

  const hasTracks = snap.tracks.length > 0;

  return (
    <div
      className={`rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-elevated)]/80 ${
        compact ? "p-2.5" : "px-3.5 py-2.5"
      } text-[11px] backdrop-blur`}
    >
      <div className="flex items-center gap-2">
        <Music
          className={`h-3.5 w-3.5 shrink-0 ${
            snap.playing ? "animate-pulse text-[var(--accent-primary)]" : "text-[var(--text-secondary)]"
          }`}
        />
        <div className="min-w-0 flex-1">
          <p className="truncate font-bold leading-tight text-[var(--text-primary)]">
            {hasTracks
              ? snap.currentTrack?.title ?? "Trilha Sonora"
              : "Sem músicas ainda"}
          </p>
          <p className="truncate text-[9px] text-[var(--text-secondary)]">
            {hasTracks
              ? snap.ducked
                ? "Volume reduzido na partida"
                : `${snap.currentIndex + 1}/${snap.tracks.length} · Trilha`
              : "Adicione MP3 em public/assets/music/"}
          </p>
        </div>
      </div>

      {hasTracks && (
        <div className="mt-2 space-y-1.5">
          {/* Interactive Playback Progress Bar */}
          <div className="space-y-0.5">
            <CustomSlider
              min={0}
              max={Math.max(1, Math.floor(snap.duration))}
              value={Math.min(Math.floor(snap.currentTime), Math.max(1, Math.floor(snap.duration)))}
              label="Progresso da música"
              onChange={(sec) => soundtrackPlayer.seek(sec)}
            />
            <div className="flex items-center justify-between font-mono text-[9px] text-[var(--text-secondary)]">
              <span>{formatTrackTime(snap.currentTime)}</span>
              <span>{formatTrackTime(snap.duration)}</span>
            </div>
          </div>

          <div className="flex items-center justify-between gap-1">
            <div className="flex items-center gap-1">
              <button
                type="button"
                onClick={() => soundtrackPlayer.prev()}
                title="Anterior"
                className="rounded border border-[var(--border-subtle)] bg-[var(--bg-surface)] p-1 text-[var(--text-secondary)] hover:text-[var(--text-primary)]"
              >
                <SkipBack className="h-3 w-3" />
              </button>
              <button
                type="button"
                onClick={() => soundtrackPlayer.togglePlay()}
                title={snap.playing ? "Pausar" : "Tocar"}
                className="rounded bg-[var(--accent-primary)] p-1 text-slate-950 hover:opacity-90"
              >
                {snap.playing ? <Pause className="h-3 w-3" /> : <Play className="h-3 w-3 fill-current" />}
              </button>
              <button
                type="button"
                onClick={() => soundtrackPlayer.next()}
                title="Próxima"
                className="rounded border border-[var(--border-subtle)] bg-[var(--bg-surface)] p-1 text-[var(--text-secondary)] hover:text-[var(--text-primary)]"
              >
                <SkipForward className="h-3 w-3" />
              </button>
            </div>

            <div className="flex items-center gap-1">
              <button
                type="button"
                onClick={() => soundtrackPlayer.toggleShuffle()}
                title={snap.shuffle ? "Aleatório ativo" : "Ordem sequencial"}
                className={`rounded border p-1 transition ${
                  snap.shuffle
                    ? "border-[var(--accent-secondary)]/60 bg-[var(--accent-secondary)]/15 text-[var(--accent-secondary)]"
                    : "border-[var(--border-subtle)] bg-[var(--bg-surface)] text-[var(--text-secondary)]"
                }`}
              >
                <Shuffle className="h-3 w-3" />
              </button>
              <button
                type="button"
                onClick={() => soundtrackPlayer.toggleMute()}
                title={snap.muted ? "Ativar som" : "Silenciar"}
                className="rounded border border-[var(--border-subtle)] bg-[var(--bg-surface)] p-1"
              >
                {snap.muted ? (
                  <VolumeX className="h-3 w-3 text-rose-400" />
                ) : (
                  <Volume2 className="h-3 w-3 text-[var(--accent-primary)]" />
                )}
              </button>
            </div>
          </div>

          <div className="flex items-center gap-1.5">
            <Volume2 className="h-3 w-3 shrink-0 text-[var(--text-secondary)]" />
            <div className="flex-1">
              <CustomSlider
                min={0}
                max={100}
                value={Math.round((snap.muted ? 0 : snap.volume) * 100)}
                label="Volume da trilha"
                onChange={(v) => soundtrackPlayer.setVolume(v / 100)}
              />
            </div>
            <span className="w-7 text-right font-mono text-[9px] text-[var(--text-secondary)]">
              {Math.round((snap.muted ? 0 : snap.volume) * 100)}%
            </span>
          </div>
        </div>
      )}
    </div>
  );
}
