export type PasswordRuleId =
  | "min_length"
  | "uppercase"
  | "lowercase"
  | "digit"
  | "special";

export interface PasswordRuleCheck {
  readonly id: PasswordRuleId;
  readonly label: string;
  readonly met: boolean;
}

export interface PasswordEvaluation {
  readonly valid: boolean;
  readonly score: number; // 0..5
  readonly strengthLabel: "Fraca" | "Média" | "Forte" | "Excelente";
  readonly rules: readonly PasswordRuleCheck[];
}

// Matches Supabase Auth / GoTrue ASCII symbol set (32 printable punctuation characters).
export const PASSWORD_SYMBOL_REGEX = /[!"#$%&'()*+,\-./:;<=>?@[\\\]^_`{|}~]/;

export function evaluatePasswordPolicy(password: string): PasswordEvaluation {
  const rules: PasswordRuleCheck[] = [
    {
      id: "min_length",
      label: "Mínimo de 8 caracteres",
      met: password.length >= 8,
    },
    {
      id: "uppercase",
      label: "Letra maiúscula (A–Z)",
      met: /[A-Z]/.test(password),
    },
    {
      id: "lowercase",
      label: "Letra minúscula (a–z)",
      met: /[a-z]/.test(password),
    },
    {
      id: "digit",
      label: "Número (0–9)",
      met: /[0-9]/.test(password),
    },
    {
      id: "special",
      label: "Símbolo especial (!@#$%...)",
      met: PASSWORD_SYMBOL_REGEX.test(password),
    },
  ];

  const score = rules.filter((r) => r.met).length;
  const strengthLabel: PasswordEvaluation["strengthLabel"] =
    score <= 2 ? "Fraca" : score === 3 ? "Média" : score === 4 ? "Forte" : "Excelente";

  return {
    valid: score === rules.length,
    score,
    strengthLabel,
    rules,
  };
}

export function isPasswordPolicyValid(password: string): boolean {
  return evaluatePasswordPolicy(password).valid;
}

