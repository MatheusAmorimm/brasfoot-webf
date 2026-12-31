"use client";

import { useEffect, useRef, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { Eye, EyeOff, KeyRound, Trophy } from "lucide-react";
import { validateHoneypot } from "@/domain/services/input-security";
import { isPasswordPolicyValid } from "@/domain/services/password-policy";
import { AppToast } from "@/presentation/components/app-toast";
import { ThemeSwitcher } from "@/presentation/components/theme-switcher";
import { HoneypotField } from "@/presentation/components/ui/honeypot-field";
import { PasswordRequirements } from "@/presentation/components/ui/password-requirements";
import { useGameStore } from "@/presentation/stores/game-store";

export default function ResetPasswordPage() {
  const router = useRouter();
  const initApp = useGameStore((s) => s.initApp);
  const updatePassword = useGameStore((s) => s.updatePassword);
  const loading = useGameStore((s) => s.loading);

  const [password, setPassword] = useState("");
  const [confirm, setConfirm] = useState("");
  const [showPass, setShowPass] = useState(false);
  const [trap, setTrap] = useState("");
  const mountedAtRef = useRef<number>(Date.now());

  useEffect(() => {
    void initApp();
  }, [initApp]);

  const policyOk = isPasswordPolicyValid(password);
  const matches = confirm.length > 0 && password === confirm;

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    if (!policyOk || !matches) return;
    if (!validateHoneypot(trap, mountedAtRef.current, Date.now(), 600).ok) return;
    const ok = await updatePassword(password);
    if (ok) router.push("/");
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
            <p className="text-xs text-[var(--text-secondary)]">Proteja sua conta para voltar ao jogo.</p>
          </div>
        </div>

        <form onSubmit={(e) => void handleSubmit(e)} className="relative space-y-4">
          <HoneypotField value={trap} onChange={setTrap} name="reset_website" />
          <div>
            <label className="text-xs font-semibold text-[var(--text-secondary)]">Senha nova</label>
            <div className="relative mt-1">
              <input
                type={showPass ? "text" : "password"}
                required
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
            <label className="text-xs font-semibold text-[var(--text-secondary)]">Confirmar senha</label>
            <input
              type={showPass ? "text" : "password"}
              required
              value={confirm}
              onChange={(e) => setConfirm(e.target.value)}
              placeholder="Repita sua senha"
              className="mt-1 w-full rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-elevated)] px-3.5 py-2.5 text-sm focus:border-[var(--accent-primary)]"
            />
            {confirm.length > 0 && !matches && (
              <p className="mt-1 text-[11px] font-medium text-rose-400">As senhas não coincidem.</p>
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

        <Link
          href="/"
          className="block text-center text-xs font-semibold text-[var(--accent-secondary)] hover:underline"
        >
          Voltar para o login
        </Link>
      </div>

      <AppToast />
    </div>
  );
}

