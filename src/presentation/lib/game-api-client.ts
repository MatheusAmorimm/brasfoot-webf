import type {
  GameCommand,
  GameCommandResponseDto,
  GameDerivedViewDto,
  LiveMatchSessionDto,
} from "@/application/dtos/game-view.dto";
import type { Achievement } from "@/domain/entities/award";
import type { PlayerAttributes } from "@/domain/entities/player";
import type { GameSave } from "@/domain/entities/save";
import type { Position, TacticalMentality } from "@/domain/types/enums";

export interface GameViewResponseDto {
  readonly view: GameDerivedViewDto;
  readonly unlockedAchievements: readonly Achievement[];
  readonly newlyUnlocked: readonly Achievement[];
}

export type PrepareMatchResponseDto =
  | { readonly kind: "ready"; readonly session: LiveMatchSessionDto }
  | {
      readonly kind: "season_advanced";
      readonly save: GameSave;
      readonly view: GameDerivedViewDto;
    }
  | { readonly kind: "none" };

export interface CommitMatchResponseDto {
  readonly save: GameSave;
  readonly view: GameDerivedViewDto;
  readonly unlockedAchievements: readonly Achievement[];
  readonly newlyUnlocked: readonly Achievement[];
}

const GZIP_THRESHOLD_BYTES = 64 * 1024;

export async function postJsonCompressed(url: string, payload: unknown): Promise<Response> {
  const json = JSON.stringify(payload);
  const encoded = new TextEncoder().encode(json);

  if (encoded.byteLength > GZIP_THRESHOLD_BYTES && typeof CompressionStream !== "undefined") {
    try {
      const stream = new Blob([encoded]).stream().pipeThrough(new CompressionStream("gzip"));
      const compressed = await new Response(stream).arrayBuffer();
      return fetch(url, {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          "Content-Encoding": "gzip",
        },
        body: compressed,
      });
    } catch {
      // Fallback gracefully to plain JSON if browser stream compression fails
    }
  }

  return fetch(url, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: json,
  });
}

export async function fetchGameViewApi(
  save: GameSave,
  unlockedEntries: ReadonlyArray<readonly [string, string]>,
): Promise<GameViewResponseDto> {
  const res = await postJsonCompressed("/api/game/view", { save, unlockedEntries });
  if (!res.ok) {
    throw new Error("Não foi possível carregar os dados da carreira.");
  }
  return (await res.json()) as GameViewResponseDto;
}

export async function sendGameCommandApi(
  save: GameSave,
  command: GameCommand,
  unlockedEntries: ReadonlyArray<readonly [string, string]>,
): Promise<GameCommandResponseDto> {
  const res = await postJsonCompressed("/api/game/command", {
    save,
    command,
    unlockedEntries,
  });
  const json = (await res.json()) as GameCommandResponseDto;
  return json;
}

export async function prepareLiveMatchApi(
  save: GameSave,
): Promise<PrepareMatchResponseDto> {
  const res = await postJsonCompressed("/api/game/match/prepare", { save });
  if (!res.ok) {
    throw new Error("Não foi possível preparar a rodada.");
  }
  return (await res.json()) as PrepareMatchResponseDto;
}

export async function commitLiveMatchApi(
  liveMatch: LiveMatchSessionDto,
  overrideMentality: TacticalMentality | undefined,
  liveSubs: ReadonlyArray<{ readonly playerId: string; readonly minute: number }> | undefined,
  unlockedEntries: ReadonlyArray<readonly [string, string]>,
): Promise<CommitMatchResponseDto> {
  const res = await postJsonCompressed("/api/game/match/commit", {
    liveMatch,
    overrideMentality,
    liveSubs,
    unlockedEntries,
  });
  if (!res.ok) {
    throw new Error("Não foi possível concluir a rodada.");
  }
  return (await res.json()) as CommitMatchResponseDto;
}

export async function previewPlayerOverallApi(
  primaryPosition: Position,
  attributes: PlayerAttributes,
): Promise<number | null> {
  try {
    const res = await fetch("/api/game/player/preview-overall", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ primaryPosition, attributes }),
    });
    if (!res.ok) return null;
    const json = (await res.json()) as { overall?: number };
    return typeof json.overall === "number" ? json.overall : null;
  } catch {
    return null;
  }
}

export async function parseSaveBackupApi(
  rawJson: string,
): Promise<{ ok: true; save: GameSave } | { ok: false; error: string }> {
  const res = await postJsonCompressed("/api/saves/backup/parse", { rawJson });
  const json = (await res.json()) as { save?: GameSave; error?: string };
  if (!res.ok || !json.save) {
    return { ok: false, error: json.error ?? "Backup inválido." };
  }
  return { ok: true, save: json.save };
}

