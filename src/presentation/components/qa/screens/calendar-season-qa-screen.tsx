"use client";

import { useState } from "react";
import { CalendarCheck, CheckCircle2, RefreshCw, XCircle } from "lucide-react";
import { runQaScenarioApi } from "@/presentation/lib/qa-api-client";

export function CalendarSeasonQaScreen() {
  const [baseYear, setBaseYear] = useState(2027);
  const [seasonsToSimulate, setSeasonsToSimulate] = useState(2);
  const [testFriendlyConflict, setTestFriendlyConflict] = useState(true);
  const [summary, setSummary] = useState("");
  const [data, setData] = useState<Record<string, unknown> | null>(null);
  const [loading, setLoading] = useState(false);

  const run = async () => {
    setLoading(true);
    try {
      const res = await runQaScenarioApi({
        scenario: "calendar_season",
        baseYear,
        seasonsToSimulate,
        testFriendlyConflict,
      });
      setSummary(res.summary);
      setData(res.data);
    } finally {
      setLoading(false);
    }
  };

  const windows = (data?.windows as Array<{ label: string; startDate: string; endDate: string; blockedRanges?: Array<{ start: string; end: string }> }> | undefined) ?? [];
  const reports = (data?.seasonReports as Array<{ seasonYear: number; sanityOk: boolean; errors: string[]; totalPlayers: number; newsSample: string[] }> | undefined) ?? [];
  const friendlyTest = data?.friendlyTest as { testedDate: string; blockedAsExpected: boolean; message: string } | null | undefined;

  return (
    <div className="space-y-5 text-xs">
      <section className="flex flex-wrap items-center gap-3 rounded-2xl border border-[var(--border-subtle)] bg-[var(--bg-surface)] p-5">
        <label className="flex items-center gap-2">
          Ano base:
          <input type="number" min={2026} max={2035} value={baseYear} onChange={(e) => setBaseYear(Number(e.target.value))} className="w-20 rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-elevated)] px-2 py-1.5" />
        </label>
        <label className="flex items-center gap-2">
          Viradas:
          <select value={seasonsToSimulate} onChange={(e) => setSeasonsToSimulate(Number(e.target.value))} className="rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-elevated)] px-2 py-1.5">
            <option value={1}>1 temporada</option>
            <option value={2}>2 temporadas</option>
            <option value={3}>3 temporadas</option>
          </select>
        </label>
        <label className="flex items-center gap-2 cursor-pointer">
          <input type="checkbox" checked={testFriendlyConflict} onChange={(e) => setTestFriendlyConflict(e.target.checked)} />
          Testar conflito amistoso 48h
        </label>
        <button type="button" disabled={loading} onClick={() => void run()} className="inline-flex items-center gap-2 rounded-xl bg-[var(--accent-primary)] px-4 py-2 font-black text-[var(--accent-contrast)]">
          <RefreshCw className={`h-4 w-4 ${loading ? "animate-spin" : ""}`} />
          Auditar Calendário &amp; Viradas
        </button>
      </section>

      {data && (
        <div className="space-y-4">
          <div className="flex items-center gap-2 rounded-2xl border border-emerald-500/40 bg-emerald-950/30 p-4 font-bold text-emerald-200">
            <CalendarCheck className="h-5 w-5" />
            {summary}
          </div>

          <div className="grid grid-cols-1 gap-4 md:grid-cols-2">
            <div className="rounded-2xl border border-[var(--border-subtle)] bg-[var(--bg-surface)] p-4 space-y-2">
              <h3 className="font-black uppercase text-[var(--accent-primary)]">Janelas Oficiais {baseYear}</h3>
              {windows.map((w) => (
                <div key={w.label} className="rounded-lg bg-[var(--bg-canvas)] px-3 py-2">
                  <div className="flex justify-between font-bold">
                    <span>{w.label}</span>
                    <span className="font-mono text-[var(--accent-secondary)]">{w.startDate} → {w.endDate}</span>
                  </div>
                  {w.blockedRanges && w.blockedRanges.length > 0 && (
                    <p className="mt-0.5 text-[10px] text-amber-300">
                      Pausa oficial: {w.blockedRanges.map((b) => `${b.start} a ${b.end}`).join(", ")}
                    </p>
                  )}
                </div>
              ))}
            </div>

            <div className="space-y-3">
              {friendlyTest && (
                <div className="rounded-2xl border border-[var(--border-subtle)] bg-[var(--bg-surface)] p-4 space-y-1">
                  <h3 className="font-black uppercase text-amber-300">Teste Conflito Amistoso (48h)</h3>
                  <p className="flex items-center gap-1.5">
                    {friendlyTest.blockedAsExpected ? <CheckCircle2 className="h-4 w-4 text-emerald-400" /> : <XCircle className="h-4 w-4 text-rose-400" />}
                    {friendlyTest.message}
                  </p>
                </div>
              )}

              <div className="rounded-2xl border border-[var(--border-subtle)] bg-[var(--bg-surface)] p-4 space-y-2">
                <h3 className="font-black uppercase text-[var(--accent-secondary)]">Sanity Check por Temporada</h3>
                {reports.map((r) => (
                  <div key={r.seasonYear} className="rounded-lg bg-[var(--bg-canvas)] p-3 space-y-1">
                    <div className="flex justify-between font-bold">
                      <span>Temporada {r.seasonYear} ({r.totalPlayers} jog.)</span>
                      <span className={r.sanityOk ? "text-emerald-400" : "text-rose-400"}>
                        {r.sanityOk ? "PASSOU" : "ERROS"}
                      </span>
                    </div>
                    {r.newsSample.map((n, i) => <p key={i} className="text-[10px] text-[var(--text-secondary)]">• {n}</p>)}
                  </div>
                ))}
              </div>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}

