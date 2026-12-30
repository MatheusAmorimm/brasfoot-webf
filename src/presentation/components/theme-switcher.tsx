"use client";

import { useGameStore } from "@/presentation/stores/game-store";
import { THEME_OPTIONS } from "@/presentation/lib/format";

export function ThemeSwitcher() {
  const theme = useGameStore((s) => s.theme);
  const setTheme = useGameStore((s) => s.setTheme);

  return (
    <div
      role="group"
      aria-label="Selecionar tema"
      className="inline-flex items-center rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-elevated)] p-0.5 text-xs"
    >
      {THEME_OPTIONS.map((opt) => (
        <button
          key={opt.id}
          type="button"
          onClick={() => setTheme(opt.id)}
          className={`rounded-md px-2.5 py-1 font-medium transition ${
            theme === opt.id
              ? "bg-[var(--accent-primary)] text-slate-950"
              : "text-[var(--text-secondary)] hover:text-[var(--text-primary)]"
          }`}
        >
          {opt.label}
        </button>
      ))}
    </div>
  );
}

