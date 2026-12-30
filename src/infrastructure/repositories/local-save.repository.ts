import { z } from "zod";
import type { GameSave, TransferOverride } from "@/domain/entities/save";
import type {
  SaveRepository,
  TransferOverrideRepository,
} from "@/domain/repositories/interfaces";

const DB_NAME = "brasfoot-web-db";
const STORE_SAVES = "saves";
const OVERRIDES_KEY = "brasfoot-web:transfer-overrides:v1";

const saveEnvelopeSchema = z.object({
  id: z.string().uuid(),
  name: z.string(),
  gameMode: z.enum(["classic", "realistic"]),
  currentDate: z.string(),
}).passthrough();

const memorySaves = new Map<string, GameSave>();
const memoryRaw = new Map<string, string>();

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

export class LocalStorageSaveRepository implements SaveRepository {
  public async listSaves(): Promise<readonly GameSave[]> {
    if (!hasIndexedDb()) return [...memorySaves.values()];
    const db = await openDb();
    return new Promise((resolve, reject) => {
      const tx = db.transaction(STORE_SAVES, "readonly");
      const req = tx.objectStore(STORE_SAVES).getAll();
      req.onsuccess = () => {
        const list = Array.isArray(req.result) ? req.result : [];
        resolve(
          list
            .filter((item) => saveEnvelopeSchema.safeParse(item).success)
            .map((item) => item as GameSave),
        );
      };
      req.onerror = () => reject(req.error ?? new Error("Falha ao listar saves locais"));
    });
  }

  public async getSave(saveId: string): Promise<GameSave | null> {
    if (!hasIndexedDb()) return memorySaves.get(saveId) ?? null;
    const db = await openDb();
    return new Promise((resolve, reject) => {
      const tx = db.transaction(STORE_SAVES, "readonly");
      const req = tx.objectStore(STORE_SAVES).get(saveId);
      req.onsuccess = () => resolve((req.result as GameSave | undefined) ?? null);
      req.onerror = () => reject(req.error ?? new Error("Falha ao ler save local"));
    });
  }

  public async save(gameSave: GameSave): Promise<void> {
    if (!hasIndexedDb()) {
      memorySaves.set(gameSave.id, gameSave);
      return;
    }
    const db = await openDb();
    return new Promise((resolve, reject) => {
      const tx = db.transaction(STORE_SAVES, "readwrite");
      const req = tx.objectStore(STORE_SAVES).put(gameSave);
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

function readLocal(key: string): string | null {
  if (typeof window !== "undefined" && window.localStorage) {
    return window.localStorage.getItem(key);
  }
  return memoryRaw.get(key) ?? null;
}

function writeLocal(key: string, value: string): void {
  if (typeof window !== "undefined" && window.localStorage) {
    window.localStorage.setItem(key, value);
    return;
  }
  memoryRaw.set(key, value);
}

export class LocalTransferOverrideRepository implements TransferOverrideRepository {
  public async listOverrides(): Promise<readonly TransferOverride[]> {
    const raw = readLocal(OVERRIDES_KEY);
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
    writeLocal(OVERRIDES_KEY, JSON.stringify(current));
  }

  public async removeOverride(overrideId: string): Promise<void> {
    const filtered = (await this.listOverrides()).filter((o) => o.id !== overrideId);
    writeLocal(OVERRIDES_KEY, JSON.stringify(filtered));
  }
}
