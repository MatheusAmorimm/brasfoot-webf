"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import {
  ArrowLeftRight,
  Calendar,
  Plus,
  Trash2,
  Trophy,
} from "lucide-react";
import { AppToast } from "@/presentation/components/app-toast";
import { AuthBar } from "@/presentation/components/auth-bar";
import { ClubBadge } from "@/presentation/components/club-badge";
import { NewGameWizard } from "@/presentation/components/new-game-wizard";
import { ThemeSwitcher } from "@/presentation/components/theme-switcher";
import { formatDatePtBr } from "@/presentation/lib/format";
import { useGameStore } from "@/presentation/stores/game-store";

export function SaveHub() {
  const router = useRouter();
  const initApp = useGameStore((s) => s.initApp);
  const initialized = useGameStore((s) => s.initialized);
  const saves = useGameStore((s) => s.saves);
  const transferOverrides = useGameStore((s) => s.transferOverrides);
  const unlockedAchievements = useGameStore((s) => s.unlockedAchievements);
  const openSave = useGameStore((s) => s.openSave);
  const deleteSave = useGameStore((s) => s.deleteSave);
  const unlockedCount = unlockedAchievements.filter((a) => a.unlockedAt !== null).length;

  const [wizardOpen, setWizardOpen] = useState(false);

  useEffect(() => {
    void initApp();
  }, [initApp]);

  async function handleOpen(saveId: string) {
    const ok = await openSave(saveId);
    if (ok) router.push("/game");
  }

  return (
    <div className="min-h-screen bg-[var(--bg-canvas)] text-[var(--text-primary)]">
      <header className="border-b border-[var(--border-subtle)] bg-[var(--bg-surface)]/90 backdrop-blur">
        <div className="mx-auto flex max-w-6xl flex-wrap items-center justify-between gap-3 px-6 py-4">
          <div className="flex items-center gap-3">
            <div className="flex h-9 w-9 items-center justify-center rounded-xl bg-[var(--accent-primary)]/20 text-[var(--accent-primary)]">
              <Trophy className="h-5 w-5" />
            </div>
            <div>
              <h1 className="text-lg font-bold leading-tight">Brasfoot Web</h1>
              <p className="text-[11px] text-[var(--text-secondary)]">
                Gerenciador de Futebol Clássico &amp; Realista
              </p>
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-3">
            <Link
              href="/transfer-manager"
              className="inline-flex items-center gap-1.5 rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-elevated)] px-3 py-1.5 text-xs font-medium hover:border-[var(--accent-primary)]"
            >
              <ArrowLeftRight className="h-3.5 w-3.5 text-[var(--accent-primary)]" />
              Atualizar Base ({transferOverrides.length})
            </Link>
            <ThemeSwitcher />
            <AuthBar />
          </div>
        </div>
      </header>

      <main className="mx-auto max-w-6xl space-y-6 px-6 py-8">
        <section className="flex flex-wrap items-center justify-between gap-4 rounded-2xl border border-[var(--border-subtle)] bg-[var(--bg-surface)] p-6 shadow-lg">
          <div className="max-w-2xl space-y-2">
            <span className="inline-block rounded-full bg-[var(--accent-primary)]/15 px-3 py-0.5 text-[11px] font-semibold uppercase tracking-wider text-[var(--accent-primary)]">
              Base _referencias-2 · 3.895 clubes · 44 países · Conquistas {unlockedCount}/{unlockedAchievements.length}
            </span>
            <h2 className="text-2xl font-bold tracking-tight">Central de Carreiras</h2>
            <p className="text-sm text-[var(--text-secondary)]">
              Jogue rápido no <strong>Modo Padrão (Brasfoot)</strong> escolhendo suas ligas ou
              encare o <strong>Modo Realista</strong> com todos os 44 países rodando juntos,
              copas nacionais, estaduais, continentais e clima regional dinâmico.
            </p>
          </div>
          <button
            type="button"
            onClick={() => setWizardOpen(true)}
            className="inline-flex items-center gap-2 rounded-xl bg-[var(--accent-primary)] px-5 py-3 text-sm font-bold text-slate-950 shadow-lg transition hover:opacity-90"
          >
            <Plus className="h-4 w-4" />
            Nova Carreira
          </button>
        </section>

        <section className="space-y-3">
          <h3 className="text-sm font-semibold uppercase tracking-wider text-[var(--text-secondary)]">
            Saves Salvos ({saves.length})
          </h3>

          {!initialized ? (
            <div className="rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-surface)] p-8 text-center text-sm text-[var(--text-secondary)]">
              Carregando carreiras...
            </div>
          ) : saves.length === 0 ? (
            <div className="rounded-xl border border-dashed border-[var(--border-subtle)] bg-[var(--bg-surface)] p-10 text-center">
              <p className="text-sm font-medium">Nenhum save encontrado ainda.</p>
              <p className="mt-1 text-xs text-[var(--text-secondary)]">
                Clique em &ldquo;Nova Carreira&rdquo; para escolher seu clube e começar a temporada.
              </p>
            </div>
          ) : (
            <div className="grid gap-3 md:grid-cols-2 lg:grid-cols-3">
              {saves.map((s) => {
                const userClub = s.world.clubs.find((c) => c.id === s.userClubId);
                return (
                  <div
                    key={s.id}
                    className="flex flex-col justify-between gap-4 rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-surface)] p-4 shadow"
                  >
                    <div className="flex items-start gap-3">
                      <ClubBadge
                        assetKey={userClub?.assetKey}
                        name={userClub?.name ?? s.name}
                        primaryColor={userClub?.primaryColor}
                        secondaryColor={userClub?.secondaryColor}
                        size={44}
                      />
                      <div className="min-w-0 flex-1">
                        <h4 className="truncate font-bold">{s.name}</h4>
                        <p className="truncate text-xs text-[var(--text-secondary)]">
                          {userClub?.name ?? "Clube"} · {s.activeCountryCodes.length} país(es)
                        </p>
                        <div className="mt-2 flex flex-wrap items-center gap-2 text-[11px]">
                          <span
                            className={`rounded-full px-2 py-0.5 font-semibold ${
                              s.gameMode === "realistic"
                                ? "bg-sky-500/20 text-sky-300"
                                : "bg-emerald-500/20 text-emerald-300"
                            }`}
                          >
                            {s.gameMode === "realistic" ? "Modo Realista" : "Modo Padrão"}
                          </span>
                          <span className="inline-flex items-center gap-1 text-[var(--text-secondary)]">
                            <Calendar className="h-3 w-3" />
                            {formatDatePtBr(s.currentDate)}
                          </span>
                        </div>
                      </div>
                    </div>

                    <div className="flex items-center gap-2">
                      <button
                        type="button"
                        onClick={() => void handleOpen(s.id)}
                        className="flex-1 rounded-lg bg-[var(--accent-primary)] py-2 text-xs font-bold text-slate-950 hover:opacity-90"
                      >
                        Continuar
                      </button>
                      <button
                        type="button"
                        onClick={() => void deleteSave(s.id)}
                        aria-label={`Excluir ${s.name}`}
                        className="rounded-lg border border-[var(--border-subtle)] p-2 text-[var(--text-secondary)] hover:border-rose-500/60 hover:text-rose-400"
                      >
                        <Trash2 className="h-4 w-4" />
                      </button>
                    </div>
                  </div>
                );
              })}
            </div>
          )}
        </section>
      </main>

      <NewGameWizard open={wizardOpen} onClose={() => setWizardOpen(false)} />
      <AppToast />
    </div>
  );
}

