"use client";

import { Check } from "lucide-react";

interface CustomCheckboxProps {
  readonly checked: boolean;
  readonly onChange: (checked: boolean) => void;
  readonly label: string;
}

export function CustomCheckbox({
  checked,
  onChange,
  label,
}: CustomCheckboxProps) {
  return (
    <button
      type="button"
      role="checkbox"
      aria-checked={checked}
      onClick={() => onChange(!checked)}
      className="inline-flex items-center gap-2.5 text-left text-xs font-semibold text-[var(--text-primary)]"
    >
      <span
        className={`flex h-5 w-5 shrink-0 items-center justify-center rounded-md border transition ${
          checked
            ? "border-[var(--accent-primary)] bg-[var(--accent-primary)] text-[var(--accent-contrast)]"
            : "border-[var(--border-strong)] bg-[var(--bg-elevated)] text-transparent hover:border-[var(--accent-primary)]"
        }`}
      >
        <Check className="h-3.5 w-3.5 stroke-[3]" />
      </span>
      <span>{label}</span>
    </button>
  );
}

