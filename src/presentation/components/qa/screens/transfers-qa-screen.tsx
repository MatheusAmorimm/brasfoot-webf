"use client";

import { useState } from "react";
import { ArrowLeftRight } from "lucide-react";
import { runQaScenarioApi } from "@/presentation/lib/qa-api-client";

export function TransfersQaScreen() {
  const [contractType, setContractType] = useState<"permanent" | "loan">("loan");
  const [offeredFee, setOfferedFee] = useState(12_000_000);
  const [installments, setInstallments] = useState(3);
  const [signingBonus, setSigningBonus] = useState(800_000);
  const [offeredWage, setOfferedWage] = useState(160_000);
  const [squadRole, setSquadRole] = useState<"key" | "starter" | "rotation" | "prospect">("starter");
  const [transferListing, setTransferListing] = useState<"none" | "sale" | "loan">("sale");
  const [simulateTransferban, setSimulateTransferban] = useState(false);
  const [triggerAppearances, setTriggerAppearances] = useState(6);
  const [summary, setSummary] = useState("");
  const [data, setData] = useState<Record<string, unknown> | null>(null);

  const run = async () => {
    const res = await runQaScenarioApi({
      scenario: "transfer_suite",
      contractType,
      offeredFee,
      installments,
      signingBonus,
      offeredWage,
      squadRole,
      transferListing,
      simulateTransferban,
      triggerAppearances,
    });
    setSummary(res.summary);
    setData(res.data);
  };

  return (
    <div className="space-y-5 text-xs">
      <section className="rounded-2xl border border-[var(--border-subtle)] bg-[var(--bg-surface)] p-5 space-y-4">
        <div className="grid grid-cols-2 gap-3 md:grid-cols-4">
          <select value={contractType} onChange={(e) => setContractType(e.target.value as "permanent" | "loan")} className="rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-elevated)] px-2.5 py-2">
            <option value="permanent">Compra Definitiva</option>
            <option value="loan">Empréstimo + Gatilho</option>
          </select>
          <select value={squadRole} onChange={(e) => setSquadRole(e.target.value as typeof squadRole)} className="rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-elevated)] px-2.5 py-2">
            <option value="key">Estrela / Chave</option>
            <option value="starter">Titular</option>
            <option value="rotation">Rotação</option>
            <option value="prospect">Promessa</option>
          </select>
          <select value={transferListing} onChange={(e) => setTransferListing(e.target.value as typeof transferListing)} className="rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-elevated)] px-2.5 py-2">
            <option value="none">Não listado</option>
            <option value="sale">À venda</option>
            <option value="loan">Para empréstimo</option>
          </select>
          <label className="flex items-center gap-2 cursor-pointer">
            <input type="checkbox" checked={simulateTransferban} onChange={(e) => setSimulateTransferban(e.target.checked)} />
            Simular Transferban
          </label>
          <label className="space-y-1">
            <span>Taxa: R$ {(offeredFee / 1_000_000).toFixed(1)}M</span>
            <input type="range" min={0} max={40_000_000} step={500_000} value={offeredFee} onChange={(e) => setOfferedFee(Number(e.target.value))} className="w-full" />
          </label>
          <label className="space-y-1">
            <span>Luvas: R$ {(signingBonus / 1_000).toFixed(0)}k</span>
            <input type="range" min={0} max={5_000_000} step={100_000} value={signingBonus} onChange={(e) => setSigningBonus(Number(e.target.value))} className="w-full" />
          </label>
          <label className="space-y-1">
            <span>Salário: R$ {(offeredWage / 1_000).toFixed(0)}k</span>
            <input type="range" min={50_000} max={400_000} step={10_000} value={offeredWage} onChange={(e) => setOfferedWage(Number(e.target.value))} className="w-full" />
          </label>
          <label className="space-y-1">
            <span>Parcelas: {installments}x · Gatilho: {triggerAppearances}j</span>
            <input type="range" min={1} max={12} value={installments} onChange={(e) => setInstallments(Number(e.target.value))} className="w-full" />
          </label>
        </div>

        <div className="flex flex-wrap gap-2">
          <button type="button" onClick={() => void run()} className="inline-flex items-center gap-2 rounded-xl bg-[var(--accent-primary)] px-5 py-2.5 font-black text-[var(--accent-contrast)]">
            <ArrowLeftRight className="h-4 w-4" /> Executar Negociação &amp; Gatilho
          </button>
          <button type="button" onClick={() => setTriggerAppearances((v) => (v === 6 ? 12 : 6))} className="rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-elevated)] px-3 py-2 font-bold">
            Alternar Meta Jogos ({triggerAppearances})
          </button>
        </div>
      </section>

      {data && (
        <section className="rounded-2xl border border-[var(--border-subtle)] bg-[var(--bg-surface)] p-5 space-y-3">
          <p className="text-sm font-black text-[var(--accent-primary)]">{summary}</p>
          <pre className="max-h-96 overflow-auto rounded-xl bg-[var(--bg-canvas)] p-4 font-mono text-[11px] leading-relaxed">
            {JSON.stringify(data, null, 2)}
          </pre>
        </section>
      )}
    </div>
  );
}

