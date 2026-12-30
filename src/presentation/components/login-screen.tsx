"use client";

import { useState } from "react";
import { Cloud, Lock, Shield, Trophy, User } from "lucide-react";
import { AppToast } from "@/presentation/components/app-toast";
import { ThemeSwitcher } from "@/presentation/components/theme-switcher";
import { useGameStore } from "@/presentation/stores/game-store";

export function LoginScreen() {
  const signIn = useGameStore((s) => s.signIn);
  const signUp = useGameStore((s) => s.signUp);
  const enterAsGuest = useGameStore((s) => s.enterAsGuest);
  const supabaseEnabled = useGameStore((s) => s.supabaseEnabled);
  const loading = useGameStore((s) => s.loading);

  const [mode, setMode] = useState<"login" | "signup">("login");
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    if (mode === "login") await signIn(email, password);
    else await signUp(email, password);
  }

  return (
    <div className="relative flex min-h-screen items-center justify-center overflow-hidden bg-[var(--bg-canvas)] p-6">
      {/* Full-bleed stadium backdrop */}
      <div
        className="pointer-events-none absolute inset-0 bg-cover bg-center"
        style={{ backgroundImage: "url('/assets/backgrounds/hero-stadium.jpg')" }}
      />
      <div className="pointer-events-none absolute inset-0 bg-gradient-to-br from-slate-950/90 via-slate-950/75 to-emerald-950/85" />

      <div className="absolute right-6 top-6 z-20">
        <ThemeSwitcher />
      </div>

      <div className="relative z-10 grid w-full max-w-4xl overflow-hidden rounded-3xl border border-white/15 bg-[var(--bg-surface)]/85 shadow-2xl backdrop-blur-xl md:grid-cols-2">
        {/* Left Brand Showcase */}
        <div className="relative flex flex-col justify-between overflow-hidden border-b border-white/10 p-8 md:border-b-0 md:border-r">
          <div className="space-y-4">
            <div className="inline-flex h-12 w-12 items-center justify-center rounded-2xl bg-[var(--accent-primary)]/20 text-[var(--accent-primary)] ring-1 ring-[var(--accent-primary)]/40">
              <Trophy className="h-6 w-6" />
            </div>
            <div>
              <p className="text-[11px] font-bold uppercase tracking-[0.2em] text-[var(--accent-primary)]">
                Edição 2026
              </p>
              <h1 className="mt-1 text-4xl font-black tracking-tight text-white">
                Brasfoot Web
              </h1>
              <p className="mt-2 text-sm leading-relaxed text-slate-300">
                Gerenciamento clássico e realista direto no navegador. 44 países,
                Série A/B/C/D reais, Estaduais oficiais, Copa do Brasil, Libertadores
                e Champions League.
              </p>
            </div>
          </div>

          <div className="mt-8 grid grid-cols-3 gap-2 text-center text-xs">
            <div className="rounded-xl border border-white/10 bg-white/5 p-3">
              <p className="text-lg font-black text-[var(--accent-primary)]">3.895</p>
              <p className="text-[10px] text-slate-300">Clubes</p>
            </div>
            <div className="rounded-xl border border-white/10 bg-white/5 p-3">
              <p className="text-lg font-black text-[var(--accent-secondary)]">103k</p>
              <p className="text-[10px] text-slate-300">Jogadores</p>
            </div>
            <div className="rounded-xl border border-white/10 bg-white/5 p-3">
              <p className="text-lg font-black text-amber-400">44</p>
              <p className="text-[10px] text-slate-300">Países</p>
            </div>
          </div>
        </div>

        {/* Right Login Form */}
        <div className="flex flex-col justify-center p-8">
          <div className="mb-6 flex items-center gap-2">
            <Lock className="h-4 w-4 text-[var(--accent-primary)]" />
            <h2 className="text-lg font-bold text-[var(--text-primary)]">
              {mode === "login" ? "Acessar Carreira" : "Criar Conta"}
            </h2>
          </div>

          {supabaseEnabled ? (
            <>
              <div className="mb-5 grid grid-cols-2 rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-elevated)] p-1 text-xs">
                <button
                  type="button"
                  onClick={() => setMode("login")}
                  className={`rounded-lg py-1.5 font-bold transition ${
                    mode === "login"
                      ? "bg-[var(--accent-primary)] text-[var(--accent-contrast)]"
                      : "text-[var(--text-secondary)]"
                  }`}
                >
                  Entrar
                </button>
                <button
                  type="button"
                  onClick={() => setMode("signup")}
                  className={`rounded-lg py-1.5 font-bold transition ${
                    mode === "signup"
                      ? "bg-[var(--accent-primary)] text-[var(--accent-contrast)]"
                      : "text-[var(--text-secondary)]"
                  }`}
                >
                  Cadastrar
                </button>
              </div>

              <form onSubmit={(e) => void handleSubmit(e)} className="space-y-3.5">
                <div>
                  <label className="text-xs font-medium text-[var(--text-secondary)]">E-mail</label>
                  <input
                    type="email"
                    required
                    placeholder="tecnico@clube.com"
                    value={email}
                    onChange={(e) => setEmail(e.target.value)}
                    className="mt-1 w-full rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-elevated)] px-3.5 py-2.5 text-sm text-[var(--text-primary)] placeholder:text-[var(--text-secondary)]/60 focus:border-[var(--accent-primary)]"
                  />
                </div>
                <div>
                  <label className="text-xs font-medium text-[var(--text-secondary)]">Senha</label>
                  <input
                    type="password"
                    required
                    minLength={6}
                    placeholder="••••••••"
                    value={password}
                    onChange={(e) => setPassword(e.target.value)}
                    className="mt-1 w-full rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-elevated)] px-3.5 py-2.5 text-sm text-[var(--text-primary)] placeholder:text-[var(--text-secondary)]/60 focus:border-[var(--accent-primary)]"
                  />
                </div>
                <button
                  type="submit"
                  disabled={loading}
                  className="inline-flex w-full items-center justify-center gap-2 rounded-xl bg-[var(--accent-primary)] py-2.5 text-sm font-bold text-[var(--accent-contrast)] shadow-lg transition hover:opacity-90 disabled:opacity-50"
                >
                  <Cloud className="h-4 w-4" />
                  {loading
                    ? "Conectando..."
                    : mode === "login"
                      ? "Entrar na Nuvem"
                      : "Criar Conta na Nuvem"}
                </button>
              </form>
            </>
          ) : (
            <div className="mb-4 rounded-xl border border-amber-500/30 bg-amber-500/10 p-3 text-xs text-amber-200">
              Supabase não configurado neste ambiente. Você pode acessar normalmente em modo offline local.
            </div>
          )}

          <div className="my-5 flex items-center gap-3 text-[10px] uppercase tracking-wider text-[var(--text-secondary)]">
            <span className="h-px flex-1 bg-[var(--border-subtle)]" />
            ou
            <span className="h-px flex-1 bg-[var(--border-subtle)]" />
          </div>

          <button
            type="button"
            onClick={enterAsGuest}
            className="inline-flex w-full items-center justify-center gap-2 rounded-xl border border-[var(--border-strong)] bg-[var(--bg-elevated)] py-2.5 text-xs font-bold text-[var(--text-primary)] transition hover:border-[var(--accent-secondary)]"
          >
            <User className="h-4 w-4 text-[var(--accent-secondary)]" />
            Continuar Offline (Modo Visitante)
          </button>

          <p className="mt-4 flex items-center justify-center gap-1.5 text-[10px] text-[var(--text-secondary)]">
            <Shield className="h-3 w-3 text-[var(--accent-primary)]" />
            Dados protegidos com RLS por usuário no Supabase
          </p>
        </div>
      </div>

      <AppToast />
    </div>
  );
}

