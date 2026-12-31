"use client";

import { create } from "zustand";
import type {
  GameCommand,
  GameDerivedViewDto,
  LiveMatchSessionDto,
} from "@/application/dtos/game-view.dto";
import type { Achievement } from "@/domain/entities/award";
import type { GameSave, TransferOverride } from "@/domain/entities/save";
import type {
  GameMode,
  TacticalFormation,
  TacticalMentality,
  ThemeId,
} from "@/domain/types/enums";
import {
  LocalStorageSaveRepository,
  LocalTransferOverrideRepository,
} from "@/infrastructure/repositories/local-save.repository";
import {
  loadCloudAchievements,
  loadLocalAchievements,
  saveCloudAchievements,
  saveLocalAchievements,
} from "@/infrastructure/repositories/profile-achievements.repository";
import { resolveIsAdmin } from "@/infrastructure/repositories/profile-admin.repository";
import {
  loadCloudTheme,
  saveCloudTheme,
} from "@/infrastructure/repositories/profile-preferences.repository";
import { SupabaseSaveRepository } from "@/infrastructure/repositories/supabase-save.repository";
import { SupabaseTransferOverrideRepository } from "@/infrastructure/repositories/supabase-transfer-override.repository";
import { parseEncryptedSaveBackup } from "@/infrastructure/security/encrypted-backup";
import {
  createBrowserSupabaseClient,
  isSupabaseConfigured,
} from "@/infrastructure/supabase/client";
import {
  commitLiveMatchApi,
  fetchGameViewApi,
  parseSaveBackupApi,
  prepareLiveMatchApi,
  sendGameCommandApi,
} from "@/presentation/lib/game-api-client";
import { playMatchSound } from "@/presentation/lib/match-sound";
import { GENERIC_APP_ERROR, toSafeAuthError } from "@/presentation/lib/safe-error";
import { isPasswordHintValid } from "@/presentation/lib/ui-validation";

export type LiveMatchSession = LiveMatchSessionDto;

export type GameTab =
  | "overview"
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
const localSaveRepo = new LocalStorageSaveRepository();
const localOverrideRepo = new LocalTransferOverrideRepository();

function getActiveSaveRepo(authUser: AuthUserSummary | null) {
  if (authUser) {
    const client = createBrowserSupabaseClient();
    if (client) return new SupabaseSaveRepository(client);
  }
  return localSaveRepo;
}

function getActiveOverrideRepo(authUser: AuthUserSummary | null) {
  if (authUser) {
    const client = createBrowserSupabaseClient();
    if (client) return new SupabaseTransferOverrideRepository(client);
  }
  return localOverrideRepo;
}

function toUnlockedEntries(
  achievements: readonly Achievement[],
): Array<[string, string]> {
  return achievements
    .filter((a) => a.unlockedAt !== null)
    .map((a) => [a.key, a.unlockedAt as string]);
}

function persistUnlockedAchievements(
  authUser: AuthUserSummary | null,
  achievements: readonly Achievement[],
): void {
  const map = new Map(toUnlockedEntries(achievements));
  saveLocalAchievements(map);
  if (authUser) {
    const client = createBrowserSupabaseClient();
    if (client) void saveCloudAchievements(client, map);
  }
}

interface GameStoreState {
  initialized: boolean;
  theme: ThemeId;
  supabaseEnabled: boolean;
  authUser: AuthUserSummary | null;
  guestAccessGranted: boolean;
  saves: readonly GameSave[];
  activeSave: GameSave | null;
  gameView: GameDerivedViewDto | null;
  activeTab: GameTab;
  transferOverrides: readonly TransferOverride[];
  unlockedAchievements: readonly Achievement[];
  liveMatch: LiveMatchSessionDto | null;
  loading: boolean;
  error: string | null;
  toast: string | null;

  initApp: () => Promise<void>;
  setTheme: (theme: ThemeId) => void;
  setActiveTab: (tab: GameTab) => void;
  clearMessages: () => void;
  showToast: (msg: string) => void;

  signIn: (email: string, password: string) => Promise<boolean>;
  signUp: (email: string, password: string) => Promise<boolean>;
  requestPasswordReset: (email: string) => Promise<boolean>;
  updatePassword: (newPassword: string) => Promise<boolean>;
  signOut: () => Promise<void>;
  enterAsGuest: () => void;
  syncLocalSavesToCloud: () => Promise<void>;

  createNewSave: (input: {
    name: string;
    gameMode: GameMode;
    userClubId: string;
    selectedCountryCodes: string[];
    botCheck?: { trap: string; elapsedMs: number };
  }) => Promise<boolean>;
  openSave: (saveId: string) => Promise<boolean>;
  importSaveBackup: (rawJson: string) => Promise<boolean>;
  importEncryptedSaveBackup: (rawJson: string, passphrase: string) => Promise<boolean>;
  deleteSave: (saveId: string) => Promise<void>;
  refreshGameView: () => Promise<void>;

  dispatchCommand: (command: GameCommand) => Promise<boolean>;
  prepareNextMatch: () => Promise<void>;
  closeLiveMatchWithoutCommit: () => void;
  commitLiveMatchday: (
    overrideMentality?: TacticalMentality,
    liveSubs?: ReadonlyArray<{ readonly playerId: string; readonly minute: number }>,
  ) => Promise<void>;

  addOverride: (override: TransferOverride) => Promise<void>;
  removeOverride: (overrideId: string) => Promise<void>;

  // Convenience thin wrappers (all delegate to backend /api/game/command)
  updateTactics: (
    formation: TacticalFormation,
    mentality: TacticalMentality,
    starterIds: readonly string[],
  ) => Promise<void>;
}

/**
 * Pure client-side presentation store.
 * ZERO business calculations live here — every action calls the backend API.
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
  error: null,
  toast: null,

  initApp: async () => {
    if (get().initialized) return;
    let theme: ThemeId = "dark";
    if (typeof window !== "undefined") {
      const saved = window.localStorage.getItem(THEME_KEY);
      if (saved === "dark" || saved === "classic" || saved === "light") theme = saved;
      document.documentElement.dataset.theme = theme;
    }

    const supabaseEnabled = isSupabaseConfigured();
    let authUser: AuthUserSummary | null = null;
    if (supabaseEnabled) {
      const client = createBrowserSupabaseClient();
      if (client) {
        const { data } = await client.auth.getUser();
        if (data.user) {
          const isAdmin = await resolveIsAdmin(client, data.user);
          authUser = { id: data.user.id, email: data.user.email ?? "usuário", isAdmin };
        }
      }
    }

    try {
      const client = authUser ? createBrowserSupabaseClient() : null;
      const [saves, transferOverrides, achMap, cloudTheme] = await Promise.all([
        getActiveSaveRepo(authUser).listSaves(),
        getActiveOverrideRepo(authUser).listOverrides(),
        client ? loadCloudAchievements(client) : loadLocalAchievements(),
        client ? loadCloudTheme(client) : Promise.resolve(null),
      ]);
      const resolvedTheme = cloudTheme ?? theme;
      if (typeof window !== "undefined") {
        document.documentElement.dataset.theme = resolvedTheme;
        window.localStorage.setItem(THEME_KEY, resolvedTheme);
      }
      const unlockedList: Achievement[] = [...achMap.entries()].map(([key, unlockedAt]) => ({
        id: key,
        key,
        title: key,
        description: "",
        unlockedAt,
      }));
      set({
        initialized: true,
        theme: resolvedTheme,
        supabaseEnabled,
        authUser,
        saves,
        transferOverrides,
        unlockedAchievements: unlockedList,
      });
    } catch {
      set({ initialized: true, theme, supabaseEnabled, authUser, error: GENERIC_APP_ERROR });
    }
  },

  setTheme: (theme) => {
    if (typeof window !== "undefined") {
      window.localStorage.setItem(THEME_KEY, theme);
      document.documentElement.dataset.theme = theme;
    }
    set({ theme });
    if (get().authUser) {
      const client = createBrowserSupabaseClient();
      if (client) void saveCloudTheme(client, theme);
    }
  },

  setActiveTab: (activeTab) => set({ activeTab }),
  clearMessages: () => set({ error: null, toast: null }),
  showToast: (toast) => set({ toast }),

  signIn: async (email, password) => {
    const client = createBrowserSupabaseClient();
    if (!client) {
      set({ error: "Acesso online indisponível no momento. Use o modo offline." });
      return false;
    }
    set({ loading: true, error: null });
    const { data, error } = await client.auth.signInWithPassword({ email, password });
    if (error || !data.user) {
      set({ loading: false, error: toSafeAuthError(error?.message) });
      return false;
    }
    const isAdmin = await resolveIsAdmin(client, data.user);
    const authUser = { id: data.user.id, email: data.user.email ?? email, isAdmin };
    const [saves, transferOverrides, cloudTheme] = await Promise.all([
      getActiveSaveRepo(authUser).listSaves(),
      getActiveOverrideRepo(authUser).listOverrides(),
      loadCloudTheme(client),
    ]);
    const nextTheme = cloudTheme ?? get().theme;
    if (cloudTheme && typeof window !== "undefined") {
      window.localStorage.setItem(THEME_KEY, cloudTheme);
      document.documentElement.dataset.theme = cloudTheme;
    }
    set({
      loading: false,
      theme: nextTheme,
      authUser,
      saves,
      transferOverrides,
      toast: "Bem-vindo de volta, professor!",
    });
    return true;
  },

  signUp: async (email, password) => {
    if (!isPasswordHintValid(password)) {
      set({ error: "Sua senha ainda não atende a todos os requisitos de segurança." });
      return false;
    }
    const client = createBrowserSupabaseClient();
    if (!client) {
      set({ error: "Acesso online indisponível no momento. Use o modo offline." });
      return false;
    }
    set({ loading: true, error: null });
    const redirectTo = typeof window !== "undefined" ? `${window.location.origin}/` : undefined;
    const { data, error } = await client.auth.signUp({
      email,
      password,
      options: redirectTo ? { emailRedirectTo: redirectTo } : undefined,
    });
    if (error) {
      set({ loading: false, error: toSafeAuthError(error.message) });
      return false;
    }
    if (data.session && data.user) {
      const isAdmin = await resolveIsAdmin(client, data.user);
      const authUser = { id: data.user.id, email: data.user.email ?? email, isAdmin };
      const [saves, transferOverrides] = await Promise.all([
        getActiveSaveRepo(authUser).listSaves(),
        getActiveOverrideRepo(authUser).listOverrides(),
      ]);
      set({ loading: false, authUser, saves, transferOverrides, toast: "Conta criada! Bom jogo!" });
    } else {
      set({ loading: false, toast: "Quase lá! Confira seu e-mail para ativar sua conta." });
    }
    return true;
  },

  requestPasswordReset: async (email) => {
    const client = createBrowserSupabaseClient();
    if (!client) {
      set({ error: "Acesso online indisponível no momento." });
      return false;
    }
    set({ loading: true, error: null });
    const redirectTo =
      typeof window !== "undefined" ? `${window.location.origin}/auth/reset-password` : undefined;
    const { error } = await client.auth.resetPasswordForEmail(email, { redirectTo });
    if (error) {
      set({ loading: false, error: toSafeAuthError(error.message) });
      return false;
    }
    set({ loading: false, toast: "Se o e-mail existir, enviamos o link de recuperação." });
    return true;
  },

  updatePassword: async (newPassword) => {
    if (!isPasswordHintValid(newPassword)) {
      set({ error: "Sua senha ainda não atende a todos os requisitos de segurança." });
      return false;
    }
    const client = createBrowserSupabaseClient();
    if (!client) {
      set({ error: "Acesso online indisponível no momento." });
      return false;
    }
    set({ loading: true, error: null });
    const { error } = await client.auth.updateUser({ password: newPassword });
    if (error) {
      set({ loading: false, error: toSafeAuthError(error.message) });
      return false;
    }
    set({ loading: false, toast: "Senha atualizada com sucesso!" });
    return true;
  },

  signOut: async () => {
    const client = createBrowserSupabaseClient();
    if (client) await client.auth.signOut();
    const [saves, transferOverrides] = await Promise.all([
      localSaveRepo.listSaves(),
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
      const cloudRepo = getActiveSaveRepo(authUser);
      for (const s of localSaves) await cloudRepo.save(s);
      const saves = await cloudRepo.listSaves();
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
      const res = await fetch("/api/saves/bootstrap", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ ...input, overrides: get().transferOverrides }),
      });
      const json = (await res.json()) as { save?: GameSave; error?: string };
      if (!res.ok || !json.save) {
        set({ loading: false, error: json.error ?? "Não foi possível iniciar sua carreira." });
        return false;
      }
      const repo = getActiveSaveRepo(get().authUser);
      await repo.save(json.save);
      const [saves, viewRes] = await Promise.all([
        repo.listSaves(),
        fetchGameViewApi(json.save, toUnlockedEntries(get().unlockedAchievements)),
      ]);
      set({
        loading: false,
        activeSave: json.save,
        gameView: viewRes.view,
        unlockedAchievements: viewRes.unlockedAchievements,
        saves,
        activeTab: "overview",
        toast: "Carreira iniciada! Rumo à taça!",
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
      const repo = getActiveSaveRepo(get().authUser);
      const found = await repo.getSave(saveId);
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

  importSaveBackup: async (rawJson) => {
    set({ loading: true, error: null });
    try {
      const parsed = await parseSaveBackupApi(rawJson);
      if (!parsed.ok) {
        set({ loading: false, error: parsed.error });
        return false;
      }
      const repo = getActiveSaveRepo(get().authUser);
      await repo.save(parsed.save);
      const saves = await repo.listSaves();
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
      const repo = getActiveSaveRepo(get().authUser);
      await repo.save(parsed.save);
      const saves = await repo.listSaves();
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
    const repo = getActiveSaveRepo(get().authUser);
    await repo.deleteSave(saveId);
    const saves = await repo.listSaves();
    const isCurrent = get().activeSave?.id === saveId;
    set({
      saves,
      activeSave: isCurrent ? null : get().activeSave,
      gameView: isCurrent ? null : get().gameView,
      toast: "Carreira removida.",
    });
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
    const { activeSave, unlockedAchievements, authUser } = get();
    if (!activeSave) return false;
    try {
      const res = await sendGameCommandApi(
        activeSave,
        command,
        toUnlockedEntries(unlockedAchievements),
      );
      if (!res.ok) {
        set({ error: res.error ?? "Não foi possível concluir a ação." });
        return false;
      }
      const repo = getActiveSaveRepo(authUser);
      await repo.save(res.save);
      const saves = await repo.listSaves();
      if (res.newlyUnlocked.length > 0) {
        persistUnlockedAchievements(authUser, res.unlockedAchievements);
      }
      if (res.soundEffect) playMatchSound(res.soundEffect);
      set({
        activeSave: res.save,
        gameView: res.view,
        saves,
        unlockedAchievements: res.unlockedAchievements,
        toast: res.toast ?? null,
      });
      return true;
    } catch {
      set({ error: GENERIC_APP_ERROR });
      return false;
    }
  },

  updateTactics: async (formation, mentality, starterIds) => {
    await get().dispatchCommand({ type: "update_tactics", formation, mentality, starterIds });
  },

  prepareNextMatch: async () => {
    const { activeSave, authUser } = get();
    if (!activeSave) return;
    try {
      const res = await prepareLiveMatchApi(activeSave);
      if (res.kind === "season_advanced") {
        const repo = getActiveSaveRepo(authUser);
        await repo.save(res.save);
        const saves = await repo.listSaves();
        set({
          activeSave: res.save,
          gameView: res.view,
          saves,
          toast: "Nova temporada iniciada com verificação de integridade aprovada!",
        });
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

  commitLiveMatchday: async (overrideMentality, liveSubs) => {
    const { liveMatch, unlockedAchievements, authUser } = get();
    if (!liveMatch) return;
    try {
      const res = await commitLiveMatchApi(
        liveMatch,
        overrideMentality,
        liveSubs,
        toUnlockedEntries(unlockedAchievements),
      );
      const repo = getActiveSaveRepo(authUser);
      await repo.save(res.save);
      const saves = await repo.listSaves();
      if (res.newlyUnlocked.length > 0) {
        persistUnlockedAchievements(authUser, res.unlockedAchievements);
      }
      set({
        activeSave: res.save,
        gameView: res.view,
        saves,
        unlockedAchievements: res.unlockedAchievements,
        liveMatch: null,
        toast:
          res.newlyUnlocked.length > 0
            ? `Conquista desbloqueada: ${res.newlyUnlocked[0]?.title}!`
            : `Rodada concluída (${liveMatch.homeClub.name} ${liveMatch.finalHomeGoals} x ${liveMatch.finalAwayGoals} ${liveMatch.awayClub.name}).`,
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
      const repo = getActiveOverrideRepo(authUser);
      await repo.addOverride(override);
      const transferOverrides = await repo.listOverrides();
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
      const repo = getActiveOverrideRepo(authUser);
      await repo.removeOverride(overrideId);
      const transferOverrides = await repo.listOverrides();
      set({ transferOverrides, toast: "Atualização removida." });
    } catch {
      set({ error: "Não foi possível remover a atualização da base." });
    }
  },
}));
