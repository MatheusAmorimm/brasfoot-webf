import type { SupabaseClient } from "@supabase/supabase-js";
import type { TransferOverride } from "@/domain/entities/save";
import type { TransferOverrideRepository } from "@/domain/repositories/interfaces";

interface OverrideRow {
  id: string;
  user_id: string;
  player_id: string;
  player_name: string;
  from_club_id: string | null;
  to_club_id: string | null;
  override_type: TransferOverride["overrideType"];
  fee: number;
  notes: string | null;
  effective_date: string;
  patch_payload: TransferOverride["patch"] | null;
}

export class SupabaseTransferOverrideRepository implements TransferOverrideRepository {
  constructor(private readonly client: SupabaseClient) {}

  private async requireUserId(): Promise<string> {
    const { data, error } = await this.client.auth.getUser();
    if (error || !data.user) {
      throw new Error("Usuário não autenticado para gerenciar transferências na nuvem.");
    }
    return data.user.id;
  }

  public async listOverrides(): Promise<readonly TransferOverride[]> {
    const userId = await this.requireUserId();
    const { data, error } = await this.client
      .from("catalog_transfer_overrides")
      .select(
        "id,user_id,player_id,player_name,from_club_id,to_club_id,override_type,fee,notes,effective_date,patch_payload",
      )
      .eq("user_id", userId)
      .order("created_at", { ascending: false });
    if (error) throw new Error(error.message);

    return (data as OverrideRow[]).map((r) => ({
      id: r.id,
      playerId: r.player_id,
      playerName: r.player_name,
      fromClubId: r.from_club_id,
      toClubId: r.to_club_id,
      overrideType: r.override_type,
      fee: Number(r.fee),
      notes: r.notes,
      effectiveDate: r.effective_date,
      patch: r.patch_payload ?? undefined,
    }));
  }

  public async addOverride(override: TransferOverride): Promise<void> {
    const userId = await this.requireUserId();
    const { error } = await this.client.from("catalog_transfer_overrides").insert({
      id: override.id,
      user_id: userId,
      player_id: override.playerId,
      player_name: override.playerName,
      from_club_id: override.fromClubId,
      to_club_id: override.toClubId,
      override_type: override.overrideType,
      fee: override.fee,
      notes: override.notes,
      effective_date: override.effectiveDate,
      patch_payload: override.patch ?? {},
    });
    if (error) throw new Error(error.message);
  }

  public async removeOverride(overrideId: string): Promise<void> {
    const userId = await this.requireUserId();
    const { error } = await this.client
      .from("catalog_transfer_overrides")
      .delete()
      .eq("id", overrideId)
      .eq("user_id", userId);
    if (error) throw new Error(error.message);
  }
}

