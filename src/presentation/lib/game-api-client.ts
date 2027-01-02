import type {
  ClubTacticsCommand,
  ClubTacticsResultDto,
  GameCommand,
  GameCommandResponseDto,
  GameDerivedViewDto,
  LiveMatchSessionDto,
  LivePenaltyDecisionDto,
  MarketSearchFiltersDto,
  MarketSearchResponseDto,
  ResolveLivePenaltyResponseDto,
} from "@/application/dtos/game-view.dto";
import type { Achievement } from "@/domain/entities/award";
import type { Club, CustomPitchSlot } from "@/domain/entities/club";
import type { Player, PlayerAttributes } from "@/domain/entities/player";
import type { GameSave } from "@/domain/entities/save";
import type {
  AttackFocus,
  MarkingStyle,
  PenaltySide,
  PenaltyTargetZone,
  Position,
  TacticalFormation,
  TacticalMentality,
} from "@/domain/types/enums";

import {
  DEFAULT_REQUEST_TIMEOUT_MS,
  fetchWithTimeout,
  HEAVY_REQUEST_TIMEOUT_MS,
} from "@/presentation/lib/http-timeout";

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
const GZIP_ENVELOPE_MARKER = "v1";

function toBase64Bytes(bytes: Uint8Array): string {
  const chunkSize = 0x8000;
  const parts: string[] = [];
  for (let i = 0; i < bytes.length; i += chunkSize) {
    const slice = bytes.subarray(i, i + chunkSize);
    parts.push(String.fromCharCode(...slice));
  }
  return globalThis.btoa(parts.join(""));
}

function fromBase64Bytes(b64: string): Uint8Array<ArrayBuffer> {
  const binary = globalThis.atob(b64);
  const buffer = new ArrayBuffer(binary.length);
  const bytes = new Uint8Array(buffer);
  for (let i = 0; i < binary.length; i++) {
    bytes[i] = binary.charCodeAt(i);
  }
  return bytes;
}

function isGzipEnvelope(raw: unknown): raw is { __gz: "v1"; data: string } {
  if (!raw || typeof raw !== "object") return false;
  const candidate = raw as Record<string, unknown>;
  return candidate.__gz === GZIP_ENVELOPE_MARKER && typeof candidate.data === "string";
}

/**
 * Parses a JSON API response, transparently decompressing base64-gzip
 * `{ __gz: "v1", data }` envelopes sent by large backend endpoints.
 */
export async function parseApiJson<T>(res: Response): Promise<T> {
  const rawText = await res.text();
  let parsed: unknown;
  try {
    parsed = JSON.parse(rawText);
  } catch {
    if (!res.ok) {
      return {
        error: "Não foi possível processar a resposta do servidor. Tente novamente.",
      } as T;
    }
    throw new Error("Não foi possível processar a resposta do servidor. Tente novamente.");
  }
  if (isGzipEnvelope(parsed)) {
    if (typeof DecompressionStream === "undefined") {
      throw new Error("Navegador sem suporte à descompressão de dados.");
    }
    const bytes = fromBase64Bytes(parsed.data);
    const stream = new Blob([bytes]).stream().pipeThrough(new DecompressionStream("gzip"));
    const text = await new Response(stream).text();
    return JSON.parse(text) as T;
  }
  return parsed as T;
}

/**
 * Sends a POST JSON payload, wrapping payloads > 64 KB in a plain-JSON
 * base64-gzip envelope `{ __gz: "v1", data }` to avoid proxy/CDN issues with
 * manual `Content-Encoding: gzip` request headers.
 */
export async function postJsonCompressed(url: string, payload: unknown): Promise<Response> {
  const json = JSON.stringify(payload);
  const encoded = new TextEncoder().encode(json);

  if (encoded.byteLength > GZIP_THRESHOLD_BYTES && typeof CompressionStream !== "undefined") {
    try {
      const stream = new Blob([encoded]).stream().pipeThrough(new CompressionStream("gzip"));
      const compressed = new Uint8Array(await new Response(stream).arrayBuffer());
      return fetchWithTimeout(
        url,
        {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            __gz: GZIP_ENVELOPE_MARKER,
            data: toBase64Bytes(compressed),
          }),
        },
        HEAVY_REQUEST_TIMEOUT_MS,
      );
    } catch {
      // Fallback gracefully to plain JSON if browser stream compression fails
    }
  }

  return fetchWithTimeout(
    url,
    {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: json,
    },
    HEAVY_REQUEST_TIMEOUT_MS,
  );
}

export async function fetchGameViewApi(
  save: GameSave,
  unlockedEntries: ReadonlyArray<readonly [string, string]>,
): Promise<GameViewResponseDto> {
  const res = await postJsonCompressed("/api/game/view", { save, unlockedEntries });
  if (!res.ok) {
    throw new Error("Não foi possível carregar os dados da carreira.");
  }
  return parseApiJson<GameViewResponseDto>(res);
}

export async function sendClubTacticsApi(
  club: Club,
  squad: readonly Player[],
  currentDate: string,
  command: ClubTacticsCommand,
): Promise<ClubTacticsResultDto> {
  const res = await fetchWithTimeout(
    "/api/game/tactics",
    {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ club, squad, currentDate, command }),
    },
    DEFAULT_REQUEST_TIMEOUT_MS,
  );
  if (!res.ok) {
    throw new Error("Não foi possível atualizar a tática agora.");
  }
  return (await res.json()) as ClubTacticsResultDto;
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
  return parseApiJson<GameCommandResponseDto>(res);
}

export async function prepareLiveMatchApi(
  save: GameSave,
): Promise<PrepareMatchResponseDto> {
  const res = await postJsonCompressed("/api/game/match/prepare", { save });
  if (!res.ok) {
    throw new Error("Não foi possível preparar a rodada.");
  }
  return parseApiJson<PrepareMatchResponseDto>(res);
}

export async function searchTransferMarketApi(
  save: GameSave,
  filters: MarketSearchFiltersDto,
): Promise<MarketSearchResponseDto> {
  const res = await postJsonCompressed("/api/game/market/search", { save, filters });
  if (!res.ok) {
    throw new Error("Não foi possível consultar o mercado.");
  }
  return parseApiJson<MarketSearchResponseDto>(res);
}

export async function resolveLivePenaltyApi(params: {
  readonly kicker: Player;
  readonly goalkeeper: Player | null;
  readonly clubName: string;
  readonly opponentName: string;
  readonly minute: number;
  readonly seed: number;
  readonly side?: PenaltySide;
  readonly chosenZone?: PenaltyTargetZone;
}): Promise<ResolveLivePenaltyResponseDto> {
  const res = await fetchWithTimeout(
    "/api/game/match/penalty",
    {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(params),
    },
    DEFAULT_REQUEST_TIMEOUT_MS,
  );
  if (!res.ok) {
    throw new Error("Não foi possível resolver a cobrança de pênalti.");
  }
  return (await res.json()) as ResolveLivePenaltyResponseDto;
}

export async function commitLiveMatchApi(
  liveMatch: LiveMatchSessionDto,
  overrideMentality: TacticalMentality | undefined,
  liveSubs:
    | ReadonlyArray<{
        readonly playerId: string;
        readonly outPlayerId?: string;
        readonly minute: number;
      }>
    | undefined,
  unlockedEntries: ReadonlyArray<readonly [string, string]>,
  overrideFormation?: TacticalFormation,
  livePenalties?: readonly LivePenaltyDecisionDto[],
  overrideMarkingStyle?: MarkingStyle,
  overrideAttackFocus?: AttackFocus,
  overrideCustomSlots?: readonly CustomPitchSlot[] | null,
): Promise<CommitMatchResponseDto> {
  const res = await postJsonCompressed("/api/game/match/commit", {
    liveMatch,
    overrideMentality,
    overrideFormation,
    overrideMarkingStyle,
    overrideAttackFocus,
    overrideCustomSlots,
    liveSubs,
    livePenalties,
    unlockedEntries,
  });
  if (!res.ok) {
    throw new Error("Não foi possível concluir a rodada.");
  }
  return parseApiJson<CommitMatchResponseDto>(res);
}

export async function previewPlayerOverallApi(
  primaryPosition: Position,
  attributes: PlayerAttributes,
): Promise<number | null> {
  try {
    const res = await fetchWithTimeout(
      "/api/game/player/preview-overall",
      {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ primaryPosition, attributes }),
      },
      DEFAULT_REQUEST_TIMEOUT_MS,
    );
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
  const json = await parseApiJson<{ save?: GameSave; error?: string }>(res);
  if (!res.ok || !json.save) {
    return { ok: false, error: json.error ?? "Backup inválido." };
  }
  return { ok: true, save: json.save };
}
