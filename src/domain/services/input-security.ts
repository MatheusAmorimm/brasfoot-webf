import { z } from "zod";
import { isBlockedName } from "@/domain/services/content-moderation";

const CONTROL_CHARS_RE = /[\u0000-\u001F\u007F]/g;
const HTML_TAG_RE = /<[^>]*>/g;

/**
 * Defense-in-depth detector for classic SQL injection signatures.
 * Preserves legitimate player/club names such as "São Paulo", "O'Connor", and "Juventus-SP".
 */
const SQL_INJECTION_PATTERNS: readonly RegExp[] = [
  /(\bunion\s+(all\s+)?select\b)/i,
  /(\bselect\b[\s\S]{0,40}\bfrom\b)/i,
  /(;\s*(drop|delete|update|insert|alter|truncate|create|exec|execute)\b)/i,
  /(--|\/\*|\*\/)/,
  /(\b(or|and)\b\s+(['"]?\w+['"]?)\s*=\s*\3)/i,
  /(\b(information_schema|sysobjects|syscolumns|pg_catalog|pg_sleep|xp_cmdshell|waitfor\s+delay|benchmark\s*\()\b)/i,
  /(\binto\s+outfile\b|\bload_file\s*\()/i,
];

export function sanitizeTextInput(value: string, maxLength = 120): string {
  return value
    .replace(CONTROL_CHARS_RE, "")
    .replace(HTML_TAG_RE, "")
    .trim()
    .slice(0, maxLength);
}

export function hasSqlInjectionPattern(value: string): boolean {
  if (!value) return false;
  return SQL_INJECTION_PATTERNS.some((re) => re.test(value));
}

export interface HoneypotCheckResult {
  readonly ok: boolean;
  readonly reason?: "honeypot_filled" | "too_fast";
}

export function validateHoneypot(
  trapValue: string,
  mountedAtMs: number,
  submittedAtMs: number = Date.now(),
  minElapsedMs = 800,
): HoneypotCheckResult {
  if (trapValue.trim().length > 0) {
    return { ok: false, reason: "honeypot_filled" };
  }
  if (
    !Number.isFinite(mountedAtMs) ||
    !Number.isFinite(submittedAtMs) ||
    submittedAtMs - mountedAtMs < minElapsedMs
  ) {
    return { ok: false, reason: "too_fast" };
  }
  return { ok: true };
}

export const safeEmailSchema = z
  .string()
  .trim()
  .min(5, "E-mail inválido.")
  .max(160, "E-mail inválido.")
  .email("E-mail inválido.")
  .refine((v) => !hasSqlInjectionPattern(v), "Entrada inválida.");

export const safeSearchQuerySchema = z
  .string()
  .max(80, "Busca muito longa.")
  .transform((v) => sanitizeTextInput(v, 80))
  .refine((v) => !hasSqlInjectionPattern(v), "Consulta contém padrão não permitido.");

export const safeEntityNameSchema = z
  .string()
  .min(1, "Nome obrigatório.")
  .max(80, "Nome muito longo.")
  .transform((v) => sanitizeTextInput(v, 80))
  .refine((v) => v.length >= 1, "Nome obrigatório.")
  .refine((v) => !hasSqlInjectionPattern(v), "Nome contém caracteres não permitidos.")
  .refine((v) => !isBlockedName(v), "Nome contém termo não permitido.");

export const honeypotPayloadSchema = z.object({
  trap: z.string().max(200).default(""),
  elapsedMs: z.number().finite().min(0).max(86_400_000).default(0),
});

