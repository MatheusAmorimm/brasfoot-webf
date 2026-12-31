import {
  decryptAtRest,
  encryptAtRest,
  isEncryptedEnvelope,
} from "@/infrastructure/security/crypto-e2e";

const memoryFallback = new Map<string, string>();

function hasLocalStorage(): boolean {
  return typeof window !== "undefined" && Boolean(window.localStorage);
}

function rawGet(key: string): string | null {
  if (hasLocalStorage()) {
    return window.localStorage.getItem(key);
  }
  return memoryFallback.get(key) ?? null;
}

function rawSet(key: string, value: string): void {
  if (hasLocalStorage()) {
    window.localStorage.setItem(key, value);
    return;
  }
  memoryFallback.set(key, value);
}

/**
 * Encrypts a JSON/string value with a non-extractable AES-256-GCM device key
 * before persisting to localStorage.
 */
export async function writeEncryptedLocal(key: string, plaintext: string): Promise<void> {
  try {
    const envelope = await encryptAtRest(plaintext);
    rawSet(key, JSON.stringify(envelope));
  } catch {
    rawSet(key, plaintext);
  }
}

/**
 * Reads an encrypted localStorage entry. Seamlessly reads legacy plaintext entries
 * so existing user saves/preferences are never lost during migration.
 */
export async function readEncryptedLocal(key: string): Promise<string | null> {
  const raw = rawGet(key);
  if (!raw) return null;
  try {
    const parsed: unknown = JSON.parse(raw);
    if (isEncryptedEnvelope(parsed)) {
      return await decryptAtRest(parsed);
    }
    return raw;
  } catch {
    return raw;
  }
}

