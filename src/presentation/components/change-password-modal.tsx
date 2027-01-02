"use client";

import { useEffect, useRef, useState } from "react";
import { Eye, EyeOff, KeyRound, Lock, X } from "lucide-react";
import { HoneypotField } from "@/presentation/components/ui/honeypot-field";
import { PasswordRequirements } from "@/presentation/components/ui/password-requirements";
import { isPasswordHintValid } from "@/presentation/lib/ui-validation";
import { useGameStore } from "@/presentation/stores/game-store";

interface ChangePasswordModalProps {
  readonly open: boolean;
  readonly onClose: () => void;
}

export function ChangePasswordModal({ open, onClose }: ChangePasswordModalProps) {
  const changePassword = useGameStore((s) => s.changePassword);
  const loading = useGameStore((s) => s.loading);

  const [currentPassword, setCurrentPassword] = useState("");
  const [newPassword, setNewPassword] = useState("");
  const [confirmPassword, setConfirmPassword] = useState("");
  const [showCurrent, setShowCurrent] = useState(false);
  const [showNew, setShowNew] = useState(false);
  const [trap, setTrap] = useState("");
  const [localError, setLocalError] = useState<string | null>(null);
  const mountedAtRef = useRef<number>(Date.now());

  useEffect(() => {
    if (open) {
      mountedAtRef.current = Date.now();
      setTrap("");
    }
  }, [open]);

  if (!open) return null;

  const policyOk = isPasswordHintValid(newPassword);
  const matches = confirmPassword.length > 0 && newPassword === confirmPassword;
  const sameAsCurrent =
    currentPassword.length > 0 &&
    newPassword.length > 0 &&
    currentPassword === newPassword;

  function resetAndClose() {
    setCurrentPassword("");
    setNewPassword("");
    setConfirmPassword("");
    setShowCurrent(false);
    setShowNew(false);
    setTrap("");
    setLocalError(null);
    onClose();
  }

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    setLocalError(null);

    if (trap.trim().length > 0) {
      setLocalError("Não foi possível validar sua solicitação. Tente novamente.");
      return;
    }

    if (!currentPassword) {
      setLocalError("Informe sua senha atual.");
      return;
    }
    if (!policyOk) {
      setLocalError("Sua nova senha ainda não atende a todos os requisitos de segurança.");
      return;
    }
    if (sameAsCurrent) {
      setLocalError("A nova senha precisa ser diferente da senha atual.");
      return;
    }
    if (!matches) {
      setLocalError("As senhas não coincidem.");
      return;
    }

    const res = await changePassword(currentPassword, newPassword, {
      trap,
      elapsedMs: Math.min(86_400_000, Math.max(0, Date.now() - mountedAtRef.current)),
    });
    if (!res.ok) {
      setLocalError(res.error ?? "Não foi possível alterar a senha agora.");
      return;
    }
    resetAndClose();
  }

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/75 p-4 backdrop-blur-sm">
      <div className="w-full max-w-md space-y-4 rounded-2xl border border-[var(--border-subtle)] bg-[var(--bg-surface)] p-6 shadow-2xl">
        <div className="flex items-start justify-between gap-3">
          <div className="flex items-center gap-2.5">
            <div className="flex h-9 w-9 items-center justify-center rounded-xl bg-[var(--accent-primary)]/15 text-[var(--accent-primary)]">
              <KeyRound className="h-4 w-4" />
            </div>
            <div>
              <h2 className="text-base font-black text-[var(--text-primary)]">Alterar senha</h2>
              <p className="text-[11px] text-[var(--text-secondary)]">
                Confirme sua senha atual para definir uma nova senha forte.
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={resetAndClose}
            aria-label="Fechar"
            className="rounded-lg p-1 text-[var(--text-secondary)] hover:bg-[var(--bg-elevated)] hover:text-[var(--text-primary)]"
          >
            <X className="h-5 w-5" />
          </button>
        </div>

        {localError && (
          <p className="rounded-lg border border-rose-500/40 bg-rose-500/15 px-3 py-2 text-xs text-rose-200">
            {localError}
          </p>
        )}

        <form onSubmit={(e) => void handleSubmit(e)} className="space-y-3">
          <HoneypotField value={trap} onChange={setTrap} name="password_website" />
          <div>
            <label className="text-xs font-medium text-[var(--text-secondary)]">Senha atual</label>
            <div className="relative mt-1">
              <input
                type={showCurrent ? "text" : "password"}
                required
                autoComplete="current-password"
                value={currentPassword}
                onChange={(e) => setCurrentPassword(e.target.value)}
                placeholder="Digite sua senha atual"
                className="w-full rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-elevated)] py-2.5 pl-3.5 pr-10 text-sm text-[var(--text-primary)] focus:border-[var(--accent-primary)]"
              />
              <button
                type="button"
                onClick={() => setShowCurrent((v) => !v)}
                aria-label="Mostrar ou ocultar senha atual"
                className="absolute right-3 top-2.5 text-[var(--text-secondary)] hover:text-[var(--text-primary)]"
              >
                {showCurrent ? <EyeOff className="h-4 w-4" /> : <Eye className="h-4 w-4" />}
              </button>
            </div>
          </div>

          <div>
            <label className="text-xs font-medium text-[var(--text-secondary)]">Nova senha</label>
            <div className="relative mt-1">
              <input
                type={showNew ? "text" : "password"}
                required
                autoComplete="new-password"
                value={newPassword}
                onChange={(e) => setNewPassword(e.target.value)}
                placeholder="Crie uma senha forte"
                className="w-full rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-elevated)] py-2.5 pl-3.5 pr-10 text-sm text-[var(--text-primary)] focus:border-[var(--accent-primary)]"
              />
              <button
                type="button"
                onClick={() => setShowNew((v) => !v)}
                aria-label="Mostrar ou ocultar nova senha"
                className="absolute right-3 top-2.5 text-[var(--text-secondary)] hover:text-[var(--text-primary)]"
              >
                {showNew ? <EyeOff className="h-4 w-4" /> : <Eye className="h-4 w-4" />}
              </button>
            </div>
            {sameAsCurrent && (
              <p className="mt-1 text-[11px] font-medium text-rose-400">
                A nova senha precisa ser diferente da senha atual.
              </p>
            )}
          </div>

          <PasswordRequirements password={newPassword} />

          <div>
            <label className="text-xs font-medium text-[var(--text-secondary)]">
              Confirmar nova senha
            </label>
            <input
              type={showNew ? "text" : "password"}
              required
              autoComplete="new-password"
              value={confirmPassword}
              onChange={(e) => setConfirmPassword(e.target.value)}
              placeholder="Repita a nova senha"
              className="mt-1 w-full rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-elevated)] px-3.5 py-2.5 text-sm text-[var(--text-primary)] focus:border-[var(--accent-primary)]"
            />
            {confirmPassword.length > 0 && !matches && (
              <p className="mt-1 text-[11px] font-medium text-rose-400">
                As senhas não coincidem.
              </p>
            )}
          </div>

          <div className="flex items-center justify-end gap-2 pt-2">
            <button
              type="button"
              onClick={resetAndClose}
              className="rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-elevated)] px-4 py-2 text-xs font-bold text-[var(--text-secondary)] hover:text-[var(--text-primary)]"
            >
              Cancelar
            </button>
            <button
              type="submit"
              disabled={loading || !currentPassword || !policyOk || !matches || sameAsCurrent}
              className="inline-flex items-center gap-1.5 rounded-xl bg-[var(--accent-primary)] px-4 py-2 text-xs font-bold text-[var(--accent-contrast)] transition hover:opacity-90 disabled:opacity-40"
            >
              <Lock className="h-3.5 w-3.5" />
              {loading ? "Salvando..." : "Atualizar senha"}
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}

