"use client";

import { useRef, useState } from "react";
import { Cloud, Eye, EyeOff, KeyRound, LogIn, LogOut, User, X } from "lucide-react";
import { ChangePasswordModal } from "@/presentation/components/change-password-modal";
import { isPasswordHintValid } from "@/presentation/lib/ui-validation";
import { HoneypotField } from "@/presentation/components/ui/honeypot-field";
import { PasswordRequirements } from "@/presentation/components/ui/password-requirements";
import { createClientSubmitCooldown } from "@/presentation/lib/auth-callback";
import { runAuthPreflight } from "@/presentation/lib/auth-preflight";
import { useGameStore } from "@/presentation/stores/game-store";

const submitGuard = createClientSubmitCooldown(500, 1200);

export function AuthBar() {
  const authUser = useGameStore((s) => s.authUser);
  const supabaseEnabled = useGameStore((s) => s.supabaseEnabled);
  const loading = useGameStore((s) => s.loading);
  const signIn = useGameStore((s) => s.signIn);
  const signUp = useGameStore((s) => s.signUp);
  const requestPasswordReset = useGameStore((s) => s.requestPasswordReset);
  const signOut = useGameStore((s) => s.signOut);
  const syncLocalSavesToCloud = useGameStore((s) => s.syncLocalSavesToCloud);

  const [open, setOpen] = useState(false);
  const [passwordModalOpen, setPasswordModalOpen] = useState(false);
  const [mode, setMode] = useState<"login" | "signup" | "forgot">("login");
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [confirm, setConfirm] = useState("");
  const [showPass, setShowPass] = useState(false);
  const [trap, setTrap] = useState("");
  const [localError, setLocalError] = useState<string | null>(null);
  const [localSuccess, setLocalSuccess] = useState<string | null>(null);
  const mountedAtRef = useRef<number>(Date.now());
  const lastSubmitAtRef = useRef<number>(0);

  const policyOk = mode !== "signup" || isPasswordHintValid(password);
  const matches = mode !== "signup" || (confirm.length > 0 && password === confirm);

  function switchMode(next: "login" | "signup" | "forgot") {
    setMode(next);
    setLocalError(null);
    setLocalSuccess(null);
  }

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    setLocalError(null);
    setLocalSuccess(null);

    if (trap.trim().length > 0) {
      setLocalError("Não foi possível validar sua solicitação. Tente novamente.");
      return;
    }
    if (!submitGuard.canSubmit(mountedAtRef.current, lastSubmitAtRef.current)) {
      setLocalError("Aguarde um instante antes de tentar novamente.");
      return;
    }
    if (!policyOk || !matches) return;

    const elapsedMs = Math.max(0, Date.now() - mountedAtRef.current);
    const botCheck = { trap, elapsedMs };
    lastSubmitAtRef.current = Date.now();

    if (mode === "login") {
      const ok = await signIn(email, password, botCheck);
      if (ok) {
        setOpen(false);
        setPassword("");
      }
      return;
    }

    const check = await runAuthPreflight(email, trap, mountedAtRef.current, {
      mode,
      password: mode === "signup" ? password : undefined,
    });
    if (!check.ok) {
      setLocalError(check.error ?? "Verifique os dados informados.");
      return;
    }

    if (mode === "signup") {
      const ok = await signUp(email, password, botCheck);
      if (ok) {
        setOpen(false);
        setPassword("");
        setConfirm("");
      }
    } else {
      const ok = await requestPasswordReset(email, botCheck);
      if (ok) {
        setLocalSuccess(
          "Se o e-mail estiver cadastrado, enviaremos um link para redefinir sua senha. Confira também a caixa de spam.",
        );
      }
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
              onClick={() => setPasswordModalOpen(true)}
              className="inline-flex items-center gap-1 rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-elevated)] px-2.5 py-1.5 hover:border-[var(--accent-primary)]"
            >
              <KeyRound className="h-3.5 w-3.5" />
              Alterar senha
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
                onClick={() => {
                  mountedAtRef.current = Date.now();
                  switchMode("login");
                  setOpen(true);
                }}
                className="inline-flex items-center gap-1 rounded-lg bg-[var(--accent-secondary)] px-3 py-1.5 font-semibold text-slate-950 hover:opacity-90"
              >
                <LogIn className="h-3.5 w-3.5" />
                Entrar
              </button>
            )}
          </>
        )}
      </div>

      <ChangePasswordModal
        open={passwordModalOpen}
        onClose={() => setPasswordModalOpen(false)}
      />

      {open && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/70 p-4">
          <div className="w-full max-w-sm rounded-2xl border border-[var(--border-subtle)] bg-[var(--bg-surface)] p-6 shadow-2xl">
            <div className="flex items-center justify-between">
              <h2 className="text-lg font-bold">
                {mode === "login"
                  ? "Entrar na conta"
                  : mode === "signup"
                    ? "Criar conta"
                    : "Recuperar acesso"}
              </h2>
              <button type="button" onClick={() => setOpen(false)} aria-label="Fechar">
                <X className="h-5 w-5 text-[var(--text-secondary)]" />
              </button>
            </div>
            <p className="mt-1 text-xs text-[var(--text-secondary)]">
              {mode === "forgot"
                ? "Informe seu e-mail para receber o link de redefinição."
                : "Leve suas carreiras para qualquer dispositivo."}
            </p>
            <form onSubmit={(e) => void handleSubmit(e)} className="relative mt-4 space-y-3">
              <HoneypotField value={trap} onChange={setTrap} name="authbar_website" />
              {localError && (
                <p className="rounded-lg border border-rose-500/40 bg-rose-500/15 px-3 py-2 text-xs text-rose-200">
                  {localError}
                </p>
              )}
              {localSuccess && (
                <p className="rounded-lg border border-emerald-500/40 bg-emerald-500/15 px-3 py-2 text-xs text-emerald-200">
                  {localSuccess}
                </p>
              )}
              <div>
                <label className="text-xs font-medium text-[var(--text-secondary)]">E-mail</label>
                <input
                  type="email"
                  required
                  autoComplete="email"
                  value={email}
                  onChange={(e) => setEmail(e.target.value)}
                  className="mt-1 w-full rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-elevated)] px-3 py-2 text-sm focus:border-[var(--accent-primary)]"
                />
              </div>
              {mode !== "forgot" && (
                <div>
                  <div className="flex items-center justify-between">
                    <label className="text-xs font-medium text-[var(--text-secondary)]">Senha</label>
                    {mode === "login" && (
                      <button
                        type="button"
                        onClick={() => switchMode("forgot")}
                        className="text-[11px] font-semibold text-[var(--accent-secondary)] hover:underline"
                      >
                        Esqueci minha senha
                      </button>
                    )}
                  </div>
                  <div className="relative mt-1">
                    <input
                      type={showPass ? "text" : "password"}
                      required
                      autoComplete={mode === "login" ? "current-password" : "new-password"}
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
              )}
              {mode === "signup" && (
                <>
                  <PasswordRequirements password={password} />
                  <div>
                    <label className="text-xs font-medium text-[var(--text-secondary)]">
                      Confirmar senha
                    </label>
                    <input
                      type={showPass ? "text" : "password"}
                      required
                      autoComplete="new-password"
                      value={confirm}
                      onChange={(e) => setConfirm(e.target.value)}
                      className="mt-1 w-full rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-elevated)] px-3 py-2 text-sm focus:border-[var(--accent-primary)]"
                    />
                    {confirm.length > 0 && !matches && (
                      <p className="mt-1 text-[11px] font-medium text-rose-400">
                        As senhas não coincidem.
                      </p>
                    )}
                  </div>
                </>
              )}
              <button
                type="submit"
                disabled={loading || !policyOk || !matches}
                className="w-full rounded-lg bg-[var(--accent-primary)] py-2 text-sm font-semibold text-slate-950 hover:opacity-90 disabled:opacity-40"
              >
                {loading
                  ? "Aguarde..."
                  : mode === "login"
                    ? "Entrar"
                    : mode === "signup"
                      ? "Criar conta"
                      : "Enviar link de recuperação"}
              </button>
            </form>
            <button
              type="button"
              onClick={() => switchMode(mode === "login" ? "signup" : "login")}
              className="mt-3 w-full text-center text-xs text-[var(--accent-secondary)] hover:underline"
            >
              {mode === "login"
                ? "Ainda não tem conta? Cadastre-se"
                : mode === "signup"
                  ? "Já tem conta? Entrar"
                  : "Voltar para entrar"}
            </button>
          </div>
        </div>
      )}
    </>
  );
}
