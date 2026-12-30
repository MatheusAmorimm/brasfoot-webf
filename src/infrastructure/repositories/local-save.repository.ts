import { z } from "zod";
import type { GameSave, TransferOverride } from "@/domain/entities/save";
import type {
  SaveRepository,
  TransferOverrideRepository,
} from "@/domain/repositories/interfaces";

const SAVES_KEY = "brasfoot-web:guest-saves:v1";
const OVERRIDES_KEY = "brasfoot-web:transfer-overrides:v1";

const saveEnvelopeSchema = z.array(
  z.object({
    id: z.string().uuid(),
    name: z.string(),
    gameMode: z.enum(["classic", "realistic"]),
    currentDate: z.string(),
  }).passthrough(),
);

const memoryStore = new Map<string, string>();

function readStorage(key: string): string | null {
  if (typeof window !== "undefined" && window.localStorage) {
    return window.localStorage.getItem(key);
  }
  return memoryStore.get(key) ?? null;
}

function writeStorage(key: string, value: string): void {
  if (typeof window !== "undefined" && window.localStorage) {
    window.localStorage.setItem(key, value);
    return;
  }
  memoryStore.set(key, value);
}

export class LocalStorageSaveRepository implements SaveRepository {
  public async listSaves(): Promise<readonly GameSave[]> {
    const raw = readStorage(SAVES_KEY);
    if (!raw) return [];
    const parsed = saveEnvelopeSchema.safeParse(JSON.parse(raw));
    if (!parsed.success) return [];
    return parsed.data as unknown as GameSave[];
  }

  public async getSave(saveId: string): Promise<GameSave | null> {
    const saves = await this.listSaves();
    return saves.find((s) => s.id === saveId) ?? null;
  }

  public async save(gameSave: GameSave): Promise<void> {
    const current = [...(await this.listSaves())];
    const idx = current.findIndex((s) => s.id === gameSave.id);
    if (idx >= 0) current[idx] = gameSave;
    else current.push(gameSave);
    writeStorage(SAVES_KEY, JSON.stringify(current));
  }

  public async deleteSave(saveId: string): Promise<void> {
    const filtered = (await this.listSaves()).filter((s) => s.id !== saveId);
    writeStorage(SAVES_KEY, JSON.stringify(filtered));
  }
}

export class LocalTransferOverrideRepository implements TransferOverrideRepository {
  public async listOverrides(): Promise<readonly TransferOverride[]> {
    const raw = readStorage(OVERRIDES_KEY);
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
    writeStorage(OVERRIDES_KEY, JSON.stringify(current));
  }

  public async removeOverride(overrideId: string): Promise<void> {
    const filtered = (await this.listOverrides()).filter((o) => o.id !== overrideId);
    writeStorage(OVERRIDES_KEY, JSON.stringify(filtered));
  }
}

