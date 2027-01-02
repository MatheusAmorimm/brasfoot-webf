import zlib from "node:zlib";
import type { SupabaseClient } from "@supabase/supabase-js";
import {
  extractSaveSummary,
  type SaveSummaryDto,
} from "@/application/dtos/save-summary.dto";
import type { GameSave } from "@/domain/entities/save";
import type { SaveRepository } from "@/domain/repositories/interfaces";

export interface CompressedWorldEnvelope {
  readonly __gz: "v1";
  readonly summary: SaveSummaryDto;
  readonly data: string;
}

const MAX_DECOMPRESSED_WORLD_BYTES = 80 * 1024 * 1024;

interface SaveRow {
  id: string;
  user_id: string;
  name: string;
  game_mode: "classic" | "realistic";
  game_date: string;
  user_club_id: string | null;
  board_confidence: number;
  active_country_codes: string[];
  rng_state: number;
  snapshot_version: number;
  world_state: GameSave["world"] | CompressedWorldEnvelope | null;
}

interface SaveSummaryRow {
  id: string;
  summary: SaveSummaryDto | null;
}

function isCompressedWorldEnvelope(raw: unknown): raw is CompressedWorldEnvelope {
  if (!raw || typeof raw !== "object") return false;
  const candidate = raw as Record<string, unknown>;
  return candidate.__gz === "v1" && typeof candidate.data === "string";
}

export function compressWorldState(save: GameSave): CompressedWorldEnvelope {
  const jsonBuf = Buffer.from(JSON.stringify(save.world), "utf8");
  const compressed = zlib.gzipSync(jsonBuf, { level: 6 });
  return {
    __gz: "v1",
    summary: extractSaveSummary(save),
    data: compressed.toString("base64"),
  };
}

export function decompressWorldState(raw: unknown): GameSave["world"] | null {
  if (!raw || typeof raw !== "object") return null;
  if (isCompressedWorldEnvelope(raw)) {
    const compressedBuf = Buffer.from(raw.data, "base64");
    const jsonBuf = zlib.gunzipSync(compressedBuf, {
      maxOutputLength: MAX_DECOMPRESSED_WORLD_BYTES,
    });
    return JSON.parse(jsonBuf.toString("utf8")) as GameSave["world"];
  }
  return raw as GameSave["world"];
}

function rowToSave(row: SaveRow): GameSave | null {
  const world = decompressWorldState(row.world_state);
  if (!world) return null;
  return {
    id: row.id,
    name: row.name,
    managerName: world.clubs.find((c) => c.id === row.user_club_id)?.coachName,
    gameMode: row.game_mode,
    currentDate: row.game_date,
    userClubId: row.user_club_id,
    boardConfidence: row.board_confidence,
    activeCountryCodes: row.active_country_codes,
    rngState: Number(row.rng_state),
    snapshotVersion: row.snapshot_version,
    world,
  };
}

export class SupabaseSaveRepository implements SaveRepository {
  constructor(private readonly client: SupabaseClient) {}

  private async requireUserId(): Promise<string> {
    const { data, error } = await this.client.auth.getUser();
    if (error || !data.user) {
      throw new Error("Usuário não autenticado para salvar na nuvem.");
    }
    return data.user.id;
  }

  public async listSaveSummaries(knownUserId?: string): Promise<readonly SaveSummaryDto[]> {
    const userId = knownUserId ?? (await this.requireUserId());
    const { data, error } = await this.client
      .from("saves")
      .select("id,summary:world_state->summary")
      .eq("user_id", userId)
      .order("updated_at", { ascending: false });
    if (error) throw new Error(error.message);

    const rows = (data ?? []) as unknown as SaveSummaryRow[];
    const summaries: SaveSummaryDto[] = [];
    for (const row of rows) {
      if (row.summary && typeof row.summary === "object" && typeof row.summary.id === "string") {
        summaries.push(row.summary);
      } else {
        // Legacy uncompressed row fallback: fetch single save and compute summary on the fly
        const full = await this.getSave(row.id);
        if (full) summaries.push(extractSaveSummary(full));
      }
    }
    return summaries;
  }

  public async listSaves(): Promise<readonly GameSave[]> {
    const userId = await this.requireUserId();
    const { data, error } = await this.client
      .from("saves")
      .select(
        "id,user_id,name,game_mode,game_date,user_club_id,board_confidence,active_country_codes,rng_state,snapshot_version,world_state",
      )
      .eq("user_id", userId)
      .order("updated_at", { ascending: false });
    if (error) throw new Error(error.message);
    return (data as SaveRow[])
      .map(rowToSave)
      .filter((s): s is GameSave => s !== null);
  }

  public async getSave(saveId: string): Promise<GameSave | null> {
    const userId = await this.requireUserId();
    const { data, error } = await this.client
      .from("saves")
      .select(
        "id,user_id,name,game_mode,game_date,user_club_id,board_confidence,active_country_codes,rng_state,snapshot_version,world_state",
      )
      .eq("id", saveId)
      .eq("user_id", userId)
      .maybeSingle();
    if (error) throw new Error(error.message);
    return data ? rowToSave(data as SaveRow) : null;
  }

  public async save(gameSave: GameSave, knownUserId?: string): Promise<void> {
    const userId = knownUserId ?? (await this.requireUserId());
    const { error } = await this.client.from("saves").upsert(
      {
        id: gameSave.id,
        user_id: userId,
        name: gameSave.name,
        game_mode: gameSave.gameMode,
        game_date: gameSave.currentDate,
        user_club_id: gameSave.userClubId,
        board_confidence: gameSave.boardConfidence,
        active_country_codes: [...gameSave.activeCountryCodes],
        rng_state: gameSave.rngState,
        snapshot_version: gameSave.snapshotVersion,
        world_state: compressWorldState(gameSave),
        updated_at: new Date().toISOString(),
      },
      { onConflict: "id" },
    );
    if (error) throw new Error(error.message);
  }

  public async deleteSave(saveId: string): Promise<void> {
    const userId = await this.requireUserId();
    const { error } = await this.client
      .from("saves")
      .delete()
      .eq("id", saveId)
      .eq("user_id", userId);
    if (error) throw new Error(error.message);
  }
}
