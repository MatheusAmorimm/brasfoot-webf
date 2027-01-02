import { z } from "zod";
import type { GameSave, TransferOverride } from "@/domain/entities/save";
import type {
  SaveRepository,
  TransferOverrideRepository,
} from "@/domain/repositories/interfaces";
import {
  decryptAtRest,
  encryptAtRest,
  isEncryptedEnvelope,
  type EncryptedEnvelope,
} from "@/infrastructure/security/crypto-e2e";
import {
  readEncryptedLocal,
  writeEncryptedLocal,
} from "@/infrastructure/security/secure-storage";

const DB_NAME = "brasfoot-web-db";
const STORE_SAVES = "saves";
const OVERRIDES_KEY = "brasfoot-web:transfer-overrides:v1";

const saveEnvelopeSchema = z
  .object({
    id: z.string().uuid(),
    name: z.string(),
    gameMode: z.enum(["classic", "realistic"]),
    currentDate: z.string(),
  })
  .passthrough();

interface StoredEncryptedSave {
  readonly id: string;
  readonly payload: EncryptedEnvelope;
}

const memorySaves = new Map<string, GameSave>();

function hasIndexedDb(): boolean {
  return typeof window !== "undefined" && typeof window.indexedDB !== "undefined";
}

function openDb(): Promise<IDBDatabase> {
  return new Promise((resolve, reject) => {
    const req = window.indexedDB.open(DB_NAME, 1);
    req.onupgradeneeded = () => {
      const db = req.result;
      if (!db.objectStoreNames.contains(STORE_SAVES)) {
        db.createObjectStore(STORE_SAVES, { keyPath: "id" });
      }
    };
    req.onsuccess = () => resolve(req.result);
    req.onerror = () => reject(req.error ?? new Error("Falha ao abrir IndexedDB"));
  });
}

async function decodeStoredSave(raw: unknown): Promise<GameSave | null> {
  try {
    if (
      raw &&
      typeof raw === "object" &&
      "payload" in raw &&
      isEncryptedEnvelope((raw as StoredEncryptedSave).payload)
    ) {
      const json = await decryptAtRest((raw as StoredEncryptedSave).payload);
      const parsed: unknown = JSON.parse(json);
      return saveEnvelopeSchema.safeParse(parsed).success ? (parsed as GameSave) : null;
    }
    return saveEnvelopeSchema.safeParse(raw).success ? (raw as GameSave) : null;
  } catch {
    return null;
  }
}

export class LocalStorageSaveRepository implements SaveRepository {
  public async listSaves(): Promise<readonly GameSave[]> {
    if (!hasIndexedDb()) return [...memorySaves.values()];
    const db = await openDb();
    const rawList = await new Promise<unknown[]>((resolve, reject) => {
      const tx = db.transaction(STORE_SAVES, "readonly");
      const req = tx.objectStore(STORE_SAVES).getAll();
      req.onsuccess = () => resolve(Array.isArray(req.result) ? req.result : []);
      req.onerror = () => reject(req.error ?? new Error("Falha ao listar saves locais"));
    });
    const decoded = await Promise.all(rawList.map(decodeStoredSave));
    return decoded.filter((s): s is GameSave => s !== null);
  }

  public async getSave(saveId: string): Promise<GameSave | null> {
    if (!hasIndexedDb()) return memorySaves.get(saveId) ?? null;
    const db = await openDb();
    const raw = await new Promise<unknown>((resolve, reject) => {
      const tx = db.transaction(STORE_SAVES, "readonly");
      const req = tx.objectStore(STORE_SAVES).get(saveId);
      req.onsuccess = () => resolve(req.result);
      req.onerror = () => reject(req.error ?? new Error("Falha ao ler save local"));
    });
    return raw ? decodeStoredSave(raw) : null;
  }

  public async save(gameSave: GameSave): Promise<void> {
    if (!hasIndexedDb()) {
      memorySaves.set(gameSave.id, gameSave);
      return;
    }
    const record: StoredEncryptedSave | GameSave =
      typeof globalThis.crypto?.subtle !== "undefined"
        ? { id: gameSave.id, payload: await encryptAtRest(JSON.stringify(gameSave)) }
        : gameSave;
    const db = await openDb();
    return new Promise((resolve, reject) => {
      const tx = db.transaction(STORE_SAVES, "readwrite");
      const req = tx.objectStore(STORE_SAVES).put(record);
      req.onsuccess = () => resolve();
      req.onerror = () => reject(req.error ?? new Error("Falha ao salvar no IndexedDB"));
    });
  }

  public async deleteSave(saveId: string): Promise<void> {
    if (!hasIndexedDb()) {
      memorySaves.delete(saveId);
      return;
    }
    const db = await openDb();
    return new Promise((resolve, reject) => {
      const tx = db.transaction(STORE_SAVES, "readwrite");
      const req = tx.objectStore(STORE_SAVES).delete(saveId);
      req.onsuccess = () => resolve();
      req.onerror = () => reject(req.error ?? new Error("Falha ao excluir save local"));
    });
  }
}

export class LocalTransferOverrideRepository implements TransferOverrideRepository {
  public async listOverrides(): Promise<readonly TransferOverride[]> {
    const raw = await readEncryptedLocal(OVERRIDES_KEY);
    if (!raw) return [];
    try {
      const parsed: unknown = JSON.parse(raw);
      return Array.isArray(parsed) ? (parsed as TransferOverride[]) : [];
    } catch {
      return [];
    }
  }

  public async addOverride(override: TransferOverride): Promise<void> {
    const current = [...(await this.listOverrides()), override];
    await writeEncryptedLocal(OVERRIDES_KEY, JSON.stringify(current));
  }

  public async removeOverride(overrideId: string): Promise<void> {
    const filtered = (await this.listOverrides()).filter((o) => o.id !== overrideId);
    await writeEncryptedLocal(OVERRIDES_KEY, JSON.stringify(filtered));
  }
}
