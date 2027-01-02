"use client";

import { create } from "zustand";
import type {
  GameCommand,
  GameCommandResponseDto,
  GameDerivedViewDto,
  LiveMatchSessionDto,
  LivePenaltyDecisionDto,
} from "@/application/dtos/game-view.dto";
import {
  extractSaveSummary,
  type SaveSummaryDto,
} from "@/application/dtos/save-summary.dto";
import type { Achievement } from "@/domain/entities/award";
import type { CustomPitchSlot } from "@/domain/entities/club";
import type { GameSave, TransferOverride } from "@/domain/entities/save";
import type {
  AttackFocus,
  GameMode,
  MarkingStyle,
  TacticalFormation,
  TacticalMentality,
  ThemeId,
} from "@/domain/types/enums";
import {
  LocalStorageSaveRepository,
  LocalTransferOverrideRepository,
} from "@/infrastructure/repositories/local-save.repository";
import {
  loadLocalAchievements,
  saveLocalAchievements,
} from "@/infrastructure/repositories/profile-achievements.repository";
import { parseEncryptedSaveBackup } from "@/infrastructure/security/encrypted-backup";
import {
  addCloudOverrideApi,
  deleteCloudSaveApi,
  deleteMyAccountApi,
  exchangeRecoveryTokenHashApi,
  exchangeRecoveryTokensApi,
  getCloudSaveApi,
  getSessionApi,
  listCloudOverridesApi,
  listCloudSavesApi,
  removeCloudOverrideApi,
  resetPasswordApi,
  saveCloudAchievementsApi,
  saveCloudSaveApi,
  saveCloudThemeApi,
  signInApi,
  signOutApi,
  signUpApi,
  updatePasswordApi,
  type BotCheckPayload,
} from "@/presentation/lib/backend-api-client";
import {
  parseBrowserAuthCallback,
  purgeLegacySupabaseStorage,
} from "@/presentation/lib/auth-callback";
import {
  commitLiveMatchApi,
  fetchGameViewApi,
  parseApiJson,
  parseSaveBackupApi,
  postJsonCompressed,
  prepareLiveMatchApi,
  sendClubTacticsApi,
  sendGameCommandApi,
} from "@/presentation/lib/game-api-client";
import { playMatchSound } from "@/presentation/lib/match-sound";
import { GENERIC_APP_ERROR } from "@/presentation/lib/safe-error";
import { isPasswordHintValid } from "@/presentation/lib/ui-validation";

export type LiveMatchSession = LiveMatchSessionDto;

export type GameTab =
  | "overview"
  | "inbox"
  | "squad"
  | "market"
  | "finances"
  | "scouting"
  | "club_youth"
  | "analytics"
  | "awards"
  | "calendar"
  | "other_leagues";

export interface AuthUserSummary {
  readonly id: string;
  readonly email: string;
  readonly isAdmin: boolean;
}

const THEME_KEY = "brasfoot-web:theme";
const TAB_AUTH_KEY = "brasfoot-web:tab-auth-active";
const localSaveRepo = new LocalStorageSaveRepository();
const localOverrideRepo = new LocalTransferOverrideRepository();

type SavingStatus = "idle" | "saving" | "saved" | "local_only";

let tacticsQueue: Promise<unknown> = Promise.resolve();
let pendingSaveTimer: ReturnType<typeof setTimeout> | null = null;
let pendingSavePayload: {
  authUser: AuthUserSummary | null;
  save: GameSave;
  onStatus?: (status: SavingStatus) => void;
} | null = null;
let inflightSavePromise: Promise<void> | null = null;
let lifecycleListenersAttached = false;

function upsertSaveSummary(
  current: readonly SaveSummaryDto[],
  save: GameSave,
): readonly SaveSummaryDto[] {
  const nextSummary = extractSaveSummary(save);
  return [nextSummary, ...current.filter((s) => s.id !== nextSummary.id)];
}

async function persistSaveWithFallback(
  authUser: AuthUserSummary | null,
  save: GameSave,
  onStatus?: (status: SavingStatus) => void,
): Promise<void> {
  onStatus?.("saving");
  if (authUser) {
    try {
      await saveCloudSaveApi(save);
      onStatus?.("saved");
      return;
    } catch {
      await localSaveRepo.save(save).catch(() => {});
      onStatus?.("local_only");
      return;
    }
  }
  await localSaveRepo.save(save).catch(() => {});
  onStatus?.("saved");
}

function flushBackgroundSave(): Promise<void> {
  if (pendingSaveTimer) {
    clearTimeout(pendingSaveTimer);
    pendingSaveTimer = null;
  }
  const pending = pendingSavePayload;
  pendingSavePayload = null;
  if (pending) {
    const p = persistSaveWithFallback(pending.authUser, pending.save, pending.onStatus).finally(
      () => {
        if (inflightSavePromise === p) inflightSavePromise = null;
      },
    );
    inflightSavePromise = p;
    return p;
  }
  return inflightSavePromise ?? Promise.resolve();
}

function cancelBackgroundSave(): void {
  if (pendingSaveTimer) {
    clearTimeout(pendingSaveTimer);
    pendingSaveTimer = null;
  }
  pendingSavePayload = null;
}

function scheduleBackgroundSave(
  authUser: AuthUserSummary | null,
  save: GameSave,
  delayMs: number,
  onStatus?: (status: SavingStatus) => void,
): void {
  onStatus?.("saving");
  pendingSavePayload = { authUser, save, onStatus };
  if (pendingSaveTimer) clearTimeout(pendingSaveTimer);
  pendingSaveTimer = setTimeout(() => {
    pendingSaveTimer = null;
    void flushBackgroundSave();
  }, delayMs);

  if (typeof window !== "undefined" && !lifecycleListenersAttached) {
    lifecycleListenersAttached = true;
    window.addEventListener("pagehide", () => {
      void flushBackgroundSave();
    });
    document.addEventListener("visibilitychange", () => {
      if (document.visibilityState === "hidden") {
        void flushBackgroundSave();
      }
    });
  }
}

function isTabAuthenticated(): boolean {
  if (typeof window === "undefined") return false;
  try {
    return window.sessionStorage.getItem(TAB_AUTH_KEY) === "1";
  } catch {
    return false;
  }
}

function markTabAuthenticated(): void {
  if (typeof window === "undefined") return;
  try {
    window.sessionStorage.setItem(TAB_AUTH_KEY, "1");
  } catch {
    // Ignore storage quota / private mode restrictions
  }
}

function clearTabAuthenticated(): void {
  if (typeof window === "undefined") return;
  try {
    window.sessionStorage.removeItem(TAB_AUTH_KEY);
  } catch {
    // Ignore storage errors
  }
}

async function listActiveSaveSummaries(
  authUser: AuthUserSummary | null,
): Promise<readonly SaveSummaryDto[]> {
  if (authUser) return listCloudSavesApi();
  const local = await localSaveRepo.listSaves();
  return local.map(extractSaveSummary);
}

async function getActiveSaveById(
  authUser: AuthUserSummary | null,
  saveId: string,
): Promise<GameSave | null> {
  if (authUser) return getCloudSaveApi(saveId);
  return localSaveRepo.getSave(saveId);
}

async function saveActiveSave(
  authUser: AuthUserSummary | null,
  save: GameSave,
): Promise<void> {
  if (authUser) {
    await saveCloudSaveApi(save);
    return;
  }
  await localSaveRepo.save(save);
}

async function deleteActiveSaveById(
  authUser: AuthUserSummary | null,
  saveId: string,
): Promise<void> {
  if (authUser) {
    await deleteCloudSaveApi(saveId);
    return;
  }
  await localSaveRepo.deleteSave(saveId);
}

async function listActiveOverrides(
  authUser: AuthUserSummary | null,
): Promise<readonly TransferOverride[]> {
  if (authUser) return listCloudOverridesApi();
  return localOverrideRepo.listOverrides();
}

function toUnlockedEntries(
  achievements: readonly Achievement[],
): Array<[string, string]> {
  return achievements
    .filter((a) => a.unlockedAt !== null)
    .map((a) => [a.key, a.unlockedAt as string]);
}

function entriesToAchievements(
  entries: ReadonlyArray<readonly [string, string]>,
): Achievement[] {
  return entries.map(([key, unlockedAt]) => ({
    id: key,
    key,
    title: key,
    description: "",
    unlockedAt,
  }));
}

function persistUnlockedAchievements(
  authUser: AuthUserSummary | null,
  achievements: readonly Achievement[],
): void {
  const entries = toUnlockedEntries(achievements);
  saveLocalAchievements(new Map(entries));
  if (authUser) {
    void saveCloudAchievementsApi(entries);
  }
}

type CallbackOutcome =
  | { readonly kind: "none" }
  | { readonly kind: "authenticated" }
  | { readonly kind: "email_confirmed" }
  | { readonly kind: "recovery_redirect" }
  | { readonly kind: "recovery_error" };

async function handleBrowserAuthCallback(): Promise<CallbackOutcome> {
  if (typeof window === "undefined") return { kind: "none" };
  const isResetPage = window.location.pathname === "/auth/reset-password";
  if (isResetPage) return { kind: "none" };

  const cb = parseBrowserAuthCallback(window.location.search, window.location.hash);
  if (
    !cb.confirmedEmail &&
    !cb.authVerified &&
    !cb.recoveryVerified &&
    !cb.recoveryTokens &&
    !cb.recoveryTokenHash &&
    !cb.hasError
  ) {
    return { kind: "none" };
  }

  const stripUrl = () => {
    window.history.replaceState(null, "", window.location.pathname);
  };

  if (cb.confirmedEmail) {
    stripUrl();
    return { kind: "email_confirmed" };
  }

  if (cb.authVerified) {
    stripUrl();
    markTabAuthenticated();
    return { kind: "authenticated" };
  }

  if (cb.recoveryTokens || cb.recoveryTokenHash) {
    const ok = cb.recoveryTokens
      ? await exchangeRecoveryTokensApi(
          cb.recoveryTokens.accessToken,
          cb.recoveryTokens.refreshToken,
        )
      : await exchangeRecoveryTokenHashApi(cb.recoveryTokenHash as string);
    stripUrl();
    if (ok) {
      window.location.replace("/auth/reset-password?recovery_verified=1");
      return { kind: "recovery_redirect" };
    }
    return { kind: "recovery_error" };
  }

  if (cb.hasError) {
    stripUrl();
    return { kind: "recovery_error" };
  }

  return { kind: "none" };
}

interface GameStoreState {
  initialized: boolean;
  theme: ThemeId;
  supabaseEnabled: boolean;
  authUser: AuthUserSummary | null;
  guestAccessGranted: boolean;
  saves: readonly SaveSummaryDto[];
  activeSave: GameSave | null;
  gameView: GameDerivedViewDto | null;
  activeTab: GameTab;
  transferOverrides: readonly TransferOverride[];
  unlockedAchievements: readonly Achievement[];
  liveMatch: LiveMatchSessionDto | null;
  loading: boolean;
  savingStatus: SavingStatus;
  error: string | null;
  toast: string | null;

  initApp: () => Promise<void>;
  setTheme: (theme: ThemeId) => void;
  setActiveTab: (tab: GameTab) => void;
  clearMessages: () => void;
  showToast: (msg: string) => void;
  flushPendingSave: () => Promise<void>;
  exitCareer: () => Promise<void>;

  signIn: (
    email: string,
    password: string,
    botCheck?: BotCheckPayload,
  ) => Promise<boolean>;
  signUp: (
    email: string,
    password: string,
    botCheck?: BotCheckPayload,
  ) => Promise<boolean>;
  requestPasswordReset: (
    email: string,
    botCheck?: BotCheckPayload,
  ) => Promise<boolean>;
  updatePassword: (
    newPassword: string,
    botCheck?: BotCheckPayload,
  ) => Promise<boolean>;
  changePassword: (
    currentPassword: string,
    newPassword: string,
    botCheck?: BotCheckPayload,
  ) => Promise<{ readonly ok: boolean; readonly error?: string }>;
  deleteAccount: (
    botCheck?: BotCheckPayload,
  ) => Promise<{ readonly ok: boolean; readonly error?: string }>;
  signOut: () => Promise<void>;
  enterAsGuest: () => void;
  syncLocalSavesToCloud: () => Promise<void>;

  createNewSave: (input: {
    name: string;
    managerName?: string;
    gameMode: GameMode;
    userClubId: string;
    selectedCountryCodes: string[];
    botCheck?: { trap: string; elapsedMs: number };
  }) => Promise<boolean>;
  openSave: (saveId: string) => Promise<boolean>;
  getSaveForExport: (saveId: string) => Promise<GameSave | null>;
  importSaveBackup: (rawJson: string) => Promise<boolean>;
  importEncryptedSaveBackup: (rawJson: string, passphrase: string) => Promise<boolean>;
  deleteSave: (saveId: string) => Promise<void>;
  refreshGameView: () => Promise<void>;

  dispatchCommand: (command: GameCommand) => Promise<boolean>;
  dispatchCommandWithResult: (command: GameCommand) => Promise<{
    readonly ok: boolean;
    readonly error?: string;
    readonly counterOffer?: GameCommandResponseDto["counterOffer"];
  }>;
  prepareNextMatch: () => Promise<void>;
  answerPressInterview: (interviewId: string, optionId: string) => Promise<void>;
  closeLiveMatchWithoutCommit: () => void;
  commitLiveMatchday: (
    overrideMentality?: TacticalMentality,
    liveSubs?: ReadonlyArray<{
      readonly playerId: string;
      readonly outPlayerId?: string;
      readonly minute: number;
    }>,
    overrideFormation?: TacticalFormation,
    livePenalties?: readonly LivePenaltyDecisionDto[],
    overrideMarkingStyle?: MarkingStyle,
    overrideAttackFocus?: AttackFocus,
    overrideCustomSlots?: readonly CustomPitchSlot[] | null,
  ) => Promise<void>;

  addOverride: (override: TransferOverride) => Promise<void>;
  removeOverride: (overrideId: string) => Promise<void>;

  // Convenience thin wrappers (all delegate to backend /api/game/command)
  updateTactics: (
    formation: TacticalFormation,
    mentality: TacticalMentality,
    starterIds: readonly string[],
    markingStyle?: MarkingStyle,
    attackFocus?: AttackFocus,
  ) => Promise<void>;
}

/**
 * Pure client-side presentation store.
 * ZERO business calculations and ZERO direct database/Supabase calls live here —
 * every online operation goes through our server-side BFF API routes.
 */
export const useGameStore = create<GameStoreState>((set, get) => ({
  initialized: false,
  theme: "dark",
  supabaseEnabled: false,
  authUser: null,
  guestAccessGranted: false,
  saves: [],
  activeSave: null,
  gameView: null,
  activeTab: "overview",
  transferOverrides: [],
  unlockedAchievements: [],
  liveMatch: null,
  loading: false,
  savingStatus: "idle",
  error: null,
  toast: null,

  flushPendingSave: async () => {
    await tacticsQueue.catch(() => {});
    await flushBackgroundSave();
  },

  exitCareer: async () => {
    await get().flushPendingSave();
    set({
      activeSave: null,
      gameView: null,
      liveMatch: null,
      activeTab: "overview",
    });
  },

  initApp: async () => {
    if (get().initialized) return;
    let theme: ThemeId = "dark";
    if (typeof window !== "undefined") {
      purgeLegacySupabaseStorage();
      const saved = window.localStorage.getItem(THEME_KEY);
      if (saved === "dark" || saved === "classic" || saved === "light") theme = saved;
      document.documentElement.dataset.theme = theme;
    }

    const callbackOutcome = await handleBrowserAuthCallback();
    if (callbackOutcome.kind === "recovery_redirect") {
      return;
    }
    if (callbackOutcome.kind === "email_confirmed") {
      clearTabAuthenticated();
      set({
        initialized: true,
        theme,
        supabaseEnabled: true,
        authUser: null,
        saves: [],
        transferOverrides: [],
        unlockedAchievements: [],
        toast: "E-mail confirmado! Faça login com sua senha para entrar.",
      });
      void signOutApi();
      return;
    }
    if (callbackOutcome.kind === "recovery_error") {
      clearTabAuthenticated();
      set({
        initialized: true,
        theme,
        supabaseEnabled: true,
        authUser: null,
        saves: [],
        transferOverrides: [],
        unlockedAchievements: [],
        error: "Link de recuperação inválido ou expirado. Solicite um novo e-mail.",
      });
      void signOutApi();
      return;
    }

    if (callbackOutcome.kind !== "authenticated" && !isTabAuthenticated()) {
      set({
        initialized: true,
        theme,
        supabaseEnabled: true,
        authUser: null,
        saves: [],
        transferOverrides: [],
        unlockedAchievements: [],
      });
      void signOutApi();
      return;
    }

    const session = await getSessionApi();
    const authUser: AuthUserSummary | null = session.authenticated ? session.user : null;
    if (!authUser) {
      clearTabAuthenticated();
    }

    try {
      const [saves, transferOverrides, localAchMap] = await Promise.all([
        listActiveSaveSummaries(authUser),
        listActiveOverrides(authUser),
        authUser ? Promise.resolve(null) : loadLocalAchievements(),
      ]);
      const resolvedTheme = session.preferredTheme ?? theme;
      if (typeof window !== "undefined") {
        document.documentElement.dataset.theme = resolvedTheme;
        window.localStorage.setItem(THEME_KEY, resolvedTheme);
      }
      const unlockedList = authUser
        ? entriesToAchievements(session.unlockedAchievements)
        : entriesToAchievements([...(localAchMap ?? new Map()).entries()]);

      set({
        initialized: true,
        theme: resolvedTheme,
        supabaseEnabled: session.supabaseEnabled,
        authUser,
        saves,
        transferOverrides,
        unlockedAchievements: unlockedList,
      });
    } catch {
      set({
        initialized: true,
        theme,
        supabaseEnabled: session.supabaseEnabled,
        authUser,
        error: GENERIC_APP_ERROR,
      });
    }
  },

  setTheme: (theme) => {
    if (typeof window !== "undefined") {
      window.localStorage.setItem(THEME_KEY, theme);
      document.documentElement.dataset.theme = theme;
    }
    set({ theme });
    if (get().authUser) {
      void saveCloudThemeApi(theme);
    }
  },

  setActiveTab: (activeTab) => set({ activeTab }),
  clearMessages: () => set({ error: null, toast: null }),
  showToast: (toast) => set({ toast }),

  signIn: async (email, password, botCheck) => {
    set({ loading: true, error: null });
    try {
      const result = await signInApi(email, password, botCheck);
      if (!result.ok) {
        set({ loading: false, error: result.error });
        return false;
      }
      const authUser = result.user;
      markTabAuthenticated();
      const [saves, transferOverrides] =
        result.saves !== undefined && result.transferOverrides !== undefined
          ? [result.saves, result.transferOverrides]
          : await Promise.all([
              listActiveSaveSummaries(authUser),
              listActiveOverrides(authUser),
            ]);
      const nextTheme = result.preferredTheme ?? get().theme;
      if (result.preferredTheme && typeof window !== "undefined") {
        window.localStorage.setItem(THEME_KEY, result.preferredTheme);
        document.documentElement.dataset.theme = result.preferredTheme;
      }
      set({
        loading: false,
        theme: nextTheme,
        authUser,
        saves,
        transferOverrides,
        unlockedAchievements: entriesToAchievements(result.unlockedAchievements),
        toast: "Bem-vindo de volta, professor!",
      });
      return true;
    } catch {
      set({ loading: false, error: GENERIC_APP_ERROR });
      return false;
    }
  },

  signUp: async (email, password, botCheck) => {
    if (!isPasswordHintValid(password)) {
      set({ error: "Sua senha ainda não atende a todos os requisitos de segurança." });
      return false;
    }
    set({ loading: true, error: null });
    try {
      const result = await signUpApi(email, password, botCheck);
      if (!result.ok) {
        set({ loading: false, error: result.error });
        return false;
      }
      if (result.signedIn && result.user) {
        const authUser = result.user;
        markTabAuthenticated();
        const [saves, transferOverrides] = await Promise.all([
          listActiveSaveSummaries(authUser),
          listActiveOverrides(authUser),
        ]);
        set({ loading: false, authUser, saves, transferOverrides, toast: result.message });
      } else {
        set({ loading: false, toast: result.message });
      }
      return true;
    } catch {
      set({ loading: false, error: GENERIC_APP_ERROR });
      return false;
    }
  },

  requestPasswordReset: async (email, botCheck) => {
    set({ loading: true, error: null });
    try {
      const result = await resetPasswordApi(email, botCheck);
      if (!result.ok) {
        set({ loading: false, error: result.error });
        return false;
      }
      set({ loading: false, toast: result.message });
      return true;
    } catch {
      set({ loading: false, error: GENERIC_APP_ERROR });
      return false;
    }
  },

  updatePassword: async (newPassword, botCheck) => {
    if (!isPasswordHintValid(newPassword)) {
      set({ error: "Sua senha ainda não atende a todos os requisitos de segurança." });
      return false;
    }
    set({ loading: true, error: null });
    try {
      const result = await updatePasswordApi({
        mode: "recovery",
        newPassword,
        botCheck,
      });
      if (!result.ok) {
        set({ loading: false, error: result.error });
        return false;
      }
      clearTabAuthenticated();
      set({ loading: false, authUser: null, toast: result.message });
      return true;
    } catch {
      set({ loading: false, error: GENERIC_APP_ERROR });
      return false;
    }
  },

  changePassword: async (currentPassword, newPassword, botCheck) => {
    if (!currentPassword) {
      return { ok: false, error: "Informe sua senha atual." };
    }
    if (!isPasswordHintValid(newPassword)) {
      return {
        ok: false,
        error: "Sua senha ainda não atende a todos os requisitos de segurança.",
      };
    }
    if (currentPassword === newPassword) {
      return {
        ok: false,
        error: "A nova senha precisa ser diferente da senha atual.",
      };
    }
    set({ loading: true, error: null });
    try {
      const result = await updatePasswordApi({
        mode: "change",
        currentPassword,
        newPassword,
        botCheck,
      });
      if (!result.ok) {
        set({ loading: false });
        return { ok: false, error: result.error };
      }
      set({ loading: false, toast: result.message });
      return { ok: true };
    } catch {
      set({ loading: false });
      return { ok: false, error: GENERIC_APP_ERROR };
    }
  },

  deleteAccount: async (botCheck) => {
    set({ loading: true, error: null });
    try {
      const result = await deleteMyAccountApi(botCheck);
      if (!result.ok) {
        set({ loading: false });
        return { ok: false, error: result.error };
      }
      cancelBackgroundSave();
      clearTabAuthenticated();
      const [saves, transferOverrides] = await Promise.all([
        listActiveSaveSummaries(null),
        localOverrideRepo.listOverrides(),
      ]);
      set({
        loading: false,
        authUser: null,
        guestAccessGranted: false,
        activeSave: null,
        gameView: null,
        liveMatch: null,
        saves,
        transferOverrides,
        toast: "Sua conta e todos os dados na nuvem foram excluídos permanentemente.",
      });
      return { ok: true };
    } catch {
      set({ loading: false });
      return { ok: false, error: GENERIC_APP_ERROR };
    }
  },

  signOut: async () => {
    cancelBackgroundSave();
    clearTabAuthenticated();
    await signOutApi();
    const [saves, transferOverrides] = await Promise.all([
      listActiveSaveSummaries(null),
      localOverrideRepo.listOverrides(),
    ]);
    set({
      authUser: null,
      guestAccessGranted: false,
      activeSave: null,
      gameView: null,
      saves,
      transferOverrides,
      toast: "Sessão encerrada.",
    });
  },

  enterAsGuest: () => set({ guestAccessGranted: true, error: null }),

  syncLocalSavesToCloud: async () => {
    const { authUser } = get();
    if (!authUser) {
      set({ error: "Faça login para sincronizar seus saves locais na nuvem." });
      return;
    }
    set({ loading: true, error: null });
    try {
      const localSaves = await localSaveRepo.listSaves();
      for (const s of localSaves) {
        await saveCloudSaveApi(s);
      }
      const saves = await listCloudSavesApi();
      set({
        loading: false,
        saves,
        toast: `${localSaves.length} save(s) local(is) sincronizado(s) na nuvem!`,
      });
    } catch {
      set({ loading: false, error: GENERIC_APP_ERROR });
    }
  },

  createNewSave: async (input) => {
    set({ loading: true, error: null });
    try {
      const unlockedEntries = toUnlockedEntries(get().unlockedAchievements);
      const res = await postJsonCompressed("/api/saves/bootstrap", {
        ...input,
        overrides: get().transferOverrides,
        unlockedEntries,
      });
      const json = await parseApiJson<{
        save?: GameSave;
        persistedToCloud?: boolean;
        cloudSaveFailed?: boolean;
        summary?: SaveSummaryDto;
        view?: GameDerivedViewDto;
        unlockedAchievements?: readonly Achievement[];
        error?: string;
      }>(res);
      if (!res.ok || !json.save) {
        set({ loading: false, error: json.error ?? "Não foi possível iniciar sua carreira." });
        return false;
      }
      const authUser = get().authUser;
      let savedLocallyFallback = false;
      if (!json.persistedToCloud) {
        if (authUser && json.cloudSaveFailed) {
          savedLocallyFallback = true;
          await localSaveRepo.save(json.save).catch(() => {});
        } else if (authUser) {
          try {
            await saveActiveSave(authUser, json.save);
          } catch {
            savedLocallyFallback = true;
            await localSaveRepo.save(json.save).catch(() => {});
          }
        } else {
          await localSaveRepo.save(json.save).catch(() => {});
        }
      }

      const nextSummary = json.summary ?? extractSaveSummary(json.save);
      const existingSaves = get().saves.filter((s) => s.id !== nextSummary.id);
      const saves = [nextSummary, ...existingSaves];

      const view =
        json.view ?? (await fetchGameViewApi(json.save, unlockedEntries)).view;
      const unlockedAchievements =
        json.unlockedAchievements ?? get().unlockedAchievements;

      set({
        loading: false,
        activeSave: json.save,
        gameView: view,
        unlockedAchievements,
        saves,
        activeTab: "overview",
        toast: savedLocallyFallback
          ? "Carreira iniciada! Salva localmente (nuvem indisponível no momento — sincronize depois)."
          : "Carreira iniciada! Rumo à taça!",
      });
      return true;
    } catch {
      set({ loading: false, error: GENERIC_APP_ERROR });
      return false;
    }
  },

  openSave: async (saveId) => {
    set({ loading: true, error: null });
    try {
      const found = await getActiveSaveById(get().authUser, saveId);
      if (!found) {
        set({ loading: false, error: "Carreira não encontrada." });
        return false;
      }
      const viewRes = await fetchGameViewApi(found, toUnlockedEntries(get().unlockedAchievements));
      set({
        loading: false,
        activeSave: found,
        gameView: viewRes.view,
        unlockedAchievements: viewRes.unlockedAchievements,
        activeTab: "overview",
      });
      return true;
    } catch {
      set({ loading: false, error: GENERIC_APP_ERROR });
      return false;
    }
  },

  getSaveForExport: async (saveId) => {
    try {
      return await getActiveSaveById(get().authUser, saveId);
    } catch {
      set({ error: GENERIC_APP_ERROR });
      return null;
    }
  },

  importSaveBackup: async (rawJson) => {
    set({ loading: true, error: null });
    try {
      const parsed = await parseSaveBackupApi(rawJson);
      if (!parsed.ok) {
        set({ loading: false, error: parsed.error });
        return false;
      }
      const authUser = get().authUser;
      await saveActiveSave(authUser, parsed.save);
      const saves = await listActiveSaveSummaries(authUser);
      set({
        loading: false,
        saves,
        toast: `Backup "${parsed.save.name}" importado com sucesso!`,
      });
      return true;
    } catch {
      set({ loading: false, error: GENERIC_APP_ERROR });
      return false;
    }
  },

  importEncryptedSaveBackup: async (rawJson, passphrase) => {
    set({ loading: true, error: null });
    try {
      const parsed = await parseEncryptedSaveBackup(rawJson, passphrase);
      if (!parsed.ok) {
        set({ loading: false, error: parsed.error });
        return false;
      }
      const authUser = get().authUser;
      await saveActiveSave(authUser, parsed.save);
      const saves = await listActiveSaveSummaries(authUser);
      set({
        loading: false,
        saves,
        toast: `Backup criptografado "${parsed.save.name}" restaurado!`,
      });
      return true;
    } catch {
      set({ loading: false, error: GENERIC_APP_ERROR });
      return false;
    }
  },

  deleteSave: async (saveId) => {
    try {
      const authUser = get().authUser;
      await deleteActiveSaveById(authUser, saveId);
      const saves = await listActiveSaveSummaries(authUser);
      const isCurrent = get().activeSave?.id === saveId;
      set({
        saves,
        activeSave: isCurrent ? null : get().activeSave,
        gameView: isCurrent ? null : get().gameView,
        toast: "Carreira removida.",
      });
    } catch {
      set({ error: GENERIC_APP_ERROR });
    }
  },

  refreshGameView: async () => {
    const { activeSave, unlockedAchievements } = get();
    if (!activeSave) return;
    try {
      const viewRes = await fetchGameViewApi(activeSave, toUnlockedEntries(unlockedAchievements));
      set({
        gameView: viewRes.view,
        unlockedAchievements: viewRes.unlockedAchievements,
      });
    } catch {
      set({ error: GENERIC_APP_ERROR });
    }
  },

  dispatchCommand: async (command) => {
    const res = await get().dispatchCommandWithResult(command);
    return res.ok;
  },

  dispatchCommandWithResult: async (command) => {
    const { activeSave, gameView, unlockedAchievements, authUser } = get();
    if (!activeSave) return { ok: false, error: "Carreira não carregada." };

    // Lightweight dedicated tactics endpoint (~10 KB instead of 15 MB full world)
    // Serialized via tacticsQueue so rapid drags/clicks never drop earlier edits
    if (
      command.type === "update_tactics" ||
      command.type === "update_bench" ||
      command.type === "update_roles" ||
      command.type === "auto_pick_lineup" ||
      command.type === "move_slot_zone" ||
      command.type === "save_tactic_preset" ||
      command.type === "load_tactic_preset" ||
      command.type === "delete_tactic_preset" ||
      command.type === "toggle_default_lineup" ||
      command.type === "update_training_focus"
    ) {
      const runTask = async (): Promise<{
        readonly ok: boolean;
        readonly error?: string;
        readonly counterOffer?: GameCommandResponseDto["counterOffer"];
      }> => {
        const curSave = get().activeSave;
        const curView = get().gameView;
        const curAuth = get().authUser;
        if (!curSave) return { ok: false, error: "Carreira não carregada." };
        const userClub = curSave.world.clubs.find((c) => c.id === curSave.userClubId);
        if (!userClub) return { ok: false, error: "Clube não encontrado." };
        const seniorSquad = curSave.world.players.filter(
          (p) => p.clubId === userClub.id && !p.isYouth,
        );
        try {
          const res = await sendClubTacticsApi(
            userClub,
            seniorSquad,
            curSave.currentDate,
            command,
          );
          const latestSave = get().activeSave ?? curSave;
          const latestView = get().gameView ?? curView;
          const nextClubs = latestSave.world.clubs.map((c) =>
            c.id === userClub.id
              ? {
                  ...c,
                  tactics: res.tactics,
                  trainingFocus: res.trainingFocus ?? c.trainingFocus,
                }
              : c,
          );
          const nextSave: GameSave = {
            ...latestSave,
            world: { ...latestSave.world, clubs: nextClubs },
          };
          set({
            activeSave: nextSave,
            gameView: latestView
              ? {
                  ...latestView,
                  squadLineup: res.squadLineup,
                  chemistry: res.chemistry,
                }
              : latestView,
            saves: upsertSaveSummary(get().saves, nextSave),
            toast: res.toast,
          });
          scheduleBackgroundSave(curAuth, nextSave, 400, (status) =>
            set({ savingStatus: status }),
          );
          return { ok: true };
        } catch {
          set({ error: GENERIC_APP_ERROR });
          return { ok: false, error: GENERIC_APP_ERROR };
        }
      };

      const taskPromise = tacticsQueue.then(runTask, runTask);
      tacticsQueue = taskPromise.catch(() => {});
      return taskPromise;
    }

    // Optimistic read-state update so notification badges clear immediately
    if (command.type === "mark_email_read" || command.type === "mark_all_emails_read") {
      const currentInbox = activeSave.world.inbox ?? [];
      const nextInbox = currentInbox.map((mail) =>
        command.type === "mark_all_emails_read" || mail.id === command.emailId
          ? mail.read
            ? mail
            : { ...mail, read: true }
          : mail,
      );
      const nextUnread = nextInbox.filter((m) => !m.read).length;
      set({
        activeSave: {
          ...activeSave,
          world: { ...activeSave.world, inbox: nextInbox },
        },
        gameView: gameView ? { ...gameView, unreadInboxCount: nextUnread } : gameView,
      });
    }

    try {
      const res = await sendGameCommandApi(
        activeSave,
        command,
        toUnlockedEntries(unlockedAchievements),
      );
      if (!res.ok) {
        if (!res.counterOffer) {
          set({ error: res.error ?? "Não foi possível concluir a ação." });
        }
        return {
          ok: false,
          error: res.error ?? "Não foi possível concluir a ação.",
          counterOffer: res.counterOffer,
        };
      }
      if (res.newlyUnlocked.length > 0) {
        persistUnlockedAchievements(authUser, res.unlockedAchievements);
      }
      if (res.soundEffect) playMatchSound(res.soundEffect);
      set({
        activeSave: res.save,
        gameView: res.view,
        saves: upsertSaveSummary(get().saves, res.save),
        unlockedAchievements: res.unlockedAchievements,
        toast: res.toast ?? null,
      });
      scheduleBackgroundSave(authUser, res.save, 300, (status) =>
        set({ savingStatus: status }),
      );
      return { ok: true };
    } catch {
      set({ error: GENERIC_APP_ERROR });
      return { ok: false, error: GENERIC_APP_ERROR };
    }
  },

  updateTactics: async (formation, mentality, starterIds, markingStyle, attackFocus) => {
    await get().dispatchCommand({
      type: "update_tactics",
      formation,
      mentality,
      starterIds,
      markingStyle,
      attackFocus,
    });
  },

  answerPressInterview: async (interviewId, optionId) => {
    await get().dispatchCommand({
      type: "answer_press_interview",
      interviewId,
      optionId,
    });
  },

  prepareNextMatch: async () => {
    await tacticsQueue.catch(() => {});
    await flushBackgroundSave();
    const { activeSave, authUser } = get();
    if (!activeSave) return;
    try {
      const res = await prepareLiveMatchApi(activeSave);
      if (res.kind === "season_advanced") {
        set({
          activeSave: res.save,
          gameView: res.view,
          saves: upsertSaveSummary(get().saves, res.save),
          toast: "Nova temporada iniciada com verificação de integridade aprovada!",
        });
        scheduleBackgroundSave(authUser, res.save, 200, (status) =>
          set({ savingStatus: status }),
        );
        return;
      }
      if (res.kind === "ready") {
        set({ liveMatch: res.session });
      }
    } catch {
      set({ error: GENERIC_APP_ERROR });
    }
  },

  closeLiveMatchWithoutCommit: () => set({ liveMatch: null }),

  commitLiveMatchday: async (
    overrideMentality,
    liveSubs,
    overrideFormation,
    livePenalties,
    overrideMarkingStyle,
    overrideAttackFocus,
    overrideCustomSlots,
  ) => {
    const { liveMatch, unlockedAchievements, authUser } = get();
    if (!liveMatch) return;
    try {
      const res = await commitLiveMatchApi(
        liveMatch,
        overrideMentality,
        liveSubs,
        toUnlockedEntries(unlockedAchievements),
        overrideFormation,
        livePenalties,
        overrideMarkingStyle,
        overrideAttackFocus,
        overrideCustomSlots,
      );
      cancelBackgroundSave();
      void saveActiveSave(authUser, res.save).catch(() => {});
      if (res.newlyUnlocked.length > 0) {
        persistUnlockedAchievements(authUser, res.unlockedAchievements);
      }
      const committedFixture = res.save.world.fixtures.find(
        (f) => f.id === liveMatch.fixture.id,
      );
      const finalHome = committedFixture?.homeGoals ?? liveMatch.finalHomeGoals;
      const finalAway = committedFixture?.awayGoals ?? liveMatch.finalAwayGoals;
      set({
        activeSave: res.save,
        gameView: res.view,
        saves: upsertSaveSummary(get().saves, res.save),
        unlockedAchievements: res.unlockedAchievements,
        liveMatch: null,
        toast:
          res.newlyUnlocked.length > 0
            ? `Conquista desbloqueada: ${res.newlyUnlocked[0]?.title}!`
            : `Rodada concluída (${liveMatch.homeClub.name} ${finalHome} x ${finalAway} ${liveMatch.awayClub.name}).`,
      });
    } catch {
      set({ error: GENERIC_APP_ERROR });
    }
  },

  addOverride: async (override) => {
    const { authUser } = get();
    if (!authUser?.isAdmin) {
      set({ error: "Ação exclusiva para contas administradoras." });
      return;
    }
    try {
      await addCloudOverrideApi(override);
      const transferOverrides = await listCloudOverridesApi();
      set({ transferOverrides, toast: "Atualização de transferência salva!" });
    } catch {
      set({ error: "Não foi possível salvar a atualização da base." });
    }
  },

  removeOverride: async (overrideId) => {
    const { authUser } = get();
    if (!authUser?.isAdmin) {
      set({ error: "Ação exclusiva para contas administradoras." });
      return;
    }
    try {
      await removeCloudOverrideApi(overrideId);
      const transferOverrides = await listCloudOverridesApi();
      set({ transferOverrides, toast: "Atualização removida." });
    } catch {
      set({ error: "Não foi possível remover a atualização da base." });
    }
  },
}));
