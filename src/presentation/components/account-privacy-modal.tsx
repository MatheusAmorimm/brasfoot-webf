"use client";

import { useEffect, useRef, useState } from "react";
import { Download, Shield, Trash2, X } from "lucide-react";
import { HoneypotField } from "@/presentation/components/ui/honeypot-field";
import { exportMyAccountDataApi } from "@/presentation/lib/backend-api-client";
import { useGameStore } from "@/presentation/stores/game-store";

interface AccountPrivacyModalProps {
  readonly open: boolean;
  readonly onClose: () => void;
}

export function AccountPrivacyModal({ open, onClose }: AccountPrivacyModalProps) {
  const deleteAccount = useGameStore((s) => s.deleteAccount);
  const showToast = useGameStore((s) => s.showToast);
  const loading = useGameStore((s) => s.loading);

  const [exporting, setExporting] = useState(false);
  const [confirmText, setConfirmText] = useState("");
  const [trap, setTrap] = useState("");
  const [localError, setLocalError] = useState<string | null>(null);
  const mountedAtRef = useRef<number>(Date.now());

  useEffect(() => {
    if (open) {
      mountedAtRef.current = Date.now();
      setConfirmText("");
      setTrap("");
      setLocalError(null);
    }
  }, [open]);

  if (!open) return null;

  const canDelete = confirmText.trim().toUpperCase() === "EXCLUIR";

  function resetAndClose() {
    setConfirmText("");
    setTrap("");
    setLocalError(null);
    onClose();
  }

  async function handleExport() {
    setLocalError(null);
    setExporting(true);
    try {
      const res = await exportMyAccountDataApi();
      if (!res.ok) {
        setLocalError(res.error);
        return;
      }
      const blob = new Blob([res.jsonText], { type: "application/json;charset=utf-8" });
      const url = URL.createObjectURL(blob);
      const a = document.createElement("a");
      a.href = url;
      a.download = "brasfoot-web-dados-lgpd.json";
      a.click();
      URL.revokeObjectURL(url);
      showToast("Seus dados foram exportados com sucesso.");
    } catch {
      setLocalError("Não foi possível exportar seus dados agora.");
    } finally {
      setExporting(false);
    }
  }

  async function handleDelete(e: React.FormEvent) {
    e.preventDefault();
    setLocalError(null);

    if (trap.trim().length > 0) {
      setLocalError("Não foi possível validar sua solicitação. Tente novamente.");
      return;
    }
    if (!canDelete) {
      setLocalError("Digite EXCLUIR para confirmar a exclusão permanente da conta.");
      return;
    }

    const res = await deleteAccount({
      trap,
      elapsedMs: Math.min(86_400_000, Math.max(0, Date.now() - mountedAtRef.current)),
    });
    if (!res.ok) {
      setLocalError(res.error ?? "Não foi possível excluir sua conta agora.");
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
              <Shield className="h-4 w-4" />
            </div>
            <div>
              <h2 className="text-base font-black text-[var(--text-primary)]">
                Privacidade &amp; LGPD
              </h2>
              <p className="text-[11px] text-[var(--text-secondary)]">
                Gerencie seus direitos de exportação e exclusão (Art. 18 da LGPD).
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

        <div className="space-y-2 rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-elevated)]/60 p-4 text-xs">
          <p className="font-bold text-[var(--text-primary)]">Portabilidade de dados</p>
          <p className="text-[var(--text-secondary)]">
            Baixe uma cópia em JSON com seu perfil, preferências, conquistas e resumo das
            suas carreiras armazenadas na nuvem.
          </p>
          <button
            type="button"
            disabled={exporting}
            onClick={() => void handleExport()}
            className="mt-1 inline-flex w-full items-center justify-center gap-2 rounded-xl border border-[var(--accent-primary)]/40 bg-[var(--accent-primary)]/15 px-4 py-2 font-bold text-[var(--accent-primary)] transition hover:bg-[var(--accent-primary)]/25 disabled:opacity-50"
          >
            <Download className="h-3.5 w-3.5" />
            {exporting ? "Preparando arquivo..." : "Exportar meus dados (JSON)"}
          </button>
        </div>

        <form
          onSubmit={(e) => void handleDelete(e)}
          className="space-y-3 rounded-xl border border-rose-500/35 bg-rose-500/10 p-4 text-xs"
        >
          <HoneypotField value={trap} onChange={setTrap} name="privacy_website" />
          <div>
            <p className="font-bold text-rose-300">Excluir minha conta permanentemente</p>
            <p className="mt-1 text-[11px] text-rose-200/80">
              Esta ação apaga sua conta de acesso, perfil e todas as carreiras na nuvem de
              forma irreversível. Digite <strong>EXCLUIR</strong> para confirmar.
            </p>
          </div>
          <input
            type="text"
            value={confirmText}
            onChange={(e) => setConfirmText(e.target.value)}
            placeholder="Digite EXCLUIR"
            autoComplete="off"
            className="w-full rounded-xl border border-rose-500/40 bg-[var(--bg-surface)] px-3.5 py-2 text-sm text-[var(--text-primary)] focus:border-rose-400"
          />
          <div className="flex items-center justify-end gap-2">
            <button
              type="button"
              onClick={resetAndClose}
              className="rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-surface)] px-4 py-2 font-bold text-[var(--text-secondary)] hover:text-[var(--text-primary)]"
            >
              Cancelar
            </button>
            <button
              type="submit"
              disabled={!canDelete || loading}
              className="inline-flex items-center gap-1.5 rounded-xl bg-rose-600 px-4 py-2 font-bold text-white transition hover:bg-rose-500 disabled:opacity-40"
            >
              <Trash2 className="h-3.5 w-3.5" />
              {loading ? "Excluindo..." : "Excluir conta"}
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}

