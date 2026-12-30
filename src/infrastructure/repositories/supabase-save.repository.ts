import type { SupabaseClient } from "@supabase/supabase-js";
import type { GameSave } from "@/domain/entities/save";
import type { SaveRepository } from "@/domain/repositories/interfaces";

interface SaveRow {
  id: string;
  user_id: string;
  name: string;
  game_mode: "classic" | "realistic";
  current_date: string;
  user_club_id: string | null;
  board_confidence: number;
  active_country_codes: string[];
  rng_state: number;
  snapshot_version: number;
  world_state: GameSave["world"] | null;
}

function rowToSave(row: SaveRow): GameSave | null {
  if (!row.world_state) return null;
  return {
    id: row.id,
    name: row.name,
    gameMode: row.game_mode,
    currentDate: row.current_date,
    userClubId: row.user_club_id,
    boardConfidence: row.board_confidence,
    activeCountryCodes: row.active_country_codes,
    rngState: Number(row.rng_state),
    snapshotVersion: row.snapshot_version,
    world: row.world_state,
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

  public async listSaves(): Promise<readonly GameSave[]> {
    const userId = await this.requireUserId();
    const { data, error } = await this.client
      .from("saves")
      .select(
        "id,user_id,name,game_mode,current_date,user_club_id,board_confidence,active_country_codes,rng_state,snapshot_version,world_state",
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
        "id,user_id,name,game_mode,current_date,user_club_id,board_confidence,active_country_codes,rng_state,snapshot_version,world_state",
      )
      .eq("id", saveId)
      .eq("user_id", userId)
      .maybeSingle();
    if (error) throw new Error(error.message);
    return data ? rowToSave(data as SaveRow) : null;
  }

  public async save(gameSave: GameSave): Promise<void> {
    const userId = await this.requireUserId();
    const { error } = await this.client.from("saves").upsert(
      {
        id: gameSave.id,
        user_id: userId,
        name: gameSave.name,
        game_mode: gameSave.gameMode,
        current_date: gameSave.currentDate,
        user_club_id: gameSave.userClubId,
        board_confidence: gameSave.boardConfidence,
        active_country_codes: [...gameSave.activeCountryCodes],
        rng_state: gameSave.rngState,
        snapshot_version: gameSave.snapshotVersion,
        world_state: gameSave.world,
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

