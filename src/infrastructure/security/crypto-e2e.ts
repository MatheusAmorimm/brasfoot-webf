export interface EncryptedEnvelope {
  readonly __e2e: "aes-256-gcm-v1";
  readonly alg: "AES-256-GCM";
  readonly kdf?: "PBKDF2-SHA256";
  readonly iv: string; // base64
  readonly salt?: string; // base64 (required for PBKDF2)
  readonly ct: string; // base64
}

const PBKDF2_ITERATIONS = 150_000;
const KEYSTORE_DB = "brasfoot-web-keystore";
const KEYSTORE_STORE = "keys";
const DEVICE_KEY_ID = "device-aes-256-gcm-v1";

let cachedMemoryKey: CryptoKey | null = null;

function toBase64(bytes: Uint8Array): string {
  const chunkSize = 0x8000;
  const parts: string[] = [];
  for (let i = 0; i < bytes.length; i += chunkSize) {
    const slice = bytes.subarray(i, i + chunkSize);
    parts.push(String.fromCharCode(...slice));
  }
  return globalThis.btoa(parts.join(""));
}

function fromBase64(b64: string): Uint8Array<ArrayBuffer> {
  const binary = globalThis.atob(b64);
  const buffer = new ArrayBuffer(binary.length);
  const bytes = new Uint8Array(buffer);
  for (let i = 0; i < binary.length; i++) {
    bytes[i] = binary.charCodeAt(i);
  }
  return bytes;
}

function getSubtle(): SubtleCrypto {
  const subtle = globalThis.crypto?.subtle;
  if (!subtle) {
    throw new Error("Web Crypto API indisponível neste ambiente.");
  }
  return subtle;
}

export function isEncryptedEnvelope(value: unknown): value is EncryptedEnvelope {
  if (!value || typeof value !== "object") return false;
  const v = value as Record<string, unknown>;
  return (
    v.__e2e === "aes-256-gcm-v1" &&
    v.alg === "AES-256-GCM" &&
    typeof v.iv === "string" &&
    typeof v.ct === "string"
  );
}

async function deriveKeyFromPassphrase(
  passphrase: string,
  salt: Uint8Array<ArrayBuffer>,
): Promise<CryptoKey> {
  const subtle = getSubtle();
  const encoder = new TextEncoder();
  const baseKey = await subtle.importKey(
    "raw",
    encoder.encode(passphrase),
    "PBKDF2",
    false,
    ["deriveKey"],
  );
  return subtle.deriveKey(
    {
      name: "PBKDF2",
      salt,
      iterations: PBKDF2_ITERATIONS,
      hash: "SHA-256",
    },
    baseKey,
    { name: "AES-GCM", length: 256 },
    false,
    ["encrypt", "decrypt"],
  );
}

export async function encryptWithPassphrase(
  plaintext: string,
  passphrase: string,
): Promise<EncryptedEnvelope> {
  const subtle = getSubtle();
  const saltBuf = new ArrayBuffer(16);
  const salt = new Uint8Array(saltBuf);
  const ivBuf = new ArrayBuffer(12);
  const iv = new Uint8Array(ivBuf);
  globalThis.crypto.getRandomValues(salt);
  globalThis.crypto.getRandomValues(iv);

  const key = await deriveKeyFromPassphrase(passphrase, salt);
  const encoded = new TextEncoder().encode(plaintext);
  const cipher = await subtle.encrypt({ name: "AES-GCM", iv }, key, encoded);

  return {
    __e2e: "aes-256-gcm-v1",
    alg: "AES-256-GCM",
    kdf: "PBKDF2-SHA256",
    iv: toBase64(iv),
    salt: toBase64(salt),
    ct: toBase64(new Uint8Array(cipher)),
  };
}

export async function decryptWithPassphrase(
  envelope: EncryptedEnvelope,
  passphrase: string,
): Promise<string> {
  if (!envelope.salt) {
    throw new Error("Envelope inválido: salt ausente.");
  }
  const subtle = getSubtle();
  const salt = fromBase64(envelope.salt);
  const iv = fromBase64(envelope.iv);
  const ct = fromBase64(envelope.ct);
  const key = await deriveKeyFromPassphrase(passphrase, salt);
  const plain = await subtle.decrypt({ name: "AES-GCM", iv }, key, ct);
  return new TextDecoder().decode(plain);
}

function openKeystoreDb(): Promise<IDBDatabase> {
  return new Promise((resolve, reject) => {
    const req = window.indexedDB.open(KEYSTORE_DB, 1);
    req.onupgradeneeded = () => {
      const db = req.result;
      if (!db.objectStoreNames.contains(KEYSTORE_STORE)) {
        db.createObjectStore(KEYSTORE_STORE);
      }
    };
    req.onsuccess = () => resolve(req.result);
    req.onerror = () => reject(req.error ?? new Error("Falha ao abrir keystore."));
  });
}

async function getOrCreateDeviceKey(): Promise<CryptoKey> {
  if (cachedMemoryKey) return cachedMemoryKey;
  const subtle = getSubtle();

  if (typeof window === "undefined" || typeof window.indexedDB === "undefined") {
    cachedMemoryKey = await subtle.generateKey(
      { name: "AES-GCM", length: 256 },
      false,
      ["encrypt", "decrypt"],
    );
    return cachedMemoryKey;
  }

  const db = await openKeystoreDb();
  const existing = await new Promise<CryptoKey | undefined>((resolve, reject) => {
    const tx = db.transaction(KEYSTORE_STORE, "readonly");
    const req = tx.objectStore(KEYSTORE_STORE).get(DEVICE_KEY_ID);
    req.onsuccess = () => resolve(req.result as CryptoKey | undefined);
    req.onerror = () => reject(req.error ?? new Error("Falha ao ler chave local."));
  });

  if (existing) {
    cachedMemoryKey = existing;
    return existing;
  }

  const created = await subtle.generateKey(
    { name: "AES-GCM", length: 256 },
    false, // non-extractable device-bound key
    ["encrypt", "decrypt"],
  );
  await new Promise<void>((resolve, reject) => {
    const tx = db.transaction(KEYSTORE_STORE, "readwrite");
    const req = tx.objectStore(KEYSTORE_STORE).put(created, DEVICE_KEY_ID);
    req.onsuccess = () => resolve();
    req.onerror = () => reject(req.error ?? new Error("Falha ao gravar chave local."));
  });

  cachedMemoryKey = created;
  return created;
}

export async function encryptAtRest(plaintext: string): Promise<EncryptedEnvelope> {
  const subtle = getSubtle();
  const key = await getOrCreateDeviceKey();
  const ivBuf = new ArrayBuffer(12);
  const iv = new Uint8Array(ivBuf);
  globalThis.crypto.getRandomValues(iv);
  const cipher = await subtle.encrypt(
    { name: "AES-GCM", iv },
    key,
    new TextEncoder().encode(plaintext),
  );
  return {
    __e2e: "aes-256-gcm-v1",
    alg: "AES-256-GCM",
    iv: toBase64(iv),
    ct: toBase64(new Uint8Array(cipher)),
  };
}

export async function decryptAtRest(envelope: EncryptedEnvelope): Promise<string> {
  const subtle = getSubtle();
  const key = await getOrCreateDeviceKey();
  const iv = fromBase64(envelope.iv);
  const ct = fromBase64(envelope.ct);
  const plain = await subtle.decrypt({ name: "AES-GCM", iv }, key, ct);
  return new TextDecoder().decode(plain);
}

