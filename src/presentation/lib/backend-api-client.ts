import type { SaveSummaryDto } from "@/application/dtos/save-summary.dto";
import type { GameSave, TransferOverride } from "@/domain/entities/save";
import type { ThemeId } from "@/domain/types/enums";
import { parseApiJson, postJsonCompressed } from "@/presentation/lib/game-api-client";
import {
  DEFAULT_REQUEST_TIMEOUT_MS,
  fetchWithTimeout,
  HEAVY_REQUEST_TIMEOUT_MS,
} from "@/presentation/lib/http-timeout";

export interface SessionUserDto {
  readonly id: string;
  readonly email: string;
  readonly isAdmin: boolean;
}

export interface SessionResponseDto {
  readonly supabaseEnabled: boolean;
  readonly authenticated: boolean;
  readonly user: SessionUserDto | null;
  readonly preferredTheme: ThemeId | null;
  readonly unlockedAchievements: ReadonlyArray<readonly [string, string]>;
}

export interface SecurityEventDto {
  readonly event_type: string;
  readonly detail: string;
  readonly created_at: string;
}

export interface SecurityTelemetryDto {
  readonly hits_24h: number;
  readonly hits_7d: number;
  readonly total_events: number;
  readonly recent_events: readonly SecurityEventDto[];
}

export interface AdminSecurityTelemetryResponseDto {
  readonly ok: boolean;
  readonly migrationPending?: boolean;
  readonly telemetry: SecurityTelemetryDto;
}

export async function getSessionApi(): Promise<SessionResponseDto> {
  const res = await fetchWithTimeout(
    "/api/auth/session",
    { cache: "no-store" },
    DEFAULT_REQUEST_TIMEOUT_MS,
  );
  if (!res.ok) {
    return {
      supabaseEnabled: false,
      authenticated: false,
      user: null,
      preferredTheme: null,
      unlockedAchievements: [],
    };
  }
  return (await res.json()) as SessionResponseDto;
}

export interface BotCheckPayload {
  readonly trap: string;
  readonly elapsedMs: number;
}

export async function signInApi(
  email: string,
  password: string,
  botCheck?: BotCheckPayload,
): Promise<
  | {
      readonly ok: true;
      readonly user: SessionUserDto;
      readonly preferredTheme: ThemeId | null;
      readonly unlockedAchievements: ReadonlyArray<readonly [string, string]>;
      readonly saves?: readonly SaveSummaryDto[];
      readonly transferOverrides?: readonly TransferOverride[];
    }
  | { readonly ok: false; readonly error: string }
> {
  const res = await fetchWithTimeout(
    "/api/auth/signin",
    {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ email, password, botCheck }),
    },
    DEFAULT_REQUEST_TIMEOUT_MS,
  );
  const json = (await res.json()) as {
    ok?: boolean;
    user?: SessionUserDto;
    preferredTheme?: ThemeId | null;
    unlockedAchievements?: ReadonlyArray<readonly [string, string]>;
    saves?: SaveSummaryDto[];
    transferOverrides?: TransferOverride[];
    error?: string;
  };
  if (!res.ok || !json.ok || !json.user) {
    return { ok: false, error: json.error ?? "Não foi possível entrar agora." };
  }
  return {
    ok: true,
    user: json.user,
    preferredTheme: json.preferredTheme ?? null,
    unlockedAchievements: json.unlockedAchievements ?? [],
    saves: Array.isArray(json.saves) ? json.saves : undefined,
    transferOverrides: Array.isArray(json.transferOverrides)
      ? json.transferOverrides
      : undefined,
  };
}

export async function signUpApi(
  email: string,
  password: string,
  botCheck?: BotCheckPayload,
): Promise<
  | {
      readonly ok: true;
      readonly signedIn: boolean;
      readonly user?: SessionUserDto;
      readonly message: string;
    }
  | { readonly ok: false; readonly error: string }
> {
  const res = await fetchWithTimeout(
    "/api/auth/signup",
    {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ email, password, botCheck }),
    },
    DEFAULT_REQUEST_TIMEOUT_MS,
  );
  const json = (await res.json()) as {
    ok?: boolean;
    signedIn?: boolean;
    user?: SessionUserDto;
    message?: string;
    error?: string;
  };
  if (!res.ok || !json.ok) {
    return { ok: false, error: json.error ?? "Não foi possível concluir o cadastro." };
  }
  return {
    ok: true,
    signedIn: Boolean(json.signedIn),
    user: json.user,
    message: json.message ?? "Quase lá! Confira seu e-mail para ativar sua conta.",
  };
}

export async function signOutApi(): Promise<void> {
  await fetchWithTimeout(
    "/api/auth/signout",
    { method: "POST" },
    DEFAULT_REQUEST_TIMEOUT_MS,
  ).catch(() => {});
}

export async function resetPasswordApi(
  email: string,
  botCheck?: BotCheckPayload,
): Promise<{ readonly ok: true; readonly message: string } | { readonly ok: false; readonly error: string }> {
  const res = await fetchWithTimeout(
    "/api/auth/reset-password",
    {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ email, botCheck }),
    },
    DEFAULT_REQUEST_TIMEOUT_MS,
  );
  const json = (await res.json()) as { ok?: boolean; message?: string; error?: string };
  if (!res.ok || !json.ok) {
    return { ok: false, error: json.error ?? "Não foi possível enviar o link agora." };
  }
  return {
    ok: true,
    message: json.message ?? "Se o e-mail existir, enviamos o link de recuperação.",
  };
}

export type UpdatePasswordPayload =
  | {
      readonly mode: "recovery";
      readonly newPassword: string;
      readonly botCheck?: BotCheckPayload;
    }
  | {
      readonly mode: "change";
      readonly currentPassword: string;
      readonly newPassword: string;
      readonly botCheck?: BotCheckPayload;
    };

export async function updatePasswordApi(
  payload: UpdatePasswordPayload,
): Promise<
  | { readonly ok: true; readonly signedOut: boolean; readonly message: string }
  | { readonly ok: false; readonly error: string }
> {
  const res = await fetchWithTimeout(
    "/api/auth/update-password",
    {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(payload),
    },
    DEFAULT_REQUEST_TIMEOUT_MS,
  );
  const json = (await res.json()) as {
    ok?: boolean;
    signedOut?: boolean;
    message?: string;
    error?: string;
  };
  if (!res.ok || !json.ok) {
    return { ok: false, error: json.error ?? "Não foi possível atualizar a senha agora." };
  }
  return {
    ok: true,
    signedOut: Boolean(json.signedOut),
    message: json.message ?? "Senha atualizada com sucesso!",
  };
}

export async function exchangeRecoveryTokensApi(
  accessToken: string,
  refreshToken: string,
): Promise<boolean> {
  try {
    const res = await fetchWithTimeout(
      "/api/auth/exchange",
      {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ accessToken, refreshToken }),
      },
      DEFAULT_REQUEST_TIMEOUT_MS,
    );
    return res.ok;
  } catch {
    return false;
  }
}

export async function exchangeRecoveryTokenHashApi(tokenHash: string): Promise<boolean> {
  try {
    const res = await fetchWithTimeout(
      "/api/auth/exchange",
      {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ tokenHash, type: "recovery" }),
      },
      DEFAULT_REQUEST_TIMEOUT_MS,
    );
    return res.ok;
  } catch {
    return false;
  }
}

export async function exportMyAccountDataApi(): Promise<
  { readonly ok: true; readonly jsonText: string } | { readonly ok: false; readonly error: string }
> {
  const res = await fetchWithTimeout(
    "/api/account/export",
    { cache: "no-store" },
    DEFAULT_REQUEST_TIMEOUT_MS,
  );
  if (!res.ok) {
    const json = (await res.json().catch(() => ({}))) as { error?: string };
    return { ok: false, error: json.error ?? "Não foi possível exportar seus dados agora." };
  }
  return { ok: true, jsonText: await res.text() };
}

export async function deleteMyAccountApi(
  botCheck?: BotCheckPayload,
): Promise<{ readonly ok: true } | { readonly ok: false; readonly error: string }> {
  const res = await fetchWithTimeout(
    "/api/account/delete",
    {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ confirm: "EXCLUIR", botCheck }),
    },
    DEFAULT_REQUEST_TIMEOUT_MS,
  );
  const json = (await res.json().catch(() => ({}))) as { ok?: boolean; error?: string };
  if (!res.ok || !json.ok) {
    return { ok: false, error: json.error ?? "Não foi possível excluir sua conta agora." };
  }
  return { ok: true };
}

export async function getAdminSecurityTelemetryApi(): Promise<
  | { readonly ok: true; readonly data: AdminSecurityTelemetryResponseDto }
  | { readonly ok: false; readonly error: string }
> {
  const res = await fetchWithTimeout(
    "/api/admin/security-events",
    { cache: "no-store" },
    DEFAULT_REQUEST_TIMEOUT_MS,
  );
  const json = (await res.json().catch(() => ({}))) as Partial<AdminSecurityTelemetryResponseDto> & {
    error?: string;
  };
  if (!res.ok || !json.telemetry) {
    return { ok: false, error: json.error ?? "Não foi possível carregar os eventos de segurança." };
  }
  return {
    ok: true,
    data: {
      ok: true,
      migrationPending: Boolean(json.migrationPending),
      telemetry: json.telemetry,
    },
  };
}

export async function listCloudSavesApi(): Promise<readonly SaveSummaryDto[]> {
  const res = await fetchWithTimeout(
    "/api/saves",
    { cache: "no-store" },
    HEAVY_REQUEST_TIMEOUT_MS,
  );
  if (!res.ok) throw new Error("Não foi possível carregar as carreiras.");
  const json = (await res.json()) as { saves?: SaveSummaryDto[] };
  return Array.isArray(json.saves) ? json.saves : [];
}

export async function getCloudSaveApi(saveId: string): Promise<GameSave | null> {
  const res = await fetchWithTimeout(
    `/api/saves/${encodeURIComponent(saveId)}`,
    { cache: "no-store" },
    HEAVY_REQUEST_TIMEOUT_MS,
  );
  if (res.status === 404) return null;
  if (!res.ok) throw new Error("Não foi possível abrir a carreira.");
  const json = await parseApiJson<{ save?: GameSave }>(res);
  return json.save ?? null;
}

export async function saveCloudSaveApi(save: GameSave): Promise<SaveSummaryDto> {
  const res = await postJsonCompressed("/api/saves", { save });
  if (!res.ok) {
    throw new Error("Não foi possível salvar a carreira.");
  }
  const json = (await res.json()) as { summary: SaveSummaryDto };
  return json.summary;
}

export async function deleteCloudSaveApi(saveId: string): Promise<void> {
  const res = await fetchWithTimeout(
    `/api/saves/${encodeURIComponent(saveId)}`,
    { method: "DELETE" },
    DEFAULT_REQUEST_TIMEOUT_MS,
  );
  if (!res.ok) {
    throw new Error("Não foi possível remover a carreira.");
  }
}

export async function saveCloudThemeApi(theme: ThemeId): Promise<void> {
  await fetchWithTimeout(
    "/api/profile/preferences",
    {
      method: "PUT",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ theme }),
    },
    DEFAULT_REQUEST_TIMEOUT_MS,
  ).catch(() => {});
}

export async function saveCloudAchievementsApi(
  entries: ReadonlyArray<readonly [string, string]>,
): Promise<void> {
  await fetchWithTimeout(
    "/api/profile/achievements",
    {
      method: "PUT",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ entries }),
    },
    DEFAULT_REQUEST_TIMEOUT_MS,
  ).catch(() => {});
}

export async function listCloudOverridesApi(): Promise<readonly TransferOverride[]> {
  const res = await fetchWithTimeout(
    "/api/overrides",
    { cache: "no-store" },
    DEFAULT_REQUEST_TIMEOUT_MS,
  );
  if (!res.ok) throw new Error("Não foi possível carregar as atualizações.");
  const json = (await res.json()) as { overrides?: TransferOverride[] };
  return Array.isArray(json.overrides) ? json.overrides : [];
}

export async function addCloudOverrideApi(override: TransferOverride): Promise<void> {
  const res = await fetchWithTimeout(
    "/api/overrides",
    {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(override),
    },
    DEFAULT_REQUEST_TIMEOUT_MS,
  );
  if (!res.ok) {
    throw new Error("Não foi possível salvar a atualização da base.");
  }
}

export async function removeCloudOverrideApi(overrideId: string): Promise<void> {
  const res = await fetchWithTimeout(
    `/api/overrides/${encodeURIComponent(overrideId)}`,
    { method: "DELETE" },
    DEFAULT_REQUEST_TIMEOUT_MS,
  );
  if (!res.ok) {
    throw new Error("Não foi possível remover a atualização da base.");
  }
}
