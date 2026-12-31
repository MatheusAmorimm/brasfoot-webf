"use client";

import { useRef, useState } from "react";
import { Cloud, Eye, EyeOff, LogIn, LogOut, User, X } from "lucide-react";
import { isPasswordHintValid } from "@/presentation/lib/ui-validation";
import { HoneypotField } from "@/presentation/components/ui/honeypot-field";
import { PasswordRequirements } from "@/presentation/components/ui/password-requirements";
import { runAuthPreflight } from "@/presentation/lib/auth-preflight";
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
  const [showPass, setShowPass] = useState(false);
  const [trap, setTrap] = useState("");
  const mountedAtRef = useRef<number>(Date.now());

  const policyOk = mode !== "signup" || isPasswordHintValid(password);

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    if (!policyOk) return;
    const check = await runAuthPreflight(email, trap, mountedAtRef.current, {
      mode,
      password: mode === "signup" ? password : undefined,
    });
    if (!check.ok) return;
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
              Salvar na nuvem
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
              Offline
            </span>
            {supabaseEnabled && (
              <button
                type="button"
                onClick={() => setOpen(true)}
                className="inline-flex items-center gap-1 rounded-lg bg-[var(--accent-secondary)] px-3 py-1.5 font-semibold text-slate-950 hover:opacity-90"
              >
                <LogIn className="h-3.5 w-3.5" />
                Entrar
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
                {mode === "login" ? "Entrar na conta" : "Criar conta"}
              </h2>
              <button type="button" onClick={() => setOpen(false)} aria-label="Fechar">
                <X className="h-5 w-5 text-[var(--text-secondary)]" />
              </button>
            </div>
            <p className="mt-1 text-xs text-[var(--text-secondary)]">
              Leve suas carreiras para qualquer dispositivo.
            </p>
            <form onSubmit={(e) => void handleSubmit(e)} className="relative mt-4 space-y-3">
              <HoneypotField value={trap} onChange={setTrap} name="authbar_website" />
              <div>
                <label className="text-xs font-medium text-[var(--text-secondary)]">E-mail</label>
                <input
                  type="email"
                  required
                  value={email}
                  onChange={(e) => setEmail(e.target.value)}
                  className="mt-1 w-full rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-elevated)] px-3 py-2 text-sm focus:border-[var(--accent-primary)]"
                />
              </div>
              <div>
                <label className="text-xs font-medium text-[var(--text-secondary)]">Senha</label>
                <div className="relative mt-1">
                  <input
                    type={showPass ? "text" : "password"}
                    required
                    value={password}
                    onChange={(e) => setPassword(e.target.value)}
                    className="w-full rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-elevated)] py-2 pl-3 pr-9 text-sm focus:border-[var(--accent-primary)]"
                  />
                  <button
                    type="button"
                    onClick={() => setShowPass((v) => !v)}
                    aria-label="Mostrar ou ocultar senha"
                    className="absolute right-2.5 top-2.5 text-[var(--text-secondary)]"
                  >
                    {showPass ? <EyeOff className="h-4 w-4" /> : <Eye className="h-4 w-4" />}
                  </button>
                </div>
              </div>
              {mode === "signup" && <PasswordRequirements password={password} />}
              <button
                type="submit"
                disabled={loading || !policyOk}
                className="w-full rounded-lg bg-[var(--accent-primary)] py-2 text-sm font-semibold text-slate-950 hover:opacity-90 disabled:opacity-40"
              >
                {loading ? "Aguarde..." : mode === "login" ? "Entrar" : "Criar conta"}
              </button>
            </form>
            <button
              type="button"
              onClick={() => setMode(mode === "login" ? "signup" : "login")}
              className="mt-3 w-full text-center text-xs text-[var(--accent-secondary)] hover:underline"
            >
              {mode === "login" ? "Ainda não tem conta? Cadastre-se" : "Já tem conta? Entrar"}
            </button>
          </div>
        </div>
      )}
    </>
  );
}
