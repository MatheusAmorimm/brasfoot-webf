"use client";

import { useEffect } from "react";
import Link from "next/link";
import {
  AlertTriangle,
  ArrowLeftRight,
  Award,
  BarChart3,
  Binoculars,
  Calendar,
  Globe,
  GraduationCap,
  Home,
  Landmark,
  Play,
  Shield,
  ShoppingBag,
  Trophy,
  Users,
} from "lucide-react";
import { AppToast } from "@/presentation/components/app-toast";
import { AuthGate } from "@/presentation/components/auth-gate";
import { ClubBadge } from "@/presentation/components/club-badge";
import { AnalyticsTab } from "@/presentation/components/game/analytics-tab";
import { AwardsPressTab } from "@/presentation/components/game/awards-press-tab";
import { CalendarTab } from "@/presentation/components/game/calendar-tab";
import { ClubYouthTab } from "@/presentation/components/game/club-youth-tab";
import { FinancesTab } from "@/presentation/components/game/finances-tab";
import { LeagueOverviewTab } from "@/presentation/components/game/league-overview-tab";
import { MarketTab } from "@/presentation/components/game/market-tab";
import { OtherLeaguesTab } from "@/presentation/components/game/other-leagues-tab";
import { ScoutingTab } from "@/presentation/components/game/scouting-tab";
import { SquadTacticsTab } from "@/presentation/components/game/squad-tactics-tab";
import { MatchLiveModal } from "@/presentation/components/match/match-live-modal";
import { ThemeSwitcher } from "@/presentation/components/theme-switcher";
import { formatDatePtBr, formatMoney } from "@/presentation/lib/format";
import { useGameStore, type GameTab } from "@/presentation/stores/game-store";

const BASE_TABS: ReadonlyArray<{ id: GameTab; label: string; icon: typeof Trophy; realisticOnly?: boolean }> = [
  { id: "overview", label: "Visão Geral", icon: Trophy },
  { id: "squad", label: "Elenco & Tática", icon: Users },
  { id: "market", label: "Mercado", icon: ShoppingBag },
  { id: "finances", label: "Finanças & Estádio", icon: Landmark, realisticOnly: true },
  { id: "scouting", label: "Olheiros", icon: Binoculars, realisticOnly: true },
  { id: "club_youth", label: "Diretoria & Base", icon: GraduationCap },
  { id: "analytics", label: "Análise", icon: BarChart3 },
  { id: "awards", label: "Premiações & Imprensa", icon: Award },
  { id: "calendar", label: "Calendário & Copas", icon: Calendar },
  { id: "other_leagues", label: "Outras Ligas", icon: Globe },
];

export function GameShell() {
  const initApp = useGameStore((s) => s.initApp);
  const initialized = useGameStore((s) => s.initialized);
  const authUser = useGameStore((s) => s.authUser);
  const activeSave = useGameStore((s) => s.activeSave);
  const gameView = useGameStore((s) => s.gameView);
  const refreshGameView = useGameStore((s) => s.refreshGameView);
  const activeTab = useGameStore((s) => s.activeTab);
  const setActiveTab = useGameStore((s) => s.setActiveTab);
  const prepareNextMatch = useGameStore((s) => s.prepareNextMatch);
  const isAdmin = Boolean(authUser?.isAdmin);

  useEffect(() => {
    void initApp();
  }, [initApp]);

  useEffect(() => {
    if (activeSave && !gameView) {
      void refreshGameView();
    }
  }, [activeSave, gameView, refreshGameView]);

  if (!initialized) {
    return (
      <div className="flex min-h-screen items-center justify-center bg-[var(--bg-canvas)] text-sm text-[var(--text-secondary)]">
        Carregando carreira...
      </div>
    );
  }

  if (!activeSave) {
    return (
      <div className="flex min-h-screen flex-col items-center justify-center gap-4 bg-[var(--bg-canvas)] p-6 text-center">
        <Shield className="h-10 w-10 text-[var(--accent-primary)]" />
        <h1 className="text-xl font-bold">Nenhuma carreira aberta</h1>
        <p className="max-w-md text-sm text-[var(--text-secondary)]">
          Volte à Central de Carreiras para criar um novo jogo ou carregar um save existente.
        </p>
        <Link
          href="/"
          className="rounded-xl bg-[var(--accent-primary)] px-5 py-2.5 text-sm font-bold text-slate-950"
        >
          Ir para a Central
        </Link>
      </div>
    );
  }

  const userClub = activeSave.world.clubs.find((c) => c.id === activeSave.userClubId);
  const natLeague = userClub?.leagueId
    ? activeSave.world.leagues.find((l) => l.id === userClub.leagueId)
    : null;
  const stateLeague = userClub?.stateLeagueId
    ? activeSave.world.leagues.find((l) => l.id === userClub.stateLeagueId)
    : null;
  const leagueBadgeLabel = natLeague
    ? `${natLeague.name}${stateLeague ? ` · ${stateLeague.name}` : ""}`
    : `Sem Divisão · ${stateLeague?.name ?? "Estadual"}`;
  const visibleTabs = BASE_TABS.filter(
    (t) => !t.realisticOnly || activeSave.gameMode === "realistic",
  );
  const transferbanActive =
    activeSave.gameMode === "realistic" &&
    userClub?.finances.transferbanUntil !== null &&
    userClub?.finances.transferbanUntil !== undefined &&
    userClub.finances.transferbanUntil >= activeSave.currentDate;

  return (
    <AuthGate>
    <div className="min-h-screen bg-[var(--bg-canvas)] text-[var(--text-primary)]">
      <header className="sticky top-0 z-30 overflow-hidden border-b border-[var(--border-subtle)] bg-[var(--bg-surface)]">
        <div
          className="pointer-events-none absolute inset-0 bg-cover bg-center opacity-25"
          style={{ backgroundImage: "url('/assets/backgrounds/pitch-tactics.jpg')" }}
        />
        <div className="pointer-events-none absolute inset-0 bg-gradient-to-r from-[var(--bg-surface)] via-[var(--bg-surface)]/80 to-[var(--bg-surface)]/95" />
        <div className="relative z-10 mx-auto flex max-w-7xl flex-wrap items-center justify-between gap-3 px-5 py-3">
          <div className="flex items-center gap-3">
            <ClubBadge
              assetKey={userClub?.assetKey}
              name={userClub?.name ?? "Clube"}
              primaryColor={userClub?.primaryColor}
              secondaryColor={userClub?.secondaryColor}
              size={42}
            />
            <div>
              <div className="flex items-center gap-2">
                <h1 className="text-lg font-bold leading-tight">{userClub?.name ?? activeSave.name}</h1>
                <span className="rounded-full bg-[var(--bg-elevated)] px-2 py-0.5 text-[10px] font-semibold text-[var(--accent-secondary)]">
                  {activeSave.gameMode === "realistic" ? "Realista" : "Padrão"}
                </span>
                {transferbanActive && (
                  <span className="inline-flex items-center gap-1 rounded-full bg-rose-500/20 px-2 py-0.5 text-[10px] font-bold text-rose-300">
                    <AlertTriangle className="h-3 w-3" />
                    Transferban
                  </span>
                )}
              </div>
              <p className="text-[11px] text-[var(--text-secondary)]">
                {leagueBadgeLabel} · {formatDatePtBr(activeSave.currentDate)} ·{" "}
                <strong className="text-[var(--accent-primary)]">
                  {formatMoney(userClub?.finances.balance ?? 0)}
                </strong>{" "}
                · Diretoria {activeSave.boardConfidence}%
                {userClub?.stadiumNamingRights ? ` · ${userClub.stadiumNamingRights}` : ""}
              </p>
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <button
              type="button"
              onClick={prepareNextMatch}
              className="inline-flex items-center gap-1.5 rounded-xl bg-[var(--accent-primary)] px-4 py-2 text-xs font-bold text-slate-950 shadow hover:opacity-90"
            >
              <Play className="h-3.5 w-3.5" />
              Jogar Próxima Rodada
            </button>
            {isAdmin && (
              <Link
                href="/transfer-manager"
                className="inline-flex items-center gap-1 rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-elevated)] px-2.5 py-2 text-xs hover:border-[var(--accent-primary)]"
                title="Gerenciar transferências da base"
              >
                <ArrowLeftRight className="h-3.5 w-3.5" />
              </Link>
            )}
            <Link
              href="/"
              className="inline-flex items-center gap-1 rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-elevated)] px-2.5 py-2 text-xs hover:border-[var(--accent-secondary)]"
              title="Voltar à Central de Carreiras"
            >
              <Home className="h-3.5 w-3.5" />
            </Link>
            <ThemeSwitcher />
          </div>
        </div>

        <nav className="relative z-10 mx-auto flex max-w-7xl gap-1 overflow-x-auto px-5 pb-2">
          {visibleTabs.map((t) => {
            const Icon = t.icon;
            const active = activeTab === t.id;
            return (
              <button
                key={t.id}
                type="button"
                onClick={() => setActiveTab(t.id)}
                className={`inline-flex shrink-0 items-center gap-1.5 rounded-lg px-3 py-1.5 text-xs font-semibold transition ${
                  active
                    ? "bg-[var(--accent-primary)] text-slate-950"
                    : "text-[var(--text-secondary)] hover:bg-[var(--bg-elevated)] hover:text-[var(--text-primary)]"
                }`}
              >
                <Icon className="h-3.5 w-3.5" />
                {t.label}
              </button>
            );
          })}
        </nav>
      </header>

      <main className="mx-auto max-w-7xl px-5 py-6 pb-24 lg:pb-6">
        {activeTab === "overview" && (
          <LeagueOverviewTab save={activeSave} onPlayNextMatch={prepareNextMatch} />
        )}
        {activeTab === "squad" && <SquadTacticsTab save={activeSave} />}
        {activeTab === "market" && <MarketTab save={activeSave} />}
        {activeTab === "finances" && activeSave.gameMode === "realistic" && (
          <FinancesTab save={activeSave} />
        )}
        {activeTab === "scouting" && activeSave.gameMode === "realistic" && (
          <ScoutingTab save={activeSave} />
        )}
        {activeTab === "club_youth" && <ClubYouthTab save={activeSave} />}
        {activeTab === "analytics" && <AnalyticsTab save={activeSave} />}
        {activeTab === "awards" && <AwardsPressTab save={activeSave} />}
        {activeTab === "calendar" && <CalendarTab save={activeSave} />}
        {activeTab === "other_leagues" && <OtherLeaguesTab save={activeSave} />}
      </main>

      {/* Mobile Bottom Navigation */}
      <nav
        aria-label="Navegação rápida"
        className="fixed inset-x-0 bottom-0 z-30 flex items-center justify-around border-t border-[var(--border-subtle)] bg-[var(--bg-surface)]/95 px-2 py-2 backdrop-blur lg:hidden"
      >
        <button
          type="button"
          onClick={() => setActiveTab("overview")}
          className={`flex flex-col items-center gap-0.5 text-[10px] font-semibold ${activeTab === "overview" ? "text-[var(--accent-primary)]" : "text-[var(--text-secondary)]"}`}
        >
          <Trophy className="h-4 w-4" />
          Tabela
        </button>
        <button
          type="button"
          onClick={() => setActiveTab("squad")}
          className={`flex flex-col items-center gap-0.5 text-[10px] font-semibold ${activeTab === "squad" ? "text-[var(--accent-primary)]" : "text-[var(--text-secondary)]"}`}
        >
          <Users className="h-4 w-4" />
          Elenco
        </button>
        <button
          type="button"
          onClick={prepareNextMatch}
          className="flex h-11 w-11 -translate-y-2 items-center justify-center rounded-full bg-[var(--accent-primary)] text-slate-950 shadow-lg"
          aria-label="Jogar próxima rodada"
        >
          <Play className="h-5 w-5" />
        </button>
        <button
          type="button"
          onClick={() => setActiveTab("market")}
          className={`flex flex-col items-center gap-0.5 text-[10px] font-semibold ${activeTab === "market" ? "text-[var(--accent-primary)]" : "text-[var(--text-secondary)]"}`}
        >
          <ShoppingBag className="h-4 w-4" />
          Mercado
        </button>
        <button
          type="button"
          onClick={() => setActiveTab("calendar")}
          className={`flex flex-col items-center gap-0.5 text-[10px] font-semibold ${activeTab === "calendar" ? "text-[var(--accent-primary)]" : "text-[var(--text-secondary)]"}`}
        >
          <Calendar className="h-4 w-4" />
          Jogos
        </button>
      </nav>

      <MatchLiveModal />
      <AppToast />
    </div>
    </AuthGate>
  );
}

