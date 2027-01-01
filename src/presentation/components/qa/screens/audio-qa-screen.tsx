"use client";

import { useState } from "react";
import { Volume2, VolumeX } from "lucide-react";
import {
  isMatchSoundMuted,
  playMatchSound,
  setMatchSoundMuted,
  startAmbientSound,
  stopAmbientSounds,
  type MatchSoundEffect,
} from "@/presentation/lib/match-sound";

const SFX_LIST: readonly { id: MatchSoundEffect; label: string; whistleHint?: string }[] = [
  { id: "kickoff", label: "Início de Partida", whistleHint: "1º apito" },
  { id: "foul", label: "Falta", whistleHint: "1º apito" },
  { id: "yellow_card", label: "Cartão Amarelo", whistleHint: "1º apito" },
  { id: "penalty", label: "Pênalti", whistleHint: "1º apito" },
  { id: "halftime", label: "Intervalo", whistleHint: "2º apito" },
  { id: "offside", label: "Impedimento / VAR", whistleHint: "2º apito" },
  { id: "substitution", label: "Substituição", whistleHint: "2º apito / efeito" },
  { id: "fulltime", label: "Fim de Partida", whistleHint: "5º apito (longo)" },
  { id: "user_goal", label: "Gol a Favor" },
  { id: "opponent_goal", label: "Gol Adversário" },
  { id: "red_card", label: "Cartão Vermelho" },
  { id: "injury", label: "Lesão" },
  { id: "trophy", label: "Título / Troféu" },
  { id: "deal_signed", label: "Contrato Assinado" },
];

export function AudioQaScreen() {
  const [muted, setMuted] = useState<boolean>(() => isMatchSoundMuted());
  const [lastPlayed, setLastPlayed] = useState<string>("Nenhum efeito tocado ainda.");
  const [ambient, setAmbient] = useState<string>("Parado");

  const toggleMute = () => {
    const next = !muted;
    setMuted(next);
    setMatchSoundMuted(next);
    if (next) {
      stopAmbientSounds();
      setAmbient("Mutado");
    }
  };

  const trigger = (id: MatchSoundEffect, label: string) => {
    playMatchSound(id, muted);
    setLastPlayed(`${label} (${id}) às ${new Date().toLocaleTimeString("pt-BR")}`);
  };

  const rapidWhistleTest = () => {
    setLastPlayed("Disparando 5 apitos em 250ms — cooldown de 380ms deve impedir sobreposição!");
    for (let i = 0; i < 5; i++) {
      setTimeout(() => playMatchSound("foul", muted), i * 60);
    }
  };

  return (
    <div className="space-y-6">
      <section className="flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-[var(--border-subtle)] bg-[var(--bg-surface)] p-5">
        <div>
          <h2 className="text-sm font-black uppercase tracking-wider text-[var(--accent-primary)]">
            Controle Global de Som
          </h2>
          <p className="text-xs text-[var(--text-secondary)]">Último disparo: {lastPlayed}</p>
        </div>
        <button
          type="button"
          onClick={toggleMute}
          className={`inline-flex items-center gap-2 rounded-xl px-4 py-2 text-xs font-black ${
            muted ? "bg-rose-500/20 text-rose-300 border border-rose-400/50" : "bg-emerald-500/20 text-emerald-300 border border-emerald-400/50"
          }`}
        >
          {muted ? <VolumeX className="h-4 w-4" /> : <Volume2 className="h-4 w-4" />}
          {muted ? "Som Mutado" : "Som Ativo"}
        </button>
      </section>

      <section className="rounded-2xl border border-[var(--border-subtle)] bg-[var(--bg-surface)] p-5 space-y-3">
        <h2 className="text-sm font-black uppercase tracking-wider text-[var(--accent-secondary)]">
          1. Soundboard — 14 Efeitos Sonoros
        </h2>
        <div className="grid grid-cols-2 gap-2.5 md:grid-cols-4">
          {SFX_LIST.map((sfx) => (
            <button
              key={sfx.id}
              type="button"
              onClick={() => trigger(sfx.id, sfx.label)}
              className="rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-elevated)] p-3 text-left transition hover:border-[var(--accent-primary)]"
            >
              <p className="text-xs font-bold">{sfx.label}</p>
              <p className="mt-0.5 text-[10px] text-[var(--text-muted)]">
                {sfx.whistleHint ?? sfx.id}
              </p>
            </button>
          ))}
        </div>
      </section>

      <section className="rounded-2xl border border-[var(--border-subtle)] bg-[var(--bg-surface)] p-5 space-y-3">
        <h2 className="text-sm font-black uppercase tracking-wider text-amber-300">
          2. Loops Ambiente &amp; Teste Anti-Sobreposição
        </h2>
        <p className="text-xs text-[var(--text-secondary)]">Estado ambiente: <strong>{ambient}</strong></p>
        <div className="flex flex-wrap gap-2.5">
          <button type="button" onClick={() => { startAmbientSound("crowd", muted); setAmbient("Torcida tocando"); }} className="rounded-xl border border-emerald-400/50 bg-emerald-500/20 px-4 py-2 text-xs font-bold text-emerald-200">Iniciar Torcida</button>
          <button type="button" onClick={() => { startAmbientSound("rain", muted); setAmbient("Chuva tocando"); }} className="rounded-xl border border-sky-400/50 bg-sky-500/20 px-4 py-2 text-xs font-bold text-sky-200">Iniciar Chuva</button>
          <button type="button" onClick={() => { stopAmbientSounds(); setAmbient("Parado"); }} className="rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-elevated)] px-4 py-2 text-xs font-bold">Parar Ambiente</button>
          <button type="button" onClick={rapidWhistleTest} className="rounded-xl bg-amber-400 px-4 py-2 text-xs font-black text-slate-950">Disparar 5 Apitos Rápidos</button>
        </div>
      </section>
    </div>
  );
}

