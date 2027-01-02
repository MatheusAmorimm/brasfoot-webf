/**
 * Purely visual UX feedback helpers for forms.
 * Authoritative validation always runs on the backend API routes.
 */
export interface PasswordHintRule {
  readonly id: string;
  readonly label: string;
  readonly met: boolean;
}

// Matches Supabase Auth / GoTrue ASCII symbol set (32 printable punctuation characters).
const PASSWORD_SYMBOL_REGEX = /[!"#$%&'()*+,\-./:;<=>?@[\\\]^_`{|}~]/;

export function getPasswordVisualHints(password: string): {
  readonly rules: readonly PasswordHintRule[];
  readonly score: number;
  readonly valid: boolean;
  readonly strengthLabel: string;
} {
  const rules: readonly PasswordHintRule[] = [
    { id: "length", label: "Mínimo de 8 caracteres", met: password.length >= 8 },
    { id: "upper", label: "Letra maiúscula (A–Z)", met: /[A-Z]/.test(password) },
    { id: "lower", label: "Letra minúscula (a–z)", met: /[a-z]/.test(password) },
    { id: "digit", label: "Número (0–9)", met: /\d/.test(password) },
    { id: "symbol", label: "Símbolo especial (!@#$%...)", met: PASSWORD_SYMBOL_REGEX.test(password) },
  ];
  const score = rules.filter((r) => r.met).length;
  const strengthLabel =
    score <= 2 ? "Fraca" : score === 3 ? "Média" : score === 4 ? "Boa" : "Forte";
  return { rules, score, valid: score === 5, strengthLabel };
}

export function isPasswordHintValid(password: string): boolean {
  return getPasswordVisualHints(password).valid;
}

export function trimPlainText(value: string, maxLength = 120): string {
  return value.replace(/[\u0000-\u001F\u007F]/g, "").trim().slice(0, maxLength);
}

