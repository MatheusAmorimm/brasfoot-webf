"use client";

import { useState } from "react";
import { Lock, ShieldCheck } from "lucide-react";
import {
  decryptWithPassphrase,
  encryptWithPassphrase,
} from "@/infrastructure/security/crypto-e2e";
import { runQaScenarioApi } from "@/presentation/lib/qa-api-client";

export function SecurityQaScreen() {
  const [password, setPassword] = useState("Forte@2027!");
  const [textInput, setTextInput] = useState("São Paulo / O'Connor");
  const [honeypotTrap, setHoneypotTrap] = useState("");
  const [elapsedMs, setElapsedMs] = useState(1500);
  const [summary, setSummary] = useState("");
  const [data, setData] = useState<Record<string, unknown> | null>(null);
  const [cryptoLog, setCryptoLog] = useState<string[]>([]);

  const runBackend = async (pw = password, txt = textInput, trap = honeypotTrap, elapsed = elapsedMs) => {
    setPassword(pw);
    setTextInput(txt);
    setHoneypotTrap(trap);
    setElapsedMs(elapsed);
    const res = await runQaScenarioApi({
      scenario: "security_checks",
      password: pw,
      textInput: txt,
      honeypotTrap: trap,
      elapsedMs: elapsed,
    });
    setSummary(res.summary);
    setData(res.data);
  };

  const runCryptoLab = async () => {
    const logs: string[] = [];
    const sample = JSON.stringify({ id: "qa-e2e", name: "Carreira QA 2027", secretNote: "AES-256-GCM" });
    const envelope = await encryptWithPassphrase(sample, "SenhaForte@2027");
    logs.push(`1. Criptografado AES-256-GCM (IV ${envelope.iv.length} chars, CT ${envelope.ct.length} chars).`);

    try {
      const decrypted = await decryptWithPassphrase(envelope, "SenhaForte@2027");
      logs.push(`2. Descriptografia senha correta: ${decrypted === sample ? "OK (íntegro)" : "FALHOU"}`);
    } catch {
      logs.push("2. Descriptografia senha correta: FALHOU");
    }

    try {
      await decryptWithPassphrase(envelope, "SenhaErrada123!");
      logs.push("3. Senha incorreta rejeitada: FALHOU");
    } catch {
      logs.push("3. Senha incorreta rejeitada: OK (bloqueado)");
    }

    try {
      const tampered = { ...envelope, ct: `${envelope.ct.slice(0, -6)}AAAAAA` };
      await decryptWithPassphrase(tampered, "SenhaForte@2027");
      logs.push("4. Payload adulterado rejeitado: FALHOU");
    } catch {
      logs.push("4. Payload adulterado rejeitado: OK (bloqueado)");
    }
    setCryptoLog(logs);
  };

  const pwEval = data?.passwordEval as { valid: boolean; score: number; strengthLabel: string; rules: Array<{ label: string; met: boolean }> } | undefined;

  return (
    <div className="space-y-5 text-xs">
      <section className="rounded-2xl border border-[var(--border-subtle)] bg-[var(--bg-surface)] p-5 space-y-4">
        <h2 className="flex items-center gap-2 text-sm font-black uppercase text-[var(--accent-primary)]">
          <ShieldCheck className="h-4 w-4" /> 1. Política de Senha, SQLi/XSS &amp; Honeypot
        </h2>
        <div className="flex flex-wrap gap-2">
          <button type="button" onClick={() => void runBackend("fraca", "São Paulo / O'Connor", "", 1500)} className="rounded-lg bg-amber-500/20 border border-amber-400/50 px-3 py-1.5 font-bold text-amber-200">
            Testar Senha Fraca + Nome Válido
          </button>
          <button type="button" onClick={() => void runBackend("Forte@2027!", "' OR 1=1 --", "", 1500)} className="rounded-lg bg-rose-500/20 border border-rose-400/50 px-3 py-1.5 font-bold text-rose-200">
            Payload SQLi (&apos; OR 1=1 --)
          </button>
          <button type="button" onClick={() => void runBackend("Forte@2027!", "<script>alert(1)</script>", "", 1500)} className="rounded-lg bg-rose-500/20 border border-rose-400/50 px-3 py-1.5 font-bold text-rose-200">
            Payload XSS (&lt;script&gt;)
          </button>
          <button type="button" onClick={() => void runBackend("Forte@2027!", "Juventus-SP", "bot-value", 200)} className="rounded-lg bg-purple-500/20 border border-purple-400/50 px-3 py-1.5 font-bold text-purple-200">
            Simular Bot (Honeypot)
          </button>
        </div>

        <div className="grid grid-cols-1 gap-3 md:grid-cols-2">
          <input value={password} onChange={(e) => setPassword(e.target.value)} placeholder="Senha" className="rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-elevated)] px-3 py-2" />
          <input value={textInput} onChange={(e) => setTextInput(e.target.value)} placeholder="Texto para testar SQLi/XSS" className="rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-elevated)] px-3 py-2" />
        </div>
        <button type="button" onClick={() => void runBackend()} className="rounded-xl bg-[var(--accent-primary)] px-5 py-2 font-black text-[var(--accent-contrast)]">
          Validar no Backend
        </button>

        {data && (
          <div className="space-y-2 rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-canvas)] p-4">
            <p className="font-black text-[var(--accent-primary)]">{summary}</p>
            {pwEval && (
              <div className="flex flex-wrap gap-2">
                {pwEval.rules.map((r) => (
                  <span key={r.label} className={`rounded px-2 py-0.5 text-[10px] font-bold ${r.met ? "bg-emerald-500/20 text-emerald-300" : "bg-rose-500/20 text-rose-300"}`}>
                    {r.met ? "✓" : "✗"} {r.label}
                  </span>
                ))}
              </div>
            )}
            <p className="text-[var(--text-secondary)]">Sanitizado: <code className="font-mono">{String(data.sanitized)}</code></p>
          </div>
        )}
      </section>

      <section className="rounded-2xl border border-[var(--border-subtle)] bg-[var(--bg-surface)] p-5 space-y-3">
        <h2 className="flex items-center gap-2 text-sm font-black uppercase text-[var(--accent-secondary)]">
          <Lock className="h-4 w-4" /> 2. Criptografia Ponto a Ponto (AES-256-GCM)
        </h2>
        <button type="button" onClick={() => void runCryptoLab()} className="rounded-xl bg-cyan-500/20 border border-cyan-400/50 px-4 py-2 font-bold text-cyan-200">
          Executar Teste Completo AES-256-GCM
        </button>
        {cryptoLog.length > 0 && (
          <div className="space-y-1 rounded-xl bg-[var(--bg-canvas)] p-3 font-mono text-[11px]">
            {cryptoLog.map((l, i) => <p key={i}>{l}</p>)}
          </div>
        )}
      </section>
    </div>
  );
}
