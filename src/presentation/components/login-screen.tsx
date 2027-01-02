"use client";

import { useEffect, useRef, useState } from "react";
import { Cloud, Eye, EyeOff, KeyRound, Lock, Shield, Trophy, User } from "lucide-react";
import { isPasswordHintValid } from "@/presentation/lib/ui-validation";
import { AppToast } from "@/presentation/components/app-toast";
import { ThemeSwitcher } from "@/presentation/components/theme-switcher";
import { HoneypotField } from "@/presentation/components/ui/honeypot-field";
import { PasswordRequirements } from "@/presentation/components/ui/password-requirements";
import { createClientSubmitCooldown } from "@/presentation/lib/auth-callback";
import { runAuthPreflight } from "@/presentation/lib/auth-preflight";
import { soundtrackPlayer } from "@/presentation/lib/soundtrack-player";
import { useGameStore } from "@/presentation/stores/game-store";

type AuthMode = "login" | "signup" | "forgot";

const submitGuard = createClientSubmitCooldown(500, 1200);

export function LoginScreen() {
  const signIn = useGameStore((s) => s.signIn);
  const signUp = useGameStore((s) => s.signUp);
  const requestPasswordReset = useGameStore((s) => s.requestPasswordReset);
  const enterAsGuest = useGameStore((s) => s.enterAsGuest);
  const supabaseEnabled = useGameStore((s) => s.supabaseEnabled);
  const loading = useGameStore((s) => s.loading);

  const [mode, setMode] = useState<AuthMode>("login");
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [confirm, setConfirm] = useState("");
  const [showPass, setShowPass] = useState(false);
  const [trap, setTrap] = useState("");
  const [localError, setLocalError] = useState<string | null>(null);
  const [localSuccess, setLocalSuccess] = useState<string | null>(null);
  const mountedAtRef = useRef<number>(Date.now());
  const lastSubmitAtRef = useRef<number>(0);

  function switchMode(next: AuthMode) {
    setMode(next);
    setLocalError(null);
    setLocalSuccess(null);
  }

  useEffect(() => {
    void soundtrackPlayer.loadTracks();
  }, []);

  const policyOk = mode !== "signup" || isPasswordHintValid(password);
  const matches = mode !== "signup" || (confirm.length > 0 && password === confirm);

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

    const elapsedMs = Math.max(0, Date.now() - mountedAtRef.current);
    const botCheck = { trap, elapsedMs };
    lastSubmitAtRef.current = Date.now();

    if (mode === "login") {
      soundtrackPlayer.unlockFromUserGesture();
      await signIn(email, password, botCheck);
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
      if (!policyOk || !matches) return;
      const ok = await signUp(email, password, botCheck);
      if (ok) {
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
    <div className="relative flex min-h-screen items-center justify-center overflow-hidden bg-[var(--bg-canvas)] p-6">
      <div
        className="pointer-events-none absolute inset-0 bg-cover bg-center"
        style={{ backgroundImage: "url('/assets/backgrounds/hero-stadium.jpg')" }}
      />
      <div className="pointer-events-none absolute inset-0 bg-gradient-to-br from-slate-950/92 via-slate-950/75 to-emerald-950/85" />

      <div className="absolute right-6 top-6 z-20">
        <ThemeSwitcher />
      </div>

      <div className="relative z-10 grid w-full max-w-4xl overflow-hidden rounded-3xl border border-white/15 bg-[var(--bg-surface)]/88 shadow-2xl backdrop-blur-xl md:grid-cols-2">
        {/* Left Showcase */}
        <div className="flex flex-col justify-between border-b border-white/10 p-8 md:border-b-0 md:border-r">
          <div className="space-y-4">
            <div className="inline-flex h-12 w-12 items-center justify-center rounded-2xl bg-[var(--accent-primary)]/20 text-[var(--accent-primary)] ring-1 ring-[var(--accent-primary)]/40">
              <Trophy className="h-6 w-6" />
            </div>
            <div>
              <p className="text-[11px] font-bold uppercase tracking-[0.2em] text-[var(--accent-primary)]">
                Temporada 2027
              </p>
              <h1 className="mt-1 text-4xl font-black tracking-tight text-white">
                Entre em campo.
              </h1>
              <p className="mt-2 text-sm leading-relaxed text-slate-300">
                Monte seu elenco, vença o clássico e levante a taça.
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
              <p className="text-[10px] text-slate-300">Atletas</p>
            </div>
            <div className="rounded-xl border border-white/10 bg-white/5 p-3">
              <p className="text-lg font-black text-amber-400">44</p>
              <p className="text-[10px] text-slate-300">Ligas</p>
            </div>
          </div>
        </div>

        {/* Right Form */}
        <div className="flex flex-col justify-center p-8">
          <div className="mb-5 flex items-center gap-2">
            {mode === "forgot" ? (
              <KeyRound className="h-4 w-4 text-[var(--accent-secondary)]" />
            ) : (
              <Lock className="h-4 w-4 text-[var(--accent-primary)]" />
            )}
            <h2 className="text-lg font-bold text-[var(--text-primary)]">
              {mode === "login"
                ? "Entrar no jogo"
                : mode === "signup"
                  ? "Criar sua conta"
                  : "Recuperar acesso"}
            </h2>
          </div>

          {supabaseEnabled ? (
            <>
              {mode !== "forgot" && (
                <div className="mb-4 grid grid-cols-2 rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-elevated)] p-1 text-xs">
                  <button
                    type="button"
                    onClick={() => switchMode("login")}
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
                    onClick={() => switchMode("signup")}
                    className={`rounded-lg py-1.5 font-bold transition ${
                      mode === "signup"
                        ? "bg-[var(--accent-primary)] text-[var(--accent-contrast)]"
                        : "text-[var(--text-secondary)]"
                    }`}
                  >
                    Cadastrar
                  </button>
                </div>
              )}

              <form onSubmit={(e) => void handleSubmit(e)} className="relative space-y-3">
                <HoneypotField value={trap} onChange={setTrap} name="club_website" />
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
                    placeholder="voce@clube.com"
                    value={email}
                    onChange={(e) => setEmail(e.target.value)}
                    className="mt-1 w-full rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-elevated)] px-3.5 py-2.5 text-sm text-[var(--text-primary)] placeholder:text-[var(--text-secondary)]/60 focus:border-[var(--accent-primary)]"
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
                        placeholder={mode === "signup" ? "Crie uma senha forte" : "••••••••"}
                        value={password}
                        onChange={(e) => setPassword(e.target.value)}
                        className="w-full rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-elevated)] py-2.5 pl-3.5 pr-10 text-sm text-[var(--text-primary)] placeholder:text-[var(--text-secondary)]/60 focus:border-[var(--accent-primary)]"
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
                        placeholder="Repita sua senha"
                        value={confirm}
                        onChange={(e) => setConfirm(e.target.value)}
                        className="mt-1 w-full rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-elevated)] px-3.5 py-2.5 text-sm text-[var(--text-primary)] placeholder:text-[var(--text-secondary)]/60 focus:border-[var(--accent-primary)]"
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
                  className="inline-flex w-full items-center justify-center gap-2 rounded-xl bg-[var(--accent-primary)] py-2.5 text-sm font-bold text-[var(--accent-contrast)] shadow-lg transition hover:opacity-90 disabled:opacity-40"
                >
                  <Cloud className="h-4 w-4" />
                  {loading
                    ? "Aguarde..."
                    : mode === "login"
                      ? "Jogar agora"
                      : mode === "signup"
                        ? "Criar conta e jogar"
                        : "Enviar link de recuperação"}
                </button>

                {mode === "forgot" && (
                  <button
                    type="button"
                    onClick={() => switchMode("login")}
                    className="w-full text-center text-xs font-semibold text-[var(--accent-secondary)] hover:underline"
                  >
                    Voltar para entrar
                  </button>
                )}
              </form>
            </>
          ) : (
            <div className="mb-4 rounded-xl border border-amber-500/30 bg-amber-500/10 p-3 text-xs text-amber-200">
              Acesso online indisponível agora. Entre no modo offline para jogar.
            </div>
          )}

          <div className="my-5 flex items-center gap-3 text-[10px] uppercase tracking-wider text-[var(--text-secondary)]">
            <span className="h-px flex-1 bg-[var(--border-subtle)]" />
            ou
            <span className="h-px flex-1 bg-[var(--border-subtle)]" />
          </div>

          <button
            type="button"
            onClick={() => {
              soundtrackPlayer.unlockFromUserGesture();
              enterAsGuest();
            }}
            className="inline-flex w-full items-center justify-center gap-2 rounded-xl border border-[var(--border-strong)] bg-[var(--bg-elevated)] py-2.5 text-xs font-bold text-[var(--text-primary)] transition hover:border-[var(--accent-secondary)]"
          >
            <User className="h-4 w-4 text-[var(--accent-secondary)]" />
            Jogar offline
          </button>

          <p className="mt-4 flex items-center justify-center gap-1.5 text-[10px] text-[var(--text-secondary)]">
            <Shield className="h-3 w-3 text-[var(--accent-primary)]" />
            Acesso criptografado e conta protegida
          </p>
        </div>
      </div>

      <AppToast />
    </div>
  );
}
