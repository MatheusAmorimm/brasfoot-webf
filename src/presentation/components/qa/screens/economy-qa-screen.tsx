"use client";

import { useState } from "react";
import { AlertTriangle, Building2 } from "lucide-react";
import type { TicketPriceTier } from "@/domain/entities/club";
import { runQaScenarioApi } from "@/presentation/lib/qa-api-client";

export function EconomyQaScreen() {
  const [missedMonths, setMissedMonths] = useState(4);
  const [clubTier, setClubTier] = useState<"small" | "medium" | "giant">("small");
  const [stadiumCapacity, setStadiumCapacity] = useState(8_000);
  const [reputation, setReputation] = useState(32);
  const [initialBalance, setInitialBalance] = useState(100_000);
  const [ticketPriceTier, setTicketPriceTier] = useState<TicketPriceTier>("normal");
  const [summary, setSummary] = useState("");
  const [data, setData] = useState<Record<string, unknown> | null>(null);
  const [loading, setLoading] = useState(false);

  const run = async (tier = clubTier, cap = stadiumCapacity, rep = reputation, bal = initialBalance, months = missedMonths) => {
    setClubTier(tier);
    setStadiumCapacity(cap);
    setReputation(rep);
    setInitialBalance(bal);
    setMissedMonths(months);
    setLoading(true);
    try {
      const res = await runQaScenarioApi({
        scenario: "economy_adversity",
        missedMonths: months,
        clubTier: tier,
        stadiumCapacity: cap,
        reputation: rep,
        initialBalance: bal,
        ticketPriceTier,
      });
      setSummary(res.summary);
      setData(res.data);
    } finally {
      setLoading(false);
    }
  };

  const timeline = (data?.timeline as Array<Record<string, unknown>> | undefined) ?? [];
  const news = (data?.news as string[] | undefined) ?? [];
  const ticketMatrix = (data?.ticketMatrix as Array<{ tier: string; attendance: number; ticketPrice: number; gateRevenue: number }> | undefined) ?? [];
  const creditProfile = data?.creditProfile as { score: number; tier: { label: string }; unlockedCount: number; lockedCount: number } | undefined;
  const sponsorSummary = (data?.sponsorSummary as Array<{ slot: string; bestOffer: { sponsorName: string; annualValue: number } | null }> | undefined) ?? [];

  return (
    <div className="space-y-5">
      <section className="rounded-2xl border border-[var(--border-subtle)] bg-[var(--bg-surface)] p-5 space-y-4 text-xs">
        <div className="flex flex-wrap gap-2">
          <button type="button" onClick={() => void run("small", 8_000, 32, 100_000, 4)} className="rounded-xl border border-amber-400/50 bg-amber-500/20 px-3 py-2 font-bold text-amber-200">
            Clube Pequeno (4 meses atraso)
          </button>
          <button type="button" onClick={() => void run("medium", 22_000, 62, 4_000_000, 2)} className="rounded-xl border border-sky-400/50 bg-sky-500/20 px-3 py-2 font-bold text-sky-200">
            Clube Médio (Série B)
          </button>
          <button type="button" onClick={() => void run("giant", 55_000, 88, 25_000_000, 1)} className="rounded-xl border border-emerald-400/50 bg-emerald-500/20 px-3 py-2 font-bold text-emerald-200">
            Gigante (Série A + Arena 55k)
          </button>
        </div>

        <div className="grid grid-cols-2 gap-3 md:grid-cols-4">
          <label className="space-y-1">
            <span>Meses simulados: <strong>{missedMonths}</strong></span>
            <input type="range" min={1} max={4} value={missedMonths} onChange={(e) => setMissedMonths(Number(e.target.value))} className="w-full" />
          </label>
          <label className="space-y-1">
            <span>Estádio: <strong>{stadiumCapacity.toLocaleString("pt-BR")}</strong></span>
            <input type="range" min={5_000} max={80_000} step={1_000} value={stadiumCapacity} onChange={(e) => setStadiumCapacity(Number(e.target.value))} className="w-full" />
          </label>
          <label className="space-y-1">
            <span>Reputação: <strong>{reputation}</strong></span>
            <input type="range" min={20} max={95} value={reputation} onChange={(e) => setReputation(Number(e.target.value))} className="w-full" />
          </label>
          <select value={ticketPriceTier} onChange={(e) => setTicketPriceTier(e.target.value as TicketPriceTier)} className="rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-elevated)] px-2.5 py-2">
            <option value="low">Ingresso Barato</option>
            <option value="normal">Ingresso Normal</option>
            <option value="high">Ingresso Caro</option>
            <option value="final">Ingresso Final</option>
          </select>
        </div>

        <button type="button" disabled={loading} onClick={() => void run()} className="inline-flex items-center gap-2 rounded-xl bg-[var(--accent-primary)] px-4 py-2 font-black text-[var(--accent-contrast)]">
          <AlertTriangle className="h-4 w-4" /> {loading ? "Simulando..." : "Simular Economia & FFP"}
        </button>
      </section>

      {data && (
        <div className="space-y-4 text-xs">
          <div className="rounded-2xl border border-amber-500/40 bg-amber-950/30 p-4 font-bold text-amber-200">
            {summary}
          </div>

          <div className="grid grid-cols-1 gap-4 md:grid-cols-2">
            <div className="rounded-2xl border border-[var(--border-subtle)] bg-[var(--bg-surface)] p-4 space-y-2">
              <h3 className="font-black uppercase text-[var(--accent-primary)]">Linha do Tempo Mensal (Adversidades)</h3>
              {timeline.map((row) => (
                <div key={String(row.month)} className="flex flex-wrap justify-between gap-2 rounded-lg bg-[var(--bg-canvas)] px-3 py-2">
                  <span>Mês {String(row.month)}</span>
                  <span>Atrasos: <strong>{String(row.missedPayments)}</strong></span>
                  <span className={row.transferbanUntil ? "text-rose-400 font-bold" : "text-emerald-400"}>
                    {row.transferbanUntil ? "TRANSFERBAN" : "Livre"}
                  </span>
                  <span className="font-mono">FFP: -{String(row.ffpPointsDeducted)} pts</span>
                </div>
              ))}
              {news.length > 0 && (
                <div className="border-t border-[var(--border-subtle)] pt-2 text-[11px] text-rose-300">
                  {news.map((n, i) => <p key={i}>• {n}</p>)}
                </div>
              )}
            </div>

            <div className="rounded-2xl border border-[var(--border-subtle)] bg-[var(--bg-surface)] p-4 space-y-2">
              <h3 className="flex items-center gap-1.5 font-black uppercase text-[var(--accent-secondary)]">
                <Building2 className="h-4 w-4" /> Crédito, Patrocínio &amp; Bilheteria
              </h3>
              {creditProfile && (
                <p>
                  Score: <strong>{creditProfile.score}/1000</strong> ({creditProfile.tier.label}) · Liberadas: {creditProfile.unlockedCount} · Bloqueadas: {creditProfile.lockedCount}
                </p>
              )}
              <div className="space-y-1">
                {sponsorSummary.slice(0, 4).map((s) => (
                  <p key={s.slot} className="text-[11px] text-[var(--text-secondary)]">
                    <strong>{s.slot}:</strong> {s.bestOffer ? `${s.bestOffer.sponsorName} (R$ ${s.bestOffer.annualValue.toLocaleString("pt-BR")}/ano)` : "—"}
                  </p>
                ))}
              </div>
              <div className="grid grid-cols-2 gap-1.5 pt-2">
                {ticketMatrix.map((t) => (
                  <div key={t.tier} className="rounded-lg bg-[var(--bg-canvas)] px-2.5 py-1.5">
                    <p className="font-bold uppercase text-[10px]">{t.tier}</p>
                    <p className="font-mono text-[10px]">{t.attendance} pag. · R$ {t.gateRevenue.toLocaleString("pt-BR")}</p>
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

