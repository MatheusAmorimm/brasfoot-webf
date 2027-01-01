"use client";

import Link from "next/link";
import { ArrowRight, FlaskConical } from "lucide-react";
import { QaLabShell } from "@/presentation/components/qa/qa-lab-shell";
import { QA_MODULES } from "@/presentation/components/qa/qa-modules";

export function QaHubView() {
  return (
    <QaLabShell
      title="Laboratório QA — Central de Testes"
      subtitle="10 telas isoladas em sandbox (sem alterar saves reais) para validar animações, adversidades, regras e casos de uso."
    >
      <div className="mb-5 flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-[var(--accent-primary)]/30 bg-[var(--accent-primary)]/10 px-5 py-4">
        <div className="flex items-center gap-3">
          <FlaskConical className="h-6 w-6 text-[var(--accent-primary)]" />
          <div>
            <p className="text-sm font-black">Ambiente Sandbox 100% Seguro</p>
            <p className="text-xs text-[var(--text-secondary)]">
              Todos os cálculos rodam no backend via <code className="font-mono">POST /api/qa/scenario</code> usando dados temporários em memória.
            </p>
          </div>
        </div>
        <span className="rounded-full border border-[var(--accent-primary)]/40 bg-[var(--bg-surface)] px-3 py-1 text-[11px] font-bold text-[var(--accent-primary)]">
          Admin Only · 10 Módulos
        </span>
      </div>

      <div className="grid grid-cols-1 gap-4 md:grid-cols-2">
        {QA_MODULES.map((mod, idx) => (
          <Link
            key={mod.slug}
            href={`/qa-lab/${mod.slug}`}
            className="group flex flex-col justify-between rounded-2xl border border-[var(--border-subtle)] bg-[var(--bg-surface)] p-5 transition hover:border-[var(--accent-primary)]/70 hover:bg-[var(--bg-elevated)]/70"
          >
            <div className="space-y-2.5">
              <div className="flex items-center justify-between">
                <span className="rounded-full border border-[var(--border-subtle)] bg-[var(--bg-elevated)] px-2.5 py-0.5 text-[10px] font-bold uppercase tracking-wider text-[var(--accent-secondary)]">
                  {String(idx + 1).padStart(2, "0")} · {mod.category}
                </span>
                <ArrowRight className="h-4 w-4 text-[var(--text-muted)] transition group-hover:translate-x-1 group-hover:text-[var(--accent-primary)]" />
              </div>
              <h2 className="text-base font-black">{mod.title}</h2>
              <p className="text-xs leading-relaxed text-[var(--text-secondary)]">
                {mod.description}
              </p>
              <div className="flex flex-wrap gap-1.5 pt-1">
                {mod.highlights.map((h) => (
                  <span
                    key={h}
                    className="rounded-md bg-[var(--bg-canvas)] px-2 py-0.5 text-[10px] font-semibold text-[var(--text-secondary)]"
                  >
                    {h}
                  </span>
                ))}
              </div>
            </div>
            <div className="mt-4 pt-3 border-t border-[var(--border-subtle)] text-xs font-bold text-[var(--accent-primary)]">
              Abrir tela de teste →
            </div>
          </Link>
        ))}
      </div>
    </QaLabShell>
  );
}

