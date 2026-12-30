"use client";

import { CheckCircle2, Circle } from "lucide-react";
import { evaluatePasswordPolicy } from "@/domain/services/password-policy";

interface PasswordRequirementsProps {
  readonly password: string;
}

export function PasswordRequirements({ password }: PasswordRequirementsProps) {
  const evaluation = evaluatePasswordPolicy(password);

  const barColor =
    evaluation.score <= 2
      ? "bg-rose-500"
      : evaluation.score === 3
        ? "bg-amber-400"
        : evaluation.score === 4
          ? "bg-sky-400"
          : "bg-emerald-400";

  const labelColor =
    evaluation.score <= 2
      ? "text-rose-400"
      : evaluation.score === 3
        ? "text-amber-300"
        : evaluation.score === 4
          ? "text-sky-300"
          : "text-emerald-400";

  return (
    <div className="space-y-2.5 rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-elevated)]/70 p-3 text-xs">
      <div className="flex items-center justify-between">
        <span className="text-[11px] font-medium text-[var(--text-secondary)]">
          Força da senha
        </span>
        <span className={`text-[11px] font-bold ${labelColor}`}>
          {password.length === 0 ? "Aguardando" : evaluation.strengthLabel}
        </span>
      </div>

      <div className="grid grid-cols-5 gap-1">
        {[1, 2, 3, 4, 5].map((segment) => (
          <div
            key={segment}
            className={`h-1.5 rounded-full transition-all duration-200 ${
              segment <= evaluation.score ? barColor : "bg-[var(--bg-canvas)]"
            }`}
          />
        ))}
      </div>

      <ul className="space-y-1.5 pt-0.5">
        {evaluation.rules.map((rule) => (
          <li
            key={rule.id}
            className={`flex items-center gap-2 text-[11px] transition-colors ${
              rule.met ? "font-semibold text-emerald-400" : "text-[var(--text-secondary)]"
            }`}
          >
            {rule.met ? (
              <CheckCircle2 className="h-3.5 w-3.5 shrink-0 text-emerald-400" />
            ) : (
              <Circle className="h-3.5 w-3.5 shrink-0 opacity-50" />
            )}
            <span>{rule.label}</span>
          </li>
        ))}
      </ul>
    </div>
  );
}

