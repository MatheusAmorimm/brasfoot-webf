"use client";

import { create } from "zustand";
import { advanceRegionSeason } from "@/application/use-cases/advance-season.use-case";
import {
  dispatchScoutMission,
  scoutSinglePlayer,
  type DispatchScoutInput,
} from "@/application/use-cases/dispatch-scout.use-case";
import {
  createCustomPlayer,
  editPlayer,
  type EditPlayerInput,
} from "@/application/use-cases/edit-player.use-case";
import { expandStadium } from "@/application/use-cases/expand-stadium.use-case";
import {
  promoteYouthPlayer,
  recruitYouthProspect,
  upgradeYouthAcademy,
} from "@/application/use-cases/manage-youth-academy.use-case";
import {
  exerciseLoanBuyOption,
  renewPlayerContractRealistic,
  type RealisticRenewalInput,
} from "@/application/use-cases/manage-contract.use-case";
import {
  negotiateTransfer,
  type NegotiateTransferInput,
} from "@/application/use-cases/negotiate-transfer.use-case";
import {
  repairStadiumPitch,
  scheduleStadiumEvent,
  type ScheduleStadiumEventInput,
} from "@/application/use-cases/schedule-stadium-event.use-case";
import { signSponsorship } from "@/application/use-cases/sign-sponsorship.use-case";
import { simulateMatchday } from "@/application/use-cases/simulate-matchday.use-case";
import {
  repayBankLoan,
  takeBankLoan,
} from "@/application/use-cases/take-bank-loan.use-case";
import type { Achievement } from "@/domain/entities/award";
import type { Club } from "@/domain/entities/club";
import type { Fixture, MatchEvent, MatchWeatherSnapshot } from "@/domain/entities/fixture";
import type { GameSave, TransferOverride } from "@/domain/entities/save";
import {
  buildAchievementList,
  evaluateAchievements,
} from "@/domain/services/achievement-service";
import { generateMatchWeather } from "@/domain/services/climate-engine";
import { isPasswordPolicyValid } from "@/domain/services/password-policy";
import type {
  BankLoanOffer,
  SponsorOffer,
} from "@/domain/services/realistic-offers-service";
import { GENERIC_APP_ERROR, toSafeAuthError } from "@/presentation/lib/safe-error";
import { addDays, createSeededRng, parseIsoDate } from "@/domain/services/seeded-rng";
import { simulateMatch } from "@/domain/services/match-simulator";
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
import { resolveIsAdmin } from "@/infrastructure/repositories/profile-admin.repository";
import {
  loadCloudAchievements,
  loadLocalAchievements,
  saveCloudAchievements,
  saveLocalAchievements,
} from "@/infrastructure/repositories/profile-achievements.repository";
import { SupabaseSaveRepository } from "@/infrastructure/repositories/supabase-save.repository";
import { SupabaseTransferOverrideRepository } from "@/infrastructure/repositories/supabase-transfer-override.repository";
import {
  createBrowserSupabaseClient,
  isSupabaseConfigured,
} from "@/infrastructure/supabase/client";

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

export interface LiveMatchSession {
  readonly fixture: Fixture;
  readonly homeClub: Club;
  readonly awayClub: Club;
  readonly targetDate: string;
  readonly finalHomeGoals: number;
  readonly finalAwayGoals: number;
  readonly penaltyHomeGoals: number | null;
  readonly penaltyAwayGoals: number | null;
  readonly homePossession: number;
  readonly homeShots: number;
  readonly awayShots: number;
  readonly homeXg: number;
  readonly awayXg: number;
  readonly stage: string;
  readonly weather: MatchWeatherSnapshot;
  readonly events: readonly MatchEvent[];
  readonly competitionName: string;
  readonly isUserHome: boolean;
  readonly simulatedRoundSave: GameSave;
  readonly roundSummary: ReadonlyArray<{
    readonly fixtureId: string;
    readonly homeName: string;
    readonly awayName: string;
    readonly homeGoals: number;
    readonly awayGoals: number;
  }>;
}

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

interface GameStoreState {
  initialized: boolean;
  theme: ThemeId;
  supabaseEnabled: boolean;
  authUser: AuthUserSummary | null;
  guestAccessGranted: boolean;
  saves: readonly GameSave[];
  activeSave: GameSave | null;
  activeTab: GameTab;
  transferOverrides: readonly TransferOverride[];
  unlockedAchievements: readonly Achievement[];
  liveMatch: LiveMatchSession | null;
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
  }) => Promise<boolean>;
  openSave: (saveId: string) => Promise<boolean>;
  deleteSave: (saveId: string) => Promise<void>;
  persistActiveSave: (nextSave?: GameSave) => Promise<void>;

  updateTactics: (
    formation: TacticalFormation,
    mentality: TacticalMentality,
    starterIds: readonly string[],
  ) => Promise<void>;
  renewContractClassic: (playerId: string) => Promise<void>;
  renewContractRealistic: (input: RealisticRenewalInput) => Promise<boolean>;
  exerciseLoanOption: (contractId: string) => Promise<boolean>;
  executeTransfer: (playerId: string, toClubId: string, fee: number) => Promise<boolean>;
  executeAdvancedTransfer: (input: NegotiateTransferInput) => Promise<boolean>;
  sellPlayer: (playerId: string) => Promise<boolean>;

  takeLoan: (offer: BankLoanOffer) => Promise<boolean>;
  repayLoan: (loanId: string) => Promise<boolean>;
  signSponsor: (offer: SponsorOffer) => Promise<boolean>;
  scheduleEvent: (input: Omit<ScheduleStadiumEventInput, "clubId">) => Promise<boolean>;
  repairPitch: () => Promise<boolean>;
  expandUserStadium: () => Promise<boolean>;
  dispatchScout: (input: Omit<DispatchScoutInput, "clubId">) => Promise<boolean>;
  quickScoutPlayer: (playerId: string) => Promise<boolean>;

  upgradeYouth: () => Promise<boolean>;
  recruitYouth: (category: "sub17" | "sub20") => Promise<boolean>;
  promoteYouth: (playerId: string) => Promise<boolean>;
  saveEditedPlayer: (input: EditPlayerInput) => Promise<boolean>;
  addCustomPlayer: (input: EditPlayerInput) => Promise<boolean>;

  prepareNextMatch: () => void;
  closeLiveMatchWithoutCommit: () => void;
  commitLiveMatchday: (
    overrideMentality?: TacticalMentality,
    liveSubs?: ReadonlyArray<{ readonly playerId: string; readonly minute: number }>,
  ) => Promise<void>;

  addOverride: (override: TransferOverride) => Promise<void>;
  removeOverride: (overrideId: string) => Promise<void>;
}

export const useGameStore = create<GameStoreState>((set, get) => ({
  initialized: false,
  theme: "dark",
  supabaseEnabled: false,
  authUser: null,
  guestAccessGranted: false,
  saves: [],
  activeSave: null,
  activeTab: "overview",
  transferOverrides: [],
  unlockedAchievements: buildAchievementList(new Map()),
  liveMatch: null,
  loading: false,
  error: null,
  toast: null,

  initApp: async () => {
    if (get().initialized) return;
    let theme: ThemeId = "dark";
    if (typeof window !== "undefined") {
      const saved = window.localStorage.getItem(THEME_KEY);
      if (saved === "dark" || saved === "classic" || saved === "light") {
        theme = saved;
      }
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
      const [saves, transferOverrides, achMap] = await Promise.all([
        getActiveSaveRepo(authUser).listSaves(),
        getActiveOverrideRepo(authUser).listOverrides(),
        authUser
          ? (() => {
              const client = createBrowserSupabaseClient();
              return client ? loadCloudAchievements(client) : Promise.resolve(loadLocalAchievements());
            })()
          : Promise.resolve(loadLocalAchievements()),
      ]);
      set({
        initialized: true,
        theme,
        supabaseEnabled,
        authUser,
        saves,
        transferOverrides,
        unlockedAchievements: buildAchievementList(achMap),
      });
    } catch {
      set({
        initialized: true,
        theme,
        supabaseEnabled,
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
    const [saves, transferOverrides] = await Promise.all([
      getActiveSaveRepo(authUser).listSaves(),
      getActiveOverrideRepo(authUser).listOverrides(),
    ]);
    set({ loading: false, authUser, saves, transferOverrides, toast: "Bem-vindo de volta, professor!" });
    return true;
  },

  signUp: async (email, password) => {
    if (!isPasswordPolicyValid(password)) {
      set({ error: "Sua senha ainda não atende a todos os requisitos de segurança." });
      return false;
    }
    const client = createBrowserSupabaseClient();
    if (!client) {
      set({ error: "Acesso online indisponível no momento. Use o modo offline." });
      return false;
    }
    set({ loading: true, error: null });
    const redirectTo =
      typeof window !== "undefined" ? `${window.location.origin}/` : undefined;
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
    if (!isPasswordPolicyValid(newPassword)) {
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
      saves,
      transferOverrides,
      toast: "Sessão encerrada.",
    });
  },

  enterAsGuest: () => {
    set({ guestAccessGranted: true, error: null });
  },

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
      for (const s of localSaves) {
        await cloudRepo.save(s);
      }
      const saves = await cloudRepo.listSaves();
      set({
        loading: false,
        saves,
        toast: `${localSaves.length} save(s) local(is) sincronizado(s) na nuvem!`,
      });
    } catch {
      set({
        loading: false,
        error: GENERIC_APP_ERROR,
      });
    }
  },

  createNewSave: async (input) => {
    set({ loading: true, error: null });
    try {
      const res = await fetch("/api/saves/bootstrap", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          ...input,
          overrides: get().transferOverrides,
        }),
      });
      const json = (await res.json()) as { save?: GameSave; error?: string };
      if (!res.ok || !json.save) {
        set({ loading: false, error: "Não foi possível iniciar sua carreira. Tente novamente." });
        return false;
      }
      const repo = getActiveSaveRepo(get().authUser);
      await repo.save(json.save);
      const saves = await repo.listSaves();
      set({
        loading: false,
        activeSave: json.save,
        saves,
        activeTab: "overview",
        toast: "Carreira iniciada! Rumo à taça!",
      });
      return true;
    } catch {
      set({
        loading: false,
        error: GENERIC_APP_ERROR,
      });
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
      set({ loading: false, activeSave: found, activeTab: "overview" });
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
    const activeSave = get().activeSave?.id === saveId ? null : get().activeSave;
    set({ saves, activeSave, toast: "Carreira removida." });
  },

  persistActiveSave: async (nextSave) => {
    const target = nextSave ?? get().activeSave;
    if (!target) return;
    set({ activeSave: target });
    const repo = getActiveSaveRepo(get().authUser);
    await repo.save(target);
    const saves = await repo.listSaves();

    // Evaluate global achievements
    const currentMap = new Map(
      get()
        .unlockedAchievements.filter((a) => a.unlockedAt !== null)
        .map((a) => [a.key, a.unlockedAt ?? target.currentDate]),
    );
    const newlyUnlocked = evaluateAchievements(
      target,
      new Set(currentMap.keys()),
      target.currentDate,
    );
    if (newlyUnlocked.length > 0) {
      for (const a of newlyUnlocked) currentMap.set(a.key, a.unlockedAt ?? target.currentDate);
      saveLocalAchievements(currentMap);
      const client = get().authUser ? createBrowserSupabaseClient() : null;
      if (client) void saveCloudAchievements(client, currentMap);
      set({
        saves,
        unlockedAchievements: buildAchievementList(currentMap),
        toast: `Conquista desbloqueada: ${newlyUnlocked[0]?.title}!`,
      });
      return;
    }

    set({ saves });
  },

  updateTactics: async (formation, mentality, starterIds) => {
    const { activeSave } = get();
    if (!activeSave || !activeSave.userClubId) return;
    const clubs = activeSave.world.clubs.map((c) =>
      c.id === activeSave.userClubId
        ? { ...c, tactics: { ...c.tactics, formation, mentality, starterIds } }
        : c,
    );
    await get().persistActiveSave({
      ...activeSave,
      world: { ...activeSave.world, clubs },
    });
    set({ toast: `Tática atualizada (${formation}).` });
  },

  renewContractClassic: async (playerId) => {
    const { activeSave } = get();
    if (!activeSave) return;
    const nextYear = parseIsoDate(activeSave.currentDate).year + 3;
    const players = activeSave.world.players.map((p) =>
      p.id === playerId
        ? { ...p, contractEndDate: `${nextYear}-12-31`, morale: Math.min(100, p.morale + 10) }
        : p,
    );
    await get().persistActiveSave({
      ...activeSave,
      world: { ...activeSave.world, players },
    });
    set({ toast: "Contrato renovado por 3 temporadas!" });
  },

  renewContractRealistic: async (input) => {
    const { activeSave } = get();
    if (!activeSave) return false;
    const res = renewPlayerContractRealistic(activeSave, input);
    if (!res.ok) {
      set({ error: res.error ?? "Renovação recusada." });
      return false;
    }
    await get().persistActiveSave(res.save);
    set({ toast: "Contrato renovado com novas cláusulas!" });
    return true;
  },

  exerciseLoanOption: async (contractId) => {
    const { activeSave } = get();
    if (!activeSave) return false;
    const res = exerciseLoanBuyOption(activeSave, contractId);
    if (!res.ok) {
      set({ error: res.error ?? "Não foi possível exercer a opção de compra." });
      return false;
    }
    await get().persistActiveSave(res.save);
    set({ toast: "Opção de compra exercida! Jogador contratado em definitivo." });
    return true;
  },

  executeTransfer: async (playerId, toClubId, fee) => {
    return get().executeAdvancedTransfer({
      playerId,
      toClubId,
      contractType: "permanent",
      fee,
    });
  },

  executeAdvancedTransfer: async (input) => {
    const { activeSave } = get();
    if (!activeSave) return false;
    const res = negotiateTransfer(activeSave, input);
    if (!res.ok) {
      set({ error: res.error ?? "Transferência recusada." });
      return false;
    }
    await get().persistActiveSave(res.save);
    set({
      toast:
        input.contractType === "loan"
          ? "Empréstimo registrado com sucesso!"
          : "Contratação concluída!",
    });
    return true;
  },

  takeLoan: async (offer) => {
    const { activeSave } = get();
    if (!activeSave || !activeSave.userClubId) return false;
    const res = takeBankLoan(activeSave, activeSave.userClubId, offer);
    if (!res.ok) {
      set({ error: res.error ?? "Empréstimo recusado." });
      return false;
    }
    await get().persistActiveSave(res.save);
    set({ toast: `Empréstimo aprovado (${offer.bankName})!` });
    return true;
  },

  repayLoan: async (loanId) => {
    const { activeSave } = get();
    if (!activeSave || !activeSave.userClubId) return false;
    const res = repayBankLoan(activeSave, activeSave.userClubId, loanId);
    if (!res.ok) {
      set({ error: res.error ?? "Não foi possível quitar o empréstimo." });
      return false;
    }
    await get().persistActiveSave(res.save);
    set({ toast: "Empréstimo quitado com sucesso!" });
    return true;
  },

  signSponsor: async (offer) => {
    const { activeSave } = get();
    if (!activeSave || !activeSave.userClubId) return false;
    const res = signSponsorship(activeSave, activeSave.userClubId, offer);
    if (!res.ok) {
      set({ error: res.error ?? "Não foi possível assinar o patrocínio." });
      return false;
    }
    await get().persistActiveSave(res.save);
    set({ toast: `Contrato assinado com ${offer.sponsorName}!` });
    return true;
  },

  scheduleEvent: async (input) => {
    const { activeSave } = get();
    if (!activeSave || !activeSave.userClubId) return false;
    const res = scheduleStadiumEvent(activeSave, {
      ...input,
      clubId: activeSave.userClubId,
    });
    if (!res.ok) {
      set({ error: res.error ?? "Não foi possível agendar o evento." });
      return false;
    }
    await get().persistActiveSave(res.save);
    set({ toast: `Evento "${input.eventName}" agendado!` });
    return true;
  },

  repairPitch: async () => {
    const { activeSave } = get();
    if (!activeSave || !activeSave.userClubId) return false;
    const res = repairStadiumPitch(activeSave, activeSave.userClubId);
    if (!res.ok) {
      set({ error: res.error ?? "Não foi possível reformar o gramado." });
      return false;
    }
    await get().persistActiveSave(res.save);
    set({ toast: "Gramado reformado (+25%)!" });
    return true;
  },

  expandUserStadium: async () => {
    const { activeSave } = get();
    if (!activeSave || !activeSave.userClubId) return false;
    const res = expandStadium(activeSave, activeSave.userClubId);
    if (!res.ok) {
      set({ error: res.error ?? "Não foi possível expandir o estádio." });
      return false;
    }
    await get().persistActiveSave(res.save);
    set({
      toast: res.leveledUp
        ? "Obra concluída! Novo nível de estádio e eventos desbloqueados!"
        : "Capacidade do estádio ampliada com sucesso!",
    });
    return true;
  },

  dispatchScout: async (input) => {
    const { activeSave } = get();
    if (!activeSave || !activeSave.userClubId) return false;
    const res = dispatchScoutMission(activeSave, {
      ...input,
      clubId: activeSave.userClubId,
    });
    if (!res.ok) {
      set({ error: res.error ?? "Não foi possível enviar o olheiro." });
      return false;
    }
    await get().persistActiveSave(res.save);
    set({ toast: "Olheiro enviado em missão!" });
    return true;
  },

  quickScoutPlayer: async (playerId) => {
    const { activeSave } = get();
    if (!activeSave || !activeSave.userClubId) return false;
    const res = scoutSinglePlayer(activeSave, activeSave.userClubId, playerId);
    if (!res.ok) {
      set({ error: res.error ?? "Falha no relatório rápido." });
      return false;
    }
    await get().persistActiveSave(res.save);
    set({ toast: "Atributos exatos revelados!" });
    return true;
  },

  upgradeYouth: async () => {
    const { activeSave } = get();
    if (!activeSave || !activeSave.userClubId) return false;
    const res = upgradeYouthAcademy(activeSave, activeSave.userClubId);
    if (!res.ok) {
      set({ error: res.error ?? "Não foi possível investir na base." });
      return false;
    }
    await get().persistActiveSave(res.save);
    set({ toast: "Estrutura da base aprimorada (+5)!" });
    return true;
  },

  recruitYouth: async (category) => {
    const { activeSave } = get();
    if (!activeSave || !activeSave.userClubId) return false;
    const res = recruitYouthProspect(activeSave, activeSave.userClubId, category);
    if (!res.ok) {
      set({ error: res.error ?? "Não foi possível recrutar jovem." });
      return false;
    }
    await get().persistActiveSave(res.save);
    set({ toast: `Novo talento integrado (${res.player?.name ?? "Base"})!` });
    return true;
  },

  promoteYouth: async (playerId) => {
    const { activeSave } = get();
    if (!activeSave || !activeSave.userClubId) return false;
    const res = promoteYouthPlayer(activeSave, activeSave.userClubId, playerId);
    if (!res.ok) {
      set({ error: res.error ?? "Falha ao promover jogador." });
      return false;
    }
    await get().persistActiveSave(res.save);
    set({ toast: "Jogador promovido ao elenco profissional!" });
    return true;
  },

  saveEditedPlayer: async (input) => {
    const { activeSave } = get();
    if (!activeSave) return false;
    const res = editPlayer(activeSave, input);
    if (!res.ok) {
      set({ error: res.error ?? "Falha ao editar jogador." });
      return false;
    }
    await get().persistActiveSave(res.save);
    set({ toast: `${res.player?.name ?? "Jogador"} atualizado!` });
    return true;
  },

  addCustomPlayer: async (input) => {
    const { activeSave } = get();
    if (!activeSave) return false;
    const res = createCustomPlayer(activeSave, input);
    if (!res.ok) {
      set({ error: res.error ?? "Falha ao criar jogador." });
      return false;
    }
    await get().persistActiveSave(res.save);
    set({ toast: `${res.player?.name ?? "Jogador"} criado no elenco!` });
    return true;
  },

  sellPlayer: async (playerId) => {
    const { activeSave } = get();
    if (!activeSave || !activeSave.userClubId) return false;
    const player = activeSave.world.players.find((p) => p.id === playerId);
    const buyer = activeSave.world.clubs.find((c) => c.id !== activeSave.userClubId);
    if (!player || !buyer) return false;
    const fee = Math.round(player.marketValue * 0.9);
    const res = negotiateTransfer(activeSave, {
      playerId: player.id,
      toClubId: buyer.id,
      contractType: "permanent",
      fee,
    });
    if (!res.ok) {
      set({ error: res.error ?? "Não foi possível vender o jogador." });
      return false;
    }
    await get().persistActiveSave(res.save);
    set({ toast: `${player.name} vendido para ${buyer.name}!` });
    return true;
  },

  prepareNextMatch: () => {
    const { activeSave } = get();
    if (!activeSave || !activeSave.userClubId) return;

    const scheduledUser = activeSave.world.fixtures
      .filter(
        (f) =>
          f.status === "scheduled" &&
          (f.homeClubId === activeSave.userClubId || f.awayClubId === activeSave.userClubId),
      )
      .sort((a, b) => a.matchDate.localeCompare(b.matchDate));

    const nextFixture = scheduledUser[0];
    if (!nextFixture) {
      // No remaining user fixtures: advance all regions that finished their schedule
      const year = parseIsoDate(activeSave.currentDate).year + 1;
      let nextSave = activeSave;
      for (const r of activeSave.world.regions) {
        const res = advanceRegionSeason(nextSave, r.id, year, r.countryCode === "BRA");
        if (res.sanity.ok) nextSave = res.save;
      }
      void get().persistActiveSave(nextSave);
      set({ toast: "Nova temporada iniciada com verificação de integridade aprovada!" });
      return;
    }

    const homeClub = activeSave.world.clubs.find((c) => c.id === nextFixture.homeClubId);
    const awayClub = activeSave.world.clubs.find((c) => c.id === nextFixture.awayClubId);
    const league = activeSave.world.leagues.find((l) => l.id === nextFixture.leagueId);
    const region = league ? activeSave.world.regions.find((r) => r.id === league.regionId) : undefined;
    if (!homeClub || !awayClub || !league || !region) return;

    // Preview deterministic simulation for smooth Brasfoot minute-by-minute playback
    const simResult = simulateMatchday(activeSave, nextFixture.matchDate);
    const playedFixture = simResult.save.world.fixtures.find((f) => f.id === nextFixture.id);
    const playedLog = simResult.matchLogs.find((l) => l.fixtureId === nextFixture.id);

    // Fallback preview if match wasn't inside due list
    const rng = createSeededRng(activeSave.rngState + 17);
    const fallbackWeather = generateMatchWeather(
      region.climateZone,
      region.hemisphere,
      parseIsoDate(nextFixture.matchDate).month,
      rng,
    );
    const fallbackSim =
      playedFixture && playedLog
        ? null
        : simulateMatch({
            fixture: nextFixture,
            homeClub,
            awayClub,
            homeSquad: activeSave.world.players.filter((p) => p.clubId === homeClub.id),
            awaySquad: activeSave.world.players.filter((p) => p.clubId === awayClub.id),
            climateZone: region.climateZone,
            hemisphere: region.hemisphere,
            rng,
          });

    const clubById = new Map(activeSave.world.clubs.map((c) => [c.id, c]));
    const roundSummary = simResult.save.world.fixtures
      .filter((f) => f.leagueId === nextFixture.leagueId && f.matchDate === nextFixture.matchDate && f.status === "played")
      .map((f) => ({
        fixtureId: f.id,
        homeName: clubById.get(f.homeClubId)?.name ?? "Casa",
        awayName: clubById.get(f.awayClubId)?.name ?? "Fora",
        homeGoals: f.homeGoals ?? 0,
        awayGoals: f.awayGoals ?? 0,
      }));

    set({
      liveMatch: {
        fixture: nextFixture,
        homeClub,
        awayClub,
        targetDate: nextFixture.matchDate,
        finalHomeGoals: playedFixture?.homeGoals ?? fallbackSim?.updatedFixture.homeGoals ?? 0,
        finalAwayGoals: playedFixture?.awayGoals ?? fallbackSim?.updatedFixture.awayGoals ?? 0,
        penaltyHomeGoals: playedFixture?.penaltyHomeGoals ?? fallbackSim?.updatedFixture.penaltyHomeGoals ?? null,
        penaltyAwayGoals: playedFixture?.penaltyAwayGoals ?? fallbackSim?.updatedFixture.penaltyAwayGoals ?? null,
        homePossession: playedLog?.homePossession ?? fallbackSim?.matchLog.homePossession ?? 50,
        homeShots: playedLog?.homeShots ?? fallbackSim?.matchLog.homeShots ?? 0,
        awayShots: playedLog?.awayShots ?? fallbackSim?.matchLog.awayShots ?? 0,
        homeXg: playedLog?.homeXg ?? fallbackSim?.matchLog.homeXg ?? 0,
        awayXg: playedLog?.awayXg ?? fallbackSim?.matchLog.awayXg ?? 0,
        stage: nextFixture.stage,
        weather: playedFixture?.weather ?? fallbackSim?.weather ?? fallbackWeather,
        events: playedLog?.events ?? fallbackSim?.matchLog.events ?? [],
        competitionName: league.name,
        isUserHome: homeClub.id === activeSave.userClubId,
        simulatedRoundSave: simResult.save,
        roundSummary,
      },
    });
  },

  closeLiveMatchWithoutCommit: () => set({ liveMatch: null }),

  commitLiveMatchday: async (overrideMentality, liveSubs) => {
    const { liveMatch } = get();
    if (!liveMatch) return;
    let nextSave = liveMatch.simulatedRoundSave;

    if (overrideMentality && nextSave.userClubId) {
      const clubs = nextSave.world.clubs.map((c) =>
        c.id === nextSave.userClubId
          ? { ...c, tactics: { ...c.tactics, mentality: overrideMentality } }
          : c,
      );
      nextSave = { ...nextSave, world: { ...nextSave.world, clubs } };
    }

    // Apply live substitutions to match log events & stamina recovery
    if (liveSubs && liveSubs.length > 0 && nextSave.userClubId) {
      const userClubId = nextSave.userClubId;
      const playerById = new Map(nextSave.world.players.map((p) => [p.id, p]));
      const subEvents: MatchEvent[] = liveSubs.map((sub) => {
        const p = playerById.get(sub.playerId);
        return {
          minute: sub.minute,
          type: "substitution" as const,
          clubId: userClubId,
          playerId: sub.playerId,
          secondaryPlayerId: null,
          description: `Substituição: ${p?.name ?? "Reserva"} entra em campo aos ${sub.minute}'.`,
        };
      });

      const subIds = new Set(liveSubs.map((s) => s.playerId));
      const userClub = nextSave.world.clubs.find((c) => c.id === userClubId);
      const restedStarterIds = new Set(
        (userClub?.tactics.starterIds ?? []).slice(-liveSubs.length),
      );
      const subMinutesById = new Map(
        liveSubs.map((s) => [s.playerId, Math.max(1, 90 - s.minute)]),
      );

      const matchLogs = nextSave.world.matchLogs.map((log) => {
        if (log.fixtureId !== liveMatch.fixture.id) return log;
        return {
          ...log,
          events: [...log.events, ...subEvents].sort((a, b) => a.minute - b.minute),
        };
      });

      const players = nextSave.world.players.map((p) => {
        if (subIds.has(p.id)) {
          const mins = subMinutesById.get(p.id) ?? 15;
          return {
            ...p,
            stamina: Math.max(20, p.stamina - Math.round(mins * 0.14)),
            seasonStats: {
              ...p.seasonStats,
              appearances: p.seasonStats.appearances + 1,
              minutesPlayed: p.seasonStats.minutesPlayed + mins,
            },
          };
        }
        if (restedStarterIds.has(p.id)) {
          return { ...p, stamina: Math.min(100, p.stamina + 8) };
        }
        return p;
      });

      nextSave = {
        ...nextSave,
        world: { ...nextSave.world, matchLogs, players },
      };
    }

    // Advance any region whose fixtures are fully played
    for (const region of nextSave.world.regions) {
      const regionLeagueIds = new Set(
        nextSave.world.leagues.filter((l) => l.regionId === region.id).map((l) => l.id),
      );
      const pending = nextSave.world.fixtures.some(
        (f) => f.status === "scheduled" && regionLeagueIds.has(f.leagueId),
      );
      if (!pending) {
        const nextYear = parseIsoDate(addDays(nextSave.currentDate, 45)).year;
        const transition = advanceRegionSeason(nextSave, region.id, nextYear, region.countryCode === "BRA");
        if (transition.sanity.ok) nextSave = transition.save;
      }
    }

    await get().persistActiveSave(nextSave);
    set({
      liveMatch: null,
      toast: `Rodada concluída (${liveMatch.homeClub.name} ${liveMatch.finalHomeGoals} x ${liveMatch.finalAwayGoals} ${liveMatch.awayClub.name}).`,
    });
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

