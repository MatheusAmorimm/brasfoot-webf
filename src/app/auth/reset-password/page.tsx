"use client";

import { useEffect, useRef, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { Eye, EyeOff, KeyRound, Trophy } from "lucide-react";
import { AppToast } from "@/presentation/components/app-toast";
import { ThemeSwitcher } from "@/presentation/components/theme-switcher";
import { HoneypotField } from "@/presentation/components/ui/honeypot-field";
import { PasswordRequirements } from "@/presentation/components/ui/password-requirements";
import {
  createClientSubmitCooldown,
  parseBrowserAuthCallback,
} from "@/presentation/lib/auth-callback";
import {
  exchangeRecoveryTokenHashApi,
  exchangeRecoveryTokensApi,
  getSessionApi,
} from "@/presentation/lib/backend-api-client";
import { isPasswordHintValid } from "@/presentation/lib/ui-validation";
import { useGameStore } from "@/presentation/stores/game-store";

const submitGuard = createClientSubmitCooldown(600, 1200);

export default function ResetPasswordPage() {
  const router = useRouter();
  const updatePassword = useGameStore((s) => s.updatePassword);
  const signOut = useGameStore((s) => s.signOut);
  const loading = useGameStore((s) => s.loading);

  const [checking, setChecking] = useState(true);
  const [recoveryError, setRecoveryError] = useState<string | null>(null);
  const [password, setPassword] = useState("");
  const [confirm, setConfirm] = useState("");
  const [showPass, setShowPass] = useState(false);
  const [trap, setTrap] = useState("");
  const [localError, setLocalError] = useState<string | null>(null);
  const mountedAtRef = useRef<number>(Date.now());
  const lastSubmitAtRef = useRef<number>(0);

  useEffect(() => {
    let active = true;
    async function verifyRecovery() {
      const cb = parseBrowserAuthCallback(window.location.search, window.location.hash);
      if (window.location.search || window.location.hash) {
        window.history.replaceState(null, "", window.location.pathname);
      }

      if (cb.recoveryTokens) {
        const ok = await exchangeRecoveryTokensApi(
          cb.recoveryTokens.accessToken,
          cb.recoveryTokens.refreshToken,
        );
        if (!active) return;
        if (!ok) {
          setRecoveryError(
            "Link de recuperação inválido ou expirado. Solicite um novo e-mail.",
          );
        }
        setChecking(false);
        return;
      }

      if (cb.recoveryTokenHash) {
        const ok = await exchangeRecoveryTokenHashApi(cb.recoveryTokenHash);
        if (!active) return;
        if (!ok) {
          setRecoveryError(
            "Link de recuperação inválido ou expirado. Solicite um novo e-mail.",
          );
        }
        setChecking(false);
        return;
      }

      if (cb.hasError) {
        if (!active) return;
        setRecoveryError(
          "Link de recuperação inválido ou expirado. Solicite um novo e-mail.",
        );
        setChecking(false);
        return;
      }

      if (cb.recoveryVerified || cb.authVerified) {
        if (!active) return;
        setChecking(false);
        return;
      }

      const session = await getSessionApi();
      if (!active) return;
      if (!session.authenticated) {
        setRecoveryError(
          "Sessão de recuperação não encontrada ou expirada. Solicite um novo link na tela de login.",
        );
      }
      setChecking(false);
    }
    void verifyRecovery();
    return () => {
      active = false;
    };
  }, []);

  const policyOk = isPasswordHintValid(password);
  const matches = confirm.length > 0 && password === confirm;

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    setLocalError(null);
    if (!policyOk || !matches) return;
    if (trap.trim().length > 0) {
      setLocalError("Não foi possível validar sua solicitação.");
      return;
    }
    if (!submitGuard.canSubmit(mountedAtRef.current, lastSubmitAtRef.current)) {
      setLocalError("Aguarde um instante antes de tentar novamente.");
      return;
    }
    lastSubmitAtRef.current = Date.now();
    const ok = await updatePassword(password, {
      trap,
      elapsedMs: Math.max(0, Date.now() - mountedAtRef.current),
    });
    if (ok) router.push("/");
  }

  async function handleCancel() {
    await signOut();
    router.push("/");
  }

  return (
    <div className="relative flex min-h-screen items-center justify-center overflow-hidden bg-[var(--bg-canvas)] p-6">
      <div
        className="pointer-events-none absolute inset-0 bg-cover bg-center"
        style={{ backgroundImage: "url('/assets/backgrounds/hero-stadium.jpg')" }}
      />
      <div className="pointer-events-none absolute inset-0 bg-gradient-to-br from-slate-950/92 via-slate-950/80 to-emerald-950/85" />

      <div className="absolute right-6 top-6 z-20">
        <ThemeSwitcher />
      </div>

      <div className="relative z-10 w-full max-w-md space-y-5 rounded-3xl border border-white/15 bg-[var(--bg-surface)]/90 p-8 shadow-2xl backdrop-blur-xl">
        <div className="flex items-center gap-3">
          <div className="flex h-11 w-11 items-center justify-center rounded-2xl bg-[var(--accent-primary)]/20 text-[var(--accent-primary)]">
            <Trophy className="h-5 w-5" />
          </div>
          <div>
            <h1 className="text-xl font-black text-[var(--text-primary)]">Nova senha</h1>
            <p className="text-xs text-[var(--text-secondary)]">
              Proteja sua conta para voltar ao jogo.
            </p>
          </div>
        </div>

        {checking ? (
          <p className="py-6 text-center text-xs text-[var(--text-secondary)]">
            Validando link de recuperação...
          </p>
        ) : recoveryError ? (
          <div className="space-y-4">
            <p className="rounded-xl border border-rose-500/40 bg-rose-500/15 px-4 py-3 text-xs leading-relaxed text-rose-200">
              {recoveryError}
            </p>
            <Link
              href="/"
              className="inline-flex w-full items-center justify-center rounded-xl bg-[var(--accent-primary)] py-2.5 text-sm font-bold text-[var(--accent-contrast)] transition hover:opacity-90"
            >
              Voltar para o login
            </Link>
          </div>
        ) : (
          <>
            <form onSubmit={(e) => void handleSubmit(e)} className="relative space-y-4">
              <HoneypotField value={trap} onChange={setTrap} name="reset_website" />
              {localError && (
                <p className="rounded-lg border border-rose-500/40 bg-rose-500/15 px-3 py-2 text-xs text-rose-200">
                  {localError}
                </p>
              )}
              <div>
                <label className="text-xs font-semibold text-[var(--text-secondary)]">
                  Senha nova
                </label>
                <div className="relative mt-1">
                  <input
                    type={showPass ? "text" : "password"}
                    required
                    autoComplete="new-password"
                    value={password}
                    onChange={(e) => setPassword(e.target.value)}
                    placeholder="Crie uma senha forte"
                    className="w-full rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-elevated)] py-2.5 pl-3.5 pr-10 text-sm focus:border-[var(--accent-primary)]"
                  />
                  <button
                    type="button"
                    onClick={() => setShowPass((v) => !v)}
                    aria-label="Mostrar ou ocultar senha"
                    className="absolute right-3 top-2.5 text-[var(--text-secondary)] hover:text-[var(--text-primary)]"
                  >
                    {showPass ? <EyeOff className="h-4 w-4" /> : <Eye className="h-4 w-4" />}
                  </button>
                </div>
              </div>

              <PasswordRequirements password={password} />

              <div>
                <label className="text-xs font-semibold text-[var(--text-secondary)]">
                  Confirmar senha
                </label>
                <input
                  type={showPass ? "text" : "password"}
                  required
                  autoComplete="new-password"
                  value={confirm}
                  onChange={(e) => setConfirm(e.target.value)}
                  placeholder="Repita sua senha"
                  className="mt-1 w-full rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-elevated)] px-3.5 py-2.5 text-sm focus:border-[var(--accent-primary)]"
                />
                {confirm.length > 0 && !matches && (
                  <p className="mt-1 text-[11px] font-medium text-rose-400">
                    As senhas não coincidem.
                  </p>
                )}
              </div>

              <button
                type="submit"
                disabled={!policyOk || !matches || loading}
                className="inline-flex w-full items-center justify-center gap-2 rounded-xl bg-[var(--accent-primary)] py-2.5 text-sm font-bold text-[var(--accent-contrast)] transition hover:opacity-90 disabled:opacity-40"
              >
                <KeyRound className="h-4 w-4" />
                {loading ? "Salvando..." : "Atualizar senha"}
              </button>
            </form>

            <button
              type="button"
              onClick={() => void handleCancel()}
              className="block w-full text-center text-xs font-semibold text-[var(--accent-secondary)] hover:underline"
            >
              Cancelar e voltar para o login
            </button>
          </>
        )}
      </div>

      <AppToast />
    </div>
  );
}
