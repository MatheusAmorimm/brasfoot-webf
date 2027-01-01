"use client";

import { useEffect, type ReactNode } from "react";
import Link from "next/link";
import { ArrowLeft, FlaskConical, Lock, ShieldCheck } from "lucide-react";
import type { QaModuleSlug } from "@/application/dtos/qa-lab.dto";
import { AppToast } from "@/presentation/components/app-toast";
import { AuthBar } from "@/presentation/components/auth-bar";
import { AuthGate } from "@/presentation/components/auth-gate";
import { QA_MODULES } from "@/presentation/components/qa/qa-modules";
import { ThemeSwitcher } from "@/presentation/components/theme-switcher";
import { useGameStore } from "@/presentation/stores/game-store";

interface QaLabShellProps {
  readonly activeSlug?: QaModuleSlug;
  readonly title: string;
  readonly subtitle: string;
  readonly children: ReactNode;
}

export function QaLabShell({ activeSlug, title, subtitle, children }: QaLabShellProps) {
  const initApp = useGameStore((s) => s.initApp);
  const initialized = useGameStore((s) => s.initialized);
  const authUser = useGameStore((s) => s.authUser);
  const isAdmin = Boolean(authUser?.isAdmin);

  useEffect(() => {
    void initApp();
  }, [initApp]);

  if (process.env.NODE_ENV !== "development") {
    return null;
  }

  return (
    <AuthGate>
      <div className="flex min-h-screen bg-[var(--bg-canvas)] text-[var(--text-primary)]">
        <aside className="hidden w-72 shrink-0 flex-col justify-between border-r border-[var(--border-subtle)] bg-[var(--bg-surface)] p-4 lg:flex">
          <div className="space-y-4">
            <Link
              href="/qa-lab"
              className="flex items-center gap-3 rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-elevated)]/60 p-3 transition hover:border-[var(--accent-primary)]/60"
            >
              <div className="flex h-9 w-9 items-center justify-center rounded-lg bg-[var(--accent-primary)]/20 text-[var(--accent-primary)]">
                <FlaskConical className="h-5 w-5" />
              </div>
              <div>
                <p className="text-sm font-black leading-tight">Laboratório QA</p>
                <p className="text-[10px] font-semibold uppercase tracking-wider text-[var(--accent-primary)]">
                  10 Telas de Teste
                </p>
              </div>
            </Link>

            <nav className="space-y-1 text-xs font-semibold">
              <Link
                href="/qa-lab"
                className={`flex items-center justify-between rounded-xl px-3 py-2 transition ${
                  !activeSlug
                    ? "bg-[var(--accent-primary)] text-[var(--accent-contrast)]"
                    : "text-[var(--text-secondary)] hover:bg-[var(--bg-elevated)] hover:text-[var(--text-primary)]"
                }`}
              >
                <span>Visão Geral (10 módulos)</span>
              </Link>
              <div className="my-2 border-t border-[var(--border-subtle)]" />
              {QA_MODULES.map((mod) => {
                const isActive = activeSlug === mod.slug;
                return (
                  <Link
                    key={mod.slug}
                    href={`/qa-lab/${mod.slug}`}
                    className={`flex items-center justify-between rounded-xl px-3 py-2 transition ${
                      isActive
                        ? "bg-[var(--accent-primary)] text-[var(--accent-contrast)]"
                        : "text-[var(--text-secondary)] hover:bg-[var(--bg-elevated)] hover:text-[var(--text-primary)]"
                    }`}
                  >
                    <span className="truncate">{mod.shortTitle}</span>
                    <span
                      className={`text-[9px] uppercase tracking-wide ${
                        isActive ? "opacity-80" : "text-[var(--text-muted)]"
                      }`}
                    >
                      {mod.category}
                    </span>
                  </Link>
                );
              })}
            </nav>
          </div>

          <div className="space-y-2 border-t border-[var(--border-subtle)] pt-3 text-xs font-semibold">
            <Link
              href="/transfer-manager"
              className="flex items-center gap-2 rounded-xl px-3 py-2 text-[var(--text-secondary)] transition hover:bg-[var(--bg-elevated)] hover:text-[var(--text-primary)]"
            >
              <ShieldCheck className="h-4 w-4 text-[var(--accent-secondary)]" />
              Painel Admin
            </Link>
            <Link
              href="/"
              className="flex items-center gap-2 rounded-xl px-3 py-2 text-[var(--text-secondary)] transition hover:bg-[var(--bg-elevated)] hover:text-[var(--text-primary)]"
            >
              <ArrowLeft className="h-4 w-4" />
              Voltar ao Hub
            </Link>
          </div>
        </aside>

        <div className="flex min-w-0 flex-1 flex-col">
          <header className="sticky top-0 z-20 flex flex-wrap items-center justify-between gap-3 border-b border-[var(--border-subtle)] bg-[var(--bg-surface)]/95 px-5 py-3.5 backdrop-blur-md">
            <div className="min-w-0">
              <div className="flex items-center gap-2">
                <Link
                  href="/qa-lab"
                  className="inline-flex items-center gap-1 rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-elevated)] px-2 py-1 text-[10px] font-bold text-[var(--text-secondary)] lg:hidden"
                >
                  <FlaskConical className="h-3 w-3" />
                  QA
                </Link>
                <h1 className="truncate text-lg font-black">{title}</h1>
              </div>
              <p className="truncate text-xs text-[var(--text-secondary)]">{subtitle}</p>
            </div>
            <div className="flex items-center gap-2.5">
              <ThemeSwitcher />
              <AuthBar />
            </div>
          </header>

          <main className="mx-auto w-full max-w-6xl flex-1 p-5">
            {!initialized ? (
              <div className="rounded-2xl border border-[var(--border-subtle)] bg-[var(--bg-surface)] p-10 text-center text-sm text-[var(--text-secondary)]">
                Carregando laboratório QA...
              </div>
            ) : !isAdmin ? (
              <div className="mx-auto max-w-md space-y-3 rounded-2xl border border-amber-500/40 bg-[var(--bg-surface)] p-8 text-center">
                <div className="mx-auto flex h-12 w-12 items-center justify-center rounded-full bg-amber-500/15 text-amber-400">
                  <Lock className="h-6 w-6" />
                </div>
                <h2 className="text-lg font-black">Acesso restrito a administradores</h2>
                <p className="text-xs text-[var(--text-secondary)]">
                  O Laboratório QA é exclusivo para contas administradoras do jogo e não altera saves reais.
                </p>
                <Link
                  href="/"
                  className="inline-flex items-center gap-1.5 rounded-xl bg-[var(--accent-primary)] px-4 py-2 text-xs font-bold text-[var(--accent-contrast)]"
                >
                  <ArrowLeft className="h-3.5 w-3.5" />
                  Voltar ao Hub
                </Link>
              </div>
            ) : (
              children
            )}
          </main>
        </div>
        <AppToast />
      </div>
    </AuthGate>
  );
}

