"use client";

import { useState } from "react";
import { Award } from "lucide-react";
import { runQaScenarioApi } from "@/presentation/lib/qa-api-client";

export function AwardsBoardQaScreen() {
  const [leaguePosition, setLeaguePosition] = useState(1);
  const [clubReputation, setClubReputation] = useState(82);
  const [balance, setBalance] = useState(12_000_000);
  const [missedPayments, setMissedPayments] = useState(0);
  const [worldTitles, setWorldTitles] = useState(1);
  const [contTitles, setContTitles] = useState(2);
  const [natTitles, setNatTitles] = useState(3);
  const [cupTitles, setCupTitles] = useState(2);
  const [stateTitles, setStateTitles] = useState(5);
  const [summary, setSummary] = useState("");
  const [data, setData] = useState<Record<string, unknown> | null>(null);

  const run = async () => {
    const res = await runQaScenarioApi({
      scenario: "awards_board",
      leaguePosition,
      clubReputation,
      balance,
      missedPayments,
      titles: {
        world: worldTitles,
        continental: contTitles,
        national: natTitles,
        cup: cupTitles,
        state: stateTitles,
      },
    });
    setSummary(res.summary);
    setData(res.data);
  };

  const awards = (data?.awards as Array<{ awardType: string; winnerName: string; metricValue: number | null }> | undefined) ?? [];
  const board = data?.board as { confidence: number; summary: string; objectives: Array<{ title: string; targetText: string; status: string }> } | undefined;
  const inbox = (data?.inboxPreview as Array<{ subject: string; senderName: string; category: string }> | undefined) ?? [];

  return (
    <div className="space-y-5 text-xs">
      <section className="rounded-2xl border border-[var(--border-subtle)] bg-[var(--bg-surface)] p-5 space-y-4">
        <div className="grid grid-cols-2 gap-3 md:grid-cols-4">
          <label className="space-y-1">
            <span>Posição na Liga: <strong>{leaguePosition}º</strong></span>
            <input type="range" min={1} max={12} value={leaguePosition} onChange={(e) => setLeaguePosition(Number(e.target.value))} className="w-full" />
          </label>
          <label className="space-y-1">
            <span>Reputação: <strong>{clubReputation}</strong></span>
            <input type="range" min={25} max={95} value={clubReputation} onChange={(e) => setClubReputation(Number(e.target.value))} className="w-full" />
          </label>
          <label className="space-y-1">
            <span>Saldo: R$ {(balance / 1_000_000).toFixed(1)}M</span>
            <input type="range" min={-5_000_000} max={30_000_000} step={1_000_000} value={balance} onChange={(e) => setBalance(Number(e.target.value))} className="w-full" />
          </label>
          <label className="space-y-1">
            <span>Atrasos: <strong>{missedPayments}</strong></span>
            <input type="range" min={0} max={5} value={missedPayments} onChange={(e) => setMissedPayments(Number(e.target.value))} className="w-full" />
          </label>
          <label className="space-y-1">Mundial: <input type="number" min={0} max={10} value={worldTitles} onChange={(e) => setWorldTitles(Number(e.target.value))} className="ml-1 w-14 rounded bg-[var(--bg-elevated)] px-2 py-1" /></label>
          <label className="space-y-1">Cont.: <input type="number" min={0} max={10} value={contTitles} onChange={(e) => setContTitles(Number(e.target.value))} className="ml-1 w-14 rounded bg-[var(--bg-elevated)] px-2 py-1" /></label>
          <label className="space-y-1">Nac.: <input type="number" min={0} max={20} value={natTitles} onChange={(e) => setNatTitles(Number(e.target.value))} className="ml-1 w-14 rounded bg-[var(--bg-elevated)] px-2 py-1" /></label>
          <label className="space-y-1">Copas/Est.: <input type="number" min={0} max={20} value={cupTitles} onChange={(e) => setCupTitles(Number(e.target.value))} className="mr-1 w-12 rounded bg-[var(--bg-elevated)] px-1.5 py-1" /><input type="number" min={0} max={30} value={stateTitles} onChange={(e) => setStateTitles(Number(e.target.value))} className="w-12 rounded bg-[var(--bg-elevated)] px-1.5 py-1" /></label>
        </div>

        <button type="button" onClick={() => void run()} className="inline-flex items-center gap-2 rounded-xl bg-[var(--accent-primary)] px-5 py-2.5 font-black text-[var(--accent-contrast)]">
          <Award className="h-4 w-4" /> Gerar Prêmios, Rankings &amp; Diretoria
        </button>
      </section>

      {data && (
        <div className="space-y-4">
          <div className="rounded-2xl border border-[var(--accent-primary)]/40 bg-[var(--accent-primary)]/10 p-4 font-bold">
            {summary}
          </div>

          <div className="grid grid-cols-1 gap-4 md:grid-cols-2">
            <div className="rounded-2xl border border-[var(--border-subtle)] bg-[var(--bg-surface)] p-4 space-y-2">
              <h3 className="font-black uppercase text-amber-300">Premiações Geradas ({awards.length})</h3>
              <div className="max-h-72 space-y-1.5 overflow-y-auto">
                {awards.map((a, i) => (
                  <div key={i} className="flex justify-between rounded-lg bg-[var(--bg-canvas)] px-3 py-1.5">
                    <span className="font-bold uppercase text-[10px] text-[var(--accent-secondary)]">{a.awardType}</span>
                    <span>{a.winnerName}</span>
                  </div>
                ))}
              </div>
            </div>

            <div className="space-y-3">
              {board && (
                <div className="rounded-2xl border border-[var(--border-subtle)] bg-[var(--bg-surface)] p-4 space-y-2">
                  <h3 className="font-black uppercase text-[var(--accent-primary)]">Diretoria (Confiança: {board.confidence}/100)</h3>
                  <p className="text-[var(--text-secondary)]">{board.summary}</p>
                  {board.objectives.map((o) => (
                    <p key={o.title} className="rounded bg-[var(--bg-canvas)] px-2.5 py-1.5">
                      <strong>{o.title}:</strong> {o.targetText} [{o.status}]
                    </p>
                  ))}
                </div>
              )}

              <div className="rounded-2xl border border-[var(--border-subtle)] bg-[var(--bg-surface)] p-4 space-y-1.5">
                <h3 className="font-black uppercase text-[var(--accent-secondary)]">Caixa de Entrada Inicial</h3>
                {inbox.map((e, i) => (
                  <p key={i} className="rounded bg-[var(--bg-canvas)] px-2.5 py-1.5 text-[11px]">
                    <strong>{e.senderName}:</strong> {e.subject}
                  </p>
                ))}
              </div>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}

