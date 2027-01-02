import type { SaveSummaryDto } from "@/application/dtos/save-summary.dto";
import type { GameSave, TransferOverride } from "@/domain/entities/save";
import type { ThemeId } from "@/domain/types/enums";
import { parseApiJson, postJsonCompressed } from "@/presentation/lib/game-api-client";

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

export async function getSessionApi(): Promise<SessionResponseDto> {
  const res = await fetch("/api/auth/session", { cache: "no-store" });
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
  const res = await fetch("/api/auth/signin", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ email, password, botCheck }),
  });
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
  const res = await fetch("/api/auth/signup", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ email, password, botCheck }),
  });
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
  await fetch("/api/auth/signout", { method: "POST" }).catch(() => {});
}

export async function resetPasswordApi(
  email: string,
  botCheck?: BotCheckPayload,
): Promise<{ readonly ok: true; readonly message: string } | { readonly ok: false; readonly error: string }> {
  const res = await fetch("/api/auth/reset-password", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ email, botCheck }),
  });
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
  const res = await fetch("/api/auth/update-password", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(payload),
  });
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
    const res = await fetch("/api/auth/exchange", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ accessToken, refreshToken }),
    });
    return res.ok;
  } catch {
    return false;
  }
}

export async function exchangeRecoveryTokenHashApi(tokenHash: string): Promise<boolean> {
  try {
    const res = await fetch("/api/auth/exchange", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ tokenHash, type: "recovery" }),
    });
    return res.ok;
  } catch {
    return false;
  }
}

export async function listCloudSavesApi(): Promise<readonly SaveSummaryDto[]> {
  const res = await fetch("/api/saves", { cache: "no-store" });
  if (!res.ok) throw new Error("Não foi possível carregar as carreiras.");
  const json = (await res.json()) as { saves?: SaveSummaryDto[] };
  return Array.isArray(json.saves) ? json.saves : [];
}

export async function getCloudSaveApi(saveId: string): Promise<GameSave | null> {
  const res = await fetch(`/api/saves/${encodeURIComponent(saveId)}`, {
    cache: "no-store",
  });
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
  const res = await fetch(`/api/saves/${encodeURIComponent(saveId)}`, {
    method: "DELETE",
  });
  if (!res.ok) {
    throw new Error("Não foi possível remover a carreira.");
  }
}

export async function saveCloudThemeApi(theme: ThemeId): Promise<void> {
  await fetch("/api/profile/preferences", {
    method: "PUT",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ theme }),
  }).catch(() => {});
}

export async function saveCloudAchievementsApi(
  entries: ReadonlyArray<readonly [string, string]>,
): Promise<void> {
  await fetch("/api/profile/achievements", {
    method: "PUT",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ entries }),
  }).catch(() => {});
}

export async function listCloudOverridesApi(): Promise<readonly TransferOverride[]> {
  const res = await fetch("/api/overrides", { cache: "no-store" });
  if (!res.ok) throw new Error("Não foi possível carregar as atualizações.");
  const json = (await res.json()) as { overrides?: TransferOverride[] };
  return Array.isArray(json.overrides) ? json.overrides : [];
}

export async function addCloudOverrideApi(override: TransferOverride): Promise<void> {
  const res = await fetch("/api/overrides", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(override),
  });
  if (!res.ok) {
    throw new Error("Não foi possível salvar a atualização da base.");
  }
}

export async function removeCloudOverrideApi(overrideId: string): Promise<void> {
  const res = await fetch(`/api/overrides/${encodeURIComponent(overrideId)}`, {
    method: "DELETE",
  });
  if (!res.ok) {
    throw new Error("Não foi possível remover a atualização da base.");
  }
}

