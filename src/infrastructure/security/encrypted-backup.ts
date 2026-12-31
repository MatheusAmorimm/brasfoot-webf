import { z } from "zod";
import type { GameSave } from "@/domain/entities/save";
import { parseSaveBackup, serializeSaveBackup } from "@/domain/services/save-backup";
import {
  decryptWithPassphrase,
  encryptWithPassphrase,
  type EncryptedEnvelope,
} from "@/infrastructure/security/crypto-e2e";

const EncryptedBackupSchema = z.object({
  format: z.literal("brasfoot-web-save-e2e"),
  version: z.literal(1),
  exportedAt: z.string(),
  envelope: z.object({
    __e2e: z.literal("aes-256-gcm-v1"),
    alg: z.literal("AES-256-GCM"),
    kdf: z.literal("PBKDF2-SHA256"),
    iv: z.string().min(1),
    salt: z.string().min(1),
    ct: z.string().min(1),
  }),
});

export async function serializeEncryptedSaveBackup(
  save: GameSave,
  passphrase: string,
): Promise<string> {
  const plainJson = serializeSaveBackup(save);
  const envelope = await encryptWithPassphrase(plainJson, passphrase);
  return JSON.stringify(
    {
      format: "brasfoot-web-save-e2e",
      version: 1,
      exportedAt: new Date().toISOString(),
      envelope,
    },
    null,
    2,
  );
}

export function isEncryptedBackupJson(rawJson: string): boolean {
  try {
    const parsed: unknown = JSON.parse(rawJson);
    return EncryptedBackupSchema.safeParse(parsed).success;
  } catch {
    return false;
  }
}

export async function parseEncryptedSaveBackup(
  rawJson: string,
  passphrase: string,
): Promise<{ ok: true; save: GameSave } | { ok: false; error: string }> {
  try {
    const parsed: unknown = JSON.parse(rawJson);
    const envelopeCheck = EncryptedBackupSchema.safeParse(parsed);
    if (!envelopeCheck.success) {
      return { ok: false, error: "Arquivo criptografado inválido." };
    }
    const decrypted = await decryptWithPassphrase(
      envelopeCheck.data.envelope as EncryptedEnvelope,
      passphrase,
    );
    return parseSaveBackup(decrypted);
  } catch {
    return {
      ok: false,
      error: "Senha incorreta ou arquivo de backup adulterado.",
    };
  }
}

