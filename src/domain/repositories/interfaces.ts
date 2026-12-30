import type { GameSave, TransferOverride } from "@/domain/entities/save";

export interface SaveRepository {
  listSaves(): Promise<readonly GameSave[]>;
  getSave(saveId: string): Promise<GameSave | null>;
  save(gameSave: GameSave): Promise<void>;
  deleteSave(saveId: string): Promise<void>;
}

export interface TransferOverrideRepository {
  listOverrides(): Promise<readonly TransferOverride[]>;
  addOverride(override: TransferOverride): Promise<void>;
  removeOverride(overrideId: string): Promise<void>;
}

