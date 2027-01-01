"use client";

import { useState } from "react";
import { CloudRain, Snowflake, Sun } from "lucide-react";
import type { ClimateZone, Hemisphere } from "@/domain/types/enums";
import { runQaScenarioApi } from "@/presentation/lib/qa-api-client";

export function ClimateQaScreen() {
  const [climateZone, setClimateZone] = useState<ClimateZone>("tropical");
  const [hemisphere, setHemisphere] = useState<Hemisphere>("south");
  const [month, setMonth] = useState(7);
  const [sampleSize, setSampleSize] = useState(500);
  const [result, setResult] = useState<Record<string, unknown> | null>(null);
  const [summary, setSummary] = useState<string>("");
  const [loading, setLoading] = useState(false);

  const run = async (zone = climateZone, hemi = hemisphere, m = month, size = sampleSize) => {
    setClimateZone(zone);
    setHemisphere(hemi);
    setMonth(m);
    setSampleSize(size);
    setLoading(true);
    try {
      const res = await runQaScenarioApi({
        scenario: "climate_audit",
        climateZone: zone,
        hemisphere: hemi,
        month: m,
        sampleSize: size,
        seed: Math.floor(Math.random() * 999_999) + 1,
      });
      setSummary(res.summary);
      setResult(res.data);
    } finally {
      setLoading(false);
    }
  };

  const counts = (result?.counts as Record<string, number> | undefined) ?? {};
  const snowCount = Number(result?.snowCount ?? 0);
  const modifiers = (result?.sampleModifiers as Record<string, number> | undefined) ?? null;

  return (
    <div className="space-y-5">
      <section className="rounded-2xl border border-[var(--border-subtle)] bg-[var(--bg-surface)] p-5 space-y-4">
        <div className="flex flex-wrap gap-2">
          <button type="button" onClick={() => void run("tropical", "south", 7, 500)} className="inline-flex items-center gap-1.5 rounded-xl bg-emerald-500/20 border border-emerald-400/50 px-3 py-2 text-xs font-bold text-emerald-200">
            <Sun className="h-4 w-4" /> Brasil Tropical (500 — 0% Neve)
          </button>
          <button type="button" onClick={() => void run("nordic", "north", 1, 500)} className="inline-flex items-center gap-1.5 rounded-xl bg-sky-500/20 border border-sky-400/50 px-3 py-2 text-xs font-bold text-sky-200">
            <Snowflake className="h-4 w-4" /> Nórdico Inverno (500)
          </button>
          <button type="button" onClick={() => void run("arid", "north", 7, 500)} className="inline-flex items-center gap-1.5 rounded-xl bg-amber-500/20 border border-amber-400/50 px-3 py-2 text-xs font-bold text-amber-200">
            <CloudRain className="h-4 w-4" /> Árido Verão (500)
          </button>
        </div>

        <div className="grid grid-cols-2 gap-3 text-xs md:grid-cols-4">
          <select value={climateZone} onChange={(e) => setClimateZone(e.target.value as ClimateZone)} className="rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-elevated)] px-2.5 py-2">
            <option value="tropical">Tropical</option>
            <option value="subtropical">Subtropical</option>
            <option value="temperate_atlantic">Temperado Atlântico</option>
            <option value="temperate_continental">Temperado Continental</option>
            <option value="mediterranean">Mediterrâneo</option>
            <option value="nordic">Nórdico</option>
            <option value="arid">Árido</option>
            <option value="southern_temperate">Temperado Sul</option>
          </select>
          <select value={hemisphere} onChange={(e) => setHemisphere(e.target.value as Hemisphere)} className="rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-elevated)] px-2.5 py-2">
            <option value="south">Hemisfério Sul</option>
            <option value="north">Hemisfério Norte</option>
          </select>
          <input type="number" min={1} max={12} value={month} onChange={(e) => setMonth(Number(e.target.value))} className="rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-elevated)] px-2.5 py-2" />
          <button type="button" disabled={loading} onClick={() => void run()} className="rounded-xl bg-[var(--accent-primary)] px-4 py-2 font-black text-[var(--accent-contrast)]">
            {loading ? "Gerando..." : "Rodar Auditoria"}
          </button>
        </div>
      </section>

      {result && (
        <section className="rounded-2xl border border-[var(--border-subtle)] bg-[var(--bg-surface)] p-5 space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <p className="text-sm font-black">{summary}</p>
            <span className={`rounded-full px-3 py-1 text-[11px] font-bold ${climateZone === "tropical" && snowCount === 0 ? "bg-emerald-500/20 text-emerald-300" : "bg-[var(--bg-elevated)] text-[var(--text-secondary)]"}`}>
              Neve: {snowCount}
            </span>
          </div>

          <div className="space-y-2">
            {Object.entries(counts)
              .sort((a, b) => b[1] - a[1])
              .map(([type, count]) => {
                const pct = (count / sampleSize) * 100;
                return (
                  <div key={type} className="space-y-1 text-xs">
                    <div className="flex justify-between">
                      <span className="font-bold uppercase">{type}</span>
                      <span className="font-mono">{count} ({pct.toFixed(1)}%)</span>
                    </div>
                    <div className="h-2.5 overflow-hidden rounded-full bg-[var(--bg-elevated)]">
                      <div className="h-full rounded-full bg-[var(--accent-primary)]" style={{ width: `${pct}%` }} />
                    </div>
                  </div>
                );
              })}
          </div>

          {modifiers && (
            <div className="grid grid-cols-2 gap-2 border-t border-[var(--border-subtle)] pt-3 text-[11px] md:grid-cols-4">
              {Object.entries(modifiers).map(([k, v]) => (
                <div key={k} className="rounded-lg bg-[var(--bg-canvas)] px-2.5 py-2">
                  <p className="text-[var(--text-muted)]">{k}</p>
                  <p className="font-mono font-bold">{v}</p>
                </div>
              ))}
            </div>
          )}
        </section>
      )}
    </div>
  );
}

