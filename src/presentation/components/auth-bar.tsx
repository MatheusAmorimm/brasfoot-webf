"use client";

import { useState } from "react";
import { Cloud, LogIn, LogOut, User, X } from "lucide-react";
import { useGameStore } from "@/presentation/stores/game-store";

export function AuthBar() {
  const authUser = useGameStore((s) => s.authUser);
  const supabaseEnabled = useGameStore((s) => s.supabaseEnabled);
  const loading = useGameStore((s) => s.loading);
  const signIn = useGameStore((s) => s.signIn);
  const signUp = useGameStore((s) => s.signUp);
  const signOut = useGameStore((s) => s.signOut);
  const syncLocalSavesToCloud = useGameStore((s) => s.syncLocalSavesToCloud);

  const [open, setOpen] = useState(false);
  const [mode, setMode] = useState<"login" | "signup">("login");
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    const ok = mode === "login" ? await signIn(email, password) : await signUp(email, password);
    if (ok) {
      setOpen(false);
      setPassword("");
    }
  }

  return (
    <>
      <div className="flex items-center gap-2 text-xs">
        {authUser ? (
          <>
            <span className="inline-flex items-center gap-1.5 rounded-lg border border-[var(--accent-primary)]/40 bg-[var(--accent-primary)]/10 px-2.5 py-1.5 text-[var(--accent-primary)]">
              <Cloud className="h-3.5 w-3.5" />
              {authUser.email}
            </span>
            <button
              type="button"
              onClick={() => void syncLocalSavesToCloud()}
              className="rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-elevated)] px-2.5 py-1.5 hover:border-[var(--accent-secondary)]"
            >
              Sincronizar Locais
            </button>
            <button
              type="button"
              onClick={() => void signOut()}
              className="inline-flex items-center gap-1 rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-elevated)] px-2.5 py-1.5 text-[var(--text-secondary)] hover:text-[var(--text-primary)]"
            >
              <LogOut className="h-3.5 w-3.5" />
              Sair
            </button>
          </>
        ) : (
          <>
            <span className="inline-flex items-center gap-1.5 rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-elevated)] px-2.5 py-1.5 text-[var(--text-secondary)]">
              <User className="h-3.5 w-3.5" />
              Visitante (Local)
            </span>
            {supabaseEnabled && (
              <button
                type="button"
                onClick={() => setOpen(true)}
                className="inline-flex items-center gap-1 rounded-lg bg-[var(--accent-secondary)] px-3 py-1.5 font-semibold text-slate-950 hover:opacity-90"
              >
                <LogIn className="h-3.5 w-3.5" />
                Entrar / Nuvem
              </button>
            )}
          </>
        )}
      </div>

      {open && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/70 p-4">
          <div className="w-full max-w-sm rounded-2xl border border-[var(--border-subtle)] bg-[var(--bg-surface)] p-6 shadow-2xl">
            <div className="flex items-center justify-between">
              <h2 className="text-lg font-bold">
                {mode === "login" ? "Entrar na conta Supabase" : "Criar conta na nuvem"}
              </h2>
              <button type="button" onClick={() => setOpen(false)} aria-label="Fechar">
                <X className="h-5 w-5 text-[var(--text-secondary)]" />
              </button>
            </div>
            <p className="mt-1 text-xs text-[var(--text-secondary)]">
              Seus saves e atualizações de transferência ficam protegidos com RLS por usuário.
            </p>
            <form onSubmit={(e) => void handleSubmit(e)} className="mt-4 space-y-3">
              <div>
                <label className="text-xs font-medium text-[var(--text-secondary)]">E-mail</label>
                <input
                  type="email"
                  required
                  value={email}
                  onChange={(e) => setEmail(e.target.value)}
                  className="mt-1 w-full rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-elevated)] px-3 py-2 text-sm outline-none focus:border-[var(--accent-primary)]"
                />
              </div>
              <div>
                <label className="text-xs font-medium text-[var(--text-secondary)]">Senha</label>
                <input
                  type="password"
                  required
                  minLength={6}
                  value={password}
                  onChange={(e) => setPassword(e.target.value)}
                  className="mt-1 w-full rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-elevated)] px-3 py-2 text-sm outline-none focus:border-[var(--accent-primary)]"
                />
              </div>
              <button
                type="submit"
                disabled={loading}
                className="w-full rounded-lg bg-[var(--accent-primary)] py-2 text-sm font-semibold text-slate-950 hover:opacity-90 disabled:opacity-50"
              >
                {loading ? "Processando..." : mode === "login" ? "Entrar" : "Criar Conta"}
              </button>
            </form>
            <button
              type="button"
              onClick={() => setMode(mode === "login" ? "signup" : "login")}
              className="mt-3 w-full text-center text-xs text-[var(--accent-secondary)] hover:underline"
            >
              {mode === "login" ? "Não tem conta? Cadastre-se" : "Já tem conta? Fazer login"}
            </button>
          </div>
        </div>
      )}
    </>
  );
}

