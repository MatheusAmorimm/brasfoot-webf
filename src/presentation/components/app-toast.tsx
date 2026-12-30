"use client";

import { useEffect } from "react";
import { AlertCircle, CheckCircle2, X } from "lucide-react";
import { useGameStore } from "@/presentation/stores/game-store";

export function AppToast() {
  const error = useGameStore((s) => s.error);
  const toast = useGameStore((s) => s.toast);
  const clearMessages = useGameStore((s) => s.clearMessages);

  useEffect(() => {
    if (!toast && !error) return;
    const timer = setTimeout(clearMessages, 5000);
    return () => clearTimeout(timer);
  }, [toast, error, clearMessages]);

  if (!toast && !error) return null;

  return (
    <div className="fixed bottom-4 right-4 z-[60] max-w-sm">
      <div
        className={`flex items-start gap-2.5 rounded-xl border px-4 py-3 text-sm shadow-2xl ${
          error
            ? "border-rose-500/40 bg-rose-950/95 text-rose-100"
            : "border-emerald-500/40 bg-emerald-950/95 text-emerald-100"
        }`}
      >
        {error ? (
          <AlertCircle className="mt-0.5 h-4 w-4 shrink-0 text-rose-400" />
        ) : (
          <CheckCircle2 className="mt-0.5 h-4 w-4 shrink-0 text-emerald-400" />
        )}
        <p className="flex-1 text-xs leading-relaxed">{error ?? toast}</p>
        <button type="button" onClick={clearMessages} aria-label="Fechar aviso">
          <X className="h-4 w-4 opacity-70 hover:opacity-100" />
        </button>
      </div>
    </div>
  );
}

