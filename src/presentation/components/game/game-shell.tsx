"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import {
  AlertTriangle,
  Award,
  BarChart3,
  Binoculars,
  Calendar,
  Compass,
  Globe,
  GraduationCap,
  Landmark,
  LogOut,
  Mail,
  Play,
  Shield,
  ShieldCheck,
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
import { InboxTab } from "@/presentation/components/game/inbox-tab";
import { LeagueOverviewTab } from "@/presentation/components/game/league-overview-tab";
import { MarketTab } from "@/presentation/components/game/market-tab";
import { OtherLeaguesTab } from "@/presentation/components/game/other-leagues-tab";
import { ScoutingTab } from "@/presentation/components/game/scouting-tab";
import { SquadTacticsTab } from "@/presentation/components/game/squad-tactics-tab";
import { TutorialOverlay } from "@/presentation/components/game/tutorial-overlay";
import { MatchLiveModal } from "@/presentation/components/match/match-live-modal";
import { SoundtrackBar } from "@/presentation/components/soundtrack-bar";
import { ThemeSwitcher } from "@/presentation/components/theme-switcher";
import { formatDatePtBr, formatMoney } from "@/presentation/lib/format";
import { soundtrackPlayer } from "@/presentation/lib/soundtrack-player";
import { useGameStore, type GameTab } from "@/presentation/stores/game-store";

interface NavItem {
  readonly id: GameTab;
  readonly label: string;
  readonly icon: typeof Trophy;
  readonly realisticOnly?: boolean;
  readonly group: "central" | "squad" | "club";
}

const NAV_ITEMS: readonly NavItem[] = [
  { id: "overview", label: "Central do Técnico", icon: Trophy, group: "central" },
  { id: "inbox", label: "Caixa de Entrada", icon: Mail, group: "central" },
  { id: "calendar", label: "Calendário & Copas", icon: Calendar, group: "central" },
  { id: "squad", label: "Elenco & Tática", icon: Users, group: "squad" },
  { id: "market", label: "Mercado", icon: ShoppingBag, group: "squad" },
  { id: "scouting", label: "Olheiros", icon: Binoculars, realisticOnly: true, group: "squad" },
  { id: "finances", label: "Finanças & Estádio", icon: Landmark, realisticOnly: true, group: "club" },
  { id: "club_youth", label: "Diretoria & Base", icon: GraduationCap, group: "club" },
  { id: "analytics", label: "Análise", icon: BarChart3, group: "club" },
  { id: "awards", label: "Troféus & Imprensa", icon: Award, group: "club" },
  { id: "other_leagues", label: "Outras Ligas", icon: Globe, group: "club" },
];

const NAV_GROUPS: ReadonlyArray<{ key: NavItem["group"]; label: string }> = [
  { key: "central", label: "Central" },
  { key: "squad", label: "Elenco & Mercado" },
  { key: "club", label: "Clube & Finanças" },
];

export function GameShell() {
  const router = useRouter();
  const [exitingCareer, setExitingCareer] = useState(false);
  const [manualTourNonce, setManualTourNonce] = useState(0);
  const initApp = useGameStore((s) => s.initApp);
  const initialized = useGameStore((s) => s.initialized);
  const authUser = useGameStore((s) => s.authUser);
  const activeSave = useGameStore((s) => s.activeSave);
  const gameView = useGameStore((s) => s.gameView);
  const refreshGameView = useGameStore((s) => s.refreshGameView);
  const activeTab = useGameStore((s) => s.activeTab);
  const setActiveTab = useGameStore((s) => s.setActiveTab);
  const prepareNextMatch = useGameStore((s) => s.prepareNextMatch);
  const exitCareer = useGameStore((s) => s.exitCareer);
  const liveMatch = useGameStore((s) => s.liveMatch);
  const isAdmin = Boolean(authUser?.isAdmin);

  const handleExitCareer = async () => {
    if (exitingCareer) return;
    setExitingCareer(true);
    try {
      await exitCareer();
      router.push("/");
    } finally {
      setExitingCareer(false);
    }
  };

  useEffect(() => {
    void initApp();
  }, [initApp]);

  useEffect(() => {
    if (activeSave && !gameView) {
      void refreshGameView();
    }
  }, [activeSave, gameView, refreshGameView]);

  useEffect(() => {
    soundtrackPlayer.setDucked(liveMatch !== null);
  }, [liveMatch]);

  // Classic Brasfoot hub keyboard shortcuts (F4-F9)
  useEffect(() => {
    if (!activeSave || liveMatch) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.target instanceof HTMLInputElement || e.target instanceof HTMLTextAreaElement) return;
      if (e.key === "F4" || e.key === "F9") {
        e.preventDefault();
        setActiveTab("calendar");
      } else if (e.key === "F5") {
        e.preventDefault();
        setActiveTab("overview");
      } else if (e.key === "F6" && activeSave.gameMode === "realistic") {
        e.preventDefault();
        setActiveTab("finances");
      } else if (e.key === "F7") {
        e.preventDefault();
        setActiveTab("awards");
      } else if (e.key === "F8") {
        e.preventDefault();
        setActiveTab("other_leagues");
      }
    };
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [activeSave, liveMatch, setActiveTab]);

  if (!initialized || exitingCareer) {
    return (
      <div className="flex min-h-screen items-center justify-center bg-[var(--bg-canvas)] text-sm text-[var(--text-secondary)]">
        {exitingCareer ? "Salvando e saindo da carreira..." : "Carregando carreira..."}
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

  const visibleTabs = NAV_ITEMS.filter(
    (t) => !t.realisticOnly || activeSave.gameMode === "realistic",
  );
  const unreadInboxCount =
    gameView?.unreadInboxCount ??
    (activeSave.world.inbox ?? []).filter((m) => !m.read).length;
  const pendingInterviewCount =
    gameView?.pendingInterviewCount ??
    (activeSave.world.pressInterviews ?? []).filter((i) => i.status === "pending").length;
  const fanConfidence = gameView?.fanConfidence ?? activeSave.fanConfidence ?? 65;

  const transferbanActive =
    activeSave.gameMode === "realistic" &&
    userClub?.finances.transferbanUntil !== null &&
    userClub?.finances.transferbanUntil !== undefined &&
    userClub.finances.transferbanUntil >= activeSave.currentDate;

  const nextFixture = activeSave.world.fixtures
    .filter(
      (f) =>
        f.status === "scheduled" &&
        (f.homeClubId === activeSave.userClubId || f.awayClubId === activeSave.userClubId),
    )
    .sort((a, b) => a.matchDate.localeCompare(b.matchDate))[0];
  const nextOpponent = nextFixture
    ? activeSave.world.clubs.find(
        (c) =>
          c.id ===
          (nextFixture.homeClubId === activeSave.userClubId
            ? nextFixture.awayClubId
            : nextFixture.homeClubId),
      )
    : null;
  const creditProfile = gameView?.finances?.creditProfile ?? null;

  return (
    <AuthGate>
      <div className="flex min-h-screen bg-[var(--bg-canvas)] text-[var(--text-primary)]">
        {/* Persistent Desktop PES/FIFA Command Sidebar */}
        <aside className="sticky top-0 z-20 hidden h-screen w-64 shrink-0 flex-col border-r border-[var(--border-subtle)] bg-[var(--bg-surface)]/95 backdrop-blur lg:flex">
          {/* Club Identity Card */}
          <div
            className="relative overflow-hidden border-b border-[var(--border-subtle)]/70 p-4 pb-4"
            style={{
              background: `linear-gradient(135deg, ${userClub?.primaryColor ?? "#16a34a"}2b 0%, transparent 72%)`,
            }}
          >
            <div className="flex items-center gap-3.5">
              <ClubBadge
                assetKey={userClub?.assetKey}
                name={userClub?.name ?? "Clube"}
                primaryColor={userClub?.primaryColor}
                secondaryColor={userClub?.secondaryColor}
                size={46}
              />
              <div className="min-w-0 flex-1 space-y-1">
                <h1 className="truncate text-sm font-black leading-tight">
                  {userClub?.name ?? activeSave.name}
                </h1>
                <p className="truncate text-[10px] font-semibold text-[var(--accent-primary)]">
                  Téc. {activeSave.managerName ?? userClub?.coachName ?? "Treinador"}
                </p>
                <p className="truncate text-[10px] text-[var(--text-secondary)]">
                  {leagueBadgeLabel}
                </p>
                <div className="flex items-center gap-1.5 pt-0.5">
                  <span className="rounded-full bg-[var(--bg-elevated)] px-2 py-0.5 text-[9px] font-bold uppercase tracking-wider text-[var(--accent-secondary)]">
                    {activeSave.gameMode === "realistic" ? "Realista" : "Padrão"}
                  </span>
                  {transferbanActive && (
                    <span className="inline-flex items-center gap-0.5 rounded-full bg-rose-500/20 px-1.5 py-0.5 text-[9px] font-bold text-rose-300">
                      <AlertTriangle className="h-2.5 w-2.5" />
                      Ban
                    </span>
                  )}
                </div>
              </div>
            </div>
          </div>

          {/* Big FIFA/PES Advance Matchday CTA */}
          <div className="border-b border-[var(--border-subtle)] bg-[var(--bg-elevated)]/25 px-4 py-3.5">
            <button
              type="button"
              onClick={prepareNextMatch}
              className="w-full rounded-xl bg-[var(--accent-primary)] px-3.5 py-2.5 text-left text-slate-950 shadow-lg transition hover:opacity-90"
            >
              <div className="flex items-center justify-between">
                <span className="text-[11px] font-black uppercase tracking-wider">
                  Avançar / Jogar
                </span>
                <Play className="h-4 w-4 fill-current" />
              </div>
              <p className="mt-0.5 truncate text-[10px] font-semibold opacity-80">
                {nextFixture && nextOpponent
                  ? `vs ${nextOpponent.name} · ${formatDatePtBr(nextFixture.matchDate)}`
                  : "Encerrar / Nova temporada"}
              </p>
            </button>
          </div>

          {/* Categorized Navigation */}
          <nav className="flex-1 space-y-4 overflow-y-auto px-3 py-3">
            {NAV_GROUPS.map((group) => {
              const items = visibleTabs.filter((t) => t.group === group.key);
              if (items.length === 0) return null;
              return (
                <div key={group.key} className="space-y-1">
                  <p className="px-2.5 text-[9px] font-bold uppercase tracking-widest text-[var(--text-secondary)]">
                    {group.label}
                  </p>
                  {items.map((t) => {
                    const Icon = t.icon;
                    const active = activeTab === t.id;
                    const badgeCount =
                      t.id === "inbox"
                        ? unreadInboxCount
                        : t.id === "awards"
                          ? pendingInterviewCount
                          : 0;
                    return (
                      <button
                        key={t.id}
                        type="button"
                        onClick={() => setActiveTab(t.id)}
                        className={`flex w-full items-center justify-between rounded-xl px-3 py-2 text-xs font-semibold transition ${
                          active
                            ? "bg-[var(--accent-primary)] text-[var(--accent-contrast)] shadow"
                            : "text-[var(--text-secondary)] hover:bg-[var(--bg-elevated)] hover:text-[var(--text-primary)]"
                        }`}
                      >
                        <span className="inline-flex items-center gap-2.5">
                          <Icon className="h-4 w-4" />
                          {t.label}
                        </span>
                        {badgeCount > 0 && (
                          <span
                            className={`rounded-full px-1.5 py-0.5 text-[10px] font-black leading-none ${
                              active
                                ? "bg-slate-950/20 text-slate-950"
                                : "bg-[var(--accent-primary)] text-slate-950"
                            }`}
                          >
                            {badgeCount}
                          </span>
                        )}
                      </button>
                    );
                  })}
                </div>
              );
            })}
          </nav>

          {/* Bottom Club Telemetry & Controls */}
          <div className="space-y-2.5 border-t border-[var(--border-subtle)] p-3 text-[11px]">
            <div className="space-y-1.5 rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-elevated)]/60 p-2.5">
              <div className="flex items-center justify-between">
                <span className="text-[10px] text-[var(--text-secondary)]">Caixa</span>
                <strong className="text-[var(--accent-primary)]">
                  {formatMoney(userClub?.finances.balance ?? 0)}
                </strong>
              </div>
              <div className="space-y-1">
                <div className="flex items-center justify-between text-[10px]">
                  <span className="text-[var(--text-secondary)]">Diretoria</span>
                  <span className="font-bold">{activeSave.boardConfidence}%</span>
                </div>
                <div className="h-1.5 w-full overflow-hidden rounded-full bg-[var(--bg-surface)]">
                  <div
                    className={`h-full transition-all ${
                      activeSave.boardConfidence >= 65
                        ? "bg-emerald-400"
                        : activeSave.boardConfidence >= 40
                          ? "bg-amber-400"
                          : "bg-rose-400"
                    }`}
                    style={{ width: `${activeSave.boardConfidence}%` }}
                  />
                </div>
              </div>
              <div className="space-y-1">
                <div className="flex items-center justify-between text-[10px]">
                  <span className="text-[var(--text-secondary)]">Torcida</span>
                  <span className="font-bold">{fanConfidence}%</span>
                </div>
                <div className="h-1.5 w-full overflow-hidden rounded-full bg-[var(--bg-surface)]">
                  <div
                    className={`h-full transition-all ${
                      fanConfidence >= 65
                        ? "bg-emerald-400"
                        : fanConfidence >= 40
                          ? "bg-amber-400"
                          : "bg-rose-400"
                    }`}
                    style={{ width: `${fanConfidence}%` }}
                  />
                </div>
              </div>
              {creditProfile && (
                <div className="flex items-center justify-between border-t border-[var(--border-subtle)]/60 pt-1.5 text-[10px]">
                  <span className="text-[var(--text-secondary)]">Crédito</span>
                  <span className="font-bold text-[var(--accent-secondary)]">
                    {creditProfile.score} · Nv.{creditProfile.tier.level}
                  </span>
                </div>
              )}
            </div>

            <div className="flex items-center gap-1.5">
              <button
                type="button"
                disabled={exitingCareer}
                onClick={() => void handleExitCareer()}
                className="inline-flex flex-1 items-center justify-center gap-1.5 rounded-lg border border-rose-500/35 bg-[var(--bg-elevated)] py-1.5 text-[10px] font-semibold text-rose-200 transition hover:border-rose-400/70 hover:bg-rose-500/15 disabled:opacity-50"
                title="Salvar e sair da carreira para a Central"
              >
                <LogOut className="h-3.5 w-3.5" />
                {exitingCareer ? "Salvando..." : "Sair da carreira"}
              </button>
              {isAdmin && (
                <Link
                  href="/transfer-manager"
                  className="inline-flex items-center justify-center gap-1 rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-elevated)] px-2.5 py-1.5 text-[10px] font-semibold hover:border-[var(--accent-primary)]"
                  title="Painel Administrativo (base e jogadores)"
                >
                  <ShieldCheck className="h-3.5 w-3.5 text-[var(--accent-secondary)]" />
                  Admin
                </Link>
              )}
            </div>
            <button
              type="button"
              onClick={() => setManualTourNonce((n) => n + 1)}
              className="inline-flex w-full items-center justify-center gap-1.5 rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-elevated)] py-1.5 text-[10px] font-semibold text-[var(--accent-primary)] transition hover:border-[var(--accent-primary)]/60"
              title="Reabrir passo a passo e guia do jogo"
            >
              <Compass className="h-3.5 w-3.5" />
              Guia / Tutorial
            </button>
            <SoundtrackBar compact />
            <ThemeSwitcher />
          </div>
        </aside>

        {/* Main Content Column with Dynamic Football Atmosphere Backdrop */}
        <div className="relative flex min-w-0 flex-1 flex-col">
          {(() => {
            const cap = userClub?.stadiumCapacity ?? 10_000;
            const stadiumLvl =
              cap >= 55_000 ? 5 : cap >= 35_000 ? 4 : cap >= 20_000 ? 3 : cap >= 10_000 ? 2 : 1;
            const backdropUrl =
              activeTab === "squad" || activeTab === "scouting"
                ? "/assets/backgrounds/pitch-tactics.jpg"
                : activeTab === "market" || activeTab === "inbox"
                  ? "/assets/backgrounds/transfer-room.jpg"
                  : activeTab === "finances"
                    ? `/assets/stadiums/level-${stadiumLvl}.jpg`
                    : activeTab === "club_youth"
                      ? "/assets/stadiums/level-2.jpg"
                      : activeTab === "awards" || activeTab === "analytics"
                        ? "/assets/backgrounds/trophy-tunnel.jpg"
                        : "/assets/backgrounds/hero-stadium.jpg";

            return (
              <div
                aria-hidden="true"
                className="pointer-events-none fixed inset-0 z-0 transition-opacity duration-500"
              >
                <div
                  className="absolute inset-0 bg-cover bg-center bg-no-repeat opacity-25"
                  style={{ backgroundImage: `url('${backdropUrl}')` }}
                />
                <div className="absolute inset-0 bg-gradient-to-b from-[var(--bg-canvas)]/78 via-[var(--bg-canvas)]/88 to-[var(--bg-canvas)]/95" />
              </div>
            );
          })()}

          {/* Top Broadcast Ribbon */}
          <header className="sticky top-0 z-30 border-b border-[var(--border-subtle)] bg-[var(--bg-surface)]/90 backdrop-blur">
            <div className="mx-auto flex max-w-7xl items-center justify-between gap-3 px-4 py-2.5 lg:px-6">
              <div className="flex items-center gap-2.5 min-w-0">
                <div className="lg:hidden">
                  <ClubBadge
                    assetKey={userClub?.assetKey}
                    name={userClub?.name ?? "Clube"}
                    primaryColor={userClub?.primaryColor}
                    secondaryColor={userClub?.secondaryColor}
                    size={32}
                  />
                </div>
                <div className="min-w-0">
                  <p className="truncate text-xs font-black lg:text-sm">
                    {visibleTabs.find((t) => t.id === activeTab)?.label ?? "Central do Técnico"}
                  </p>
                  <p className="truncate text-[10px] text-[var(--text-secondary)]">
                    {formatDatePtBr(activeSave.currentDate)} · {leagueBadgeLabel}
                    {userClub?.stadiumNamingRights ? ` · ${userClub.stadiumNamingRights}` : ""}
                  </p>
                </div>
              </div>

              <div className="flex shrink-0 items-center gap-2">
                <div className="hidden items-center gap-3 rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-elevated)]/70 px-3 py-1.5 text-[11px] sm:flex">
                  <span>
                    Caixa:{" "}
                    <strong className="text-[var(--accent-primary)]">
                      {formatMoney(userClub?.finances.balance ?? 0)}
                    </strong>
                  </span>
                  <span className="h-3 w-px bg-[var(--border-subtle)]" />
                  <span>
                    Folha:{" "}
                    <strong>{formatMoney(userClub?.finances.monthlyWageBill ?? 0)}/mês</strong>
                  </span>
                </div>

                <button
                  type="button"
                  onClick={() => setActiveTab("inbox")}
                  className={`relative inline-flex items-center gap-1.5 rounded-xl border px-3 py-1.5 text-xs font-bold transition ${
                    unreadInboxCount > 0
                      ? "border-[var(--accent-primary)]/50 bg-[var(--accent-primary)]/15 text-[var(--accent-primary)]"
                      : "border-[var(--border-subtle)] bg-[var(--bg-elevated)] text-[var(--text-secondary)] hover:text-[var(--text-primary)]"
                  }`}
                  title="Abrir Caixa de Entrada"
                >
                  <Mail className="h-3.5 w-3.5" />
                  <span className="hidden sm:inline">E-mail</span>
                  {unreadInboxCount > 0 && (
                    <span className="rounded-full bg-[var(--accent-primary)] px-1.5 py-0.5 text-[9px] font-black leading-none text-slate-950">
                      {unreadInboxCount}
                    </span>
                  )}
                </button>

                <button
                  type="button"
                  disabled={exitingCareer}
                  onClick={() => void handleExitCareer()}
                  className="inline-flex items-center gap-1.5 rounded-xl border border-rose-500/35 bg-[var(--bg-elevated)] px-3 py-1.5 text-xs font-bold text-rose-200 transition hover:border-rose-400/70 hover:bg-rose-500/15 disabled:opacity-50"
                  title="Salvar e sair da carreira"
                >
                  <LogOut className="h-3.5 w-3.5" />
                  <span className="hidden sm:inline">
                    {exitingCareer ? "Salvando..." : "Sair da carreira"}
                  </span>
                  <span className="sm:hidden">{exitingCareer ? "..." : "Sair"}</span>
                </button>

                <button
                  type="button"
                  onClick={prepareNextMatch}
                  className="inline-flex items-center gap-1.5 rounded-xl bg-[var(--accent-primary)] px-3 py-1.5 text-xs font-bold text-slate-950 lg:hidden"
                >
                  <Play className="h-3.5 w-3.5" />
                  Jogar
                </button>

                <div className="lg:hidden">
                  <ThemeSwitcher />
                </div>
              </div>
            </div>

            {/* Mobile horizontal secondary tabs */}
            <nav className="flex gap-1 overflow-x-auto px-4 pb-2 lg:hidden">
              {visibleTabs.map((t) => {
                const Icon = t.icon;
                const active = activeTab === t.id;
                return (
                  <button
                    key={t.id}
                    type="button"
                    onClick={() => setActiveTab(t.id)}
                    className={`inline-flex shrink-0 items-center gap-1 rounded-lg px-2.5 py-1 text-[11px] font-semibold transition ${
                      active
                        ? "bg-[var(--accent-primary)] text-slate-950"
                        : "text-[var(--text-secondary)] hover:bg-[var(--bg-elevated)]"
                    }`}
                  >
                    <Icon className="h-3 w-3" />
                    {t.label}
                  </button>
                );
              })}
            </nav>
          </header>

          <main
            className={`relative z-10 mx-auto w-full flex-1 px-4 py-5 pb-24 lg:px-6 lg:py-6 lg:pb-8 ${
              activeTab === "squad" ? "max-w-[1440px]" : "max-w-7xl"
            }`}
          >
            {activeTab === "overview" && (
              <LeagueOverviewTab save={activeSave} onPlayNextMatch={prepareNextMatch} />
            )}
            {activeTab === "inbox" && <InboxTab save={activeSave} />}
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
        </div>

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
            Central
          </button>
          <button
            type="button"
            onClick={() => setActiveTab("inbox")}
            className={`relative flex flex-col items-center gap-0.5 text-[10px] font-semibold ${activeTab === "inbox" ? "text-[var(--accent-primary)]" : "text-[var(--text-secondary)]"}`}
          >
            <Mail className="h-4 w-4" />
            E-mail
            {unreadInboxCount > 0 && (
              <span className="absolute -right-2 -top-1 rounded-full bg-[var(--accent-primary)] px-1 text-[8px] font-black text-slate-950">
                {unreadInboxCount}
              </span>
            )}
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
            onClick={() => setActiveTab("squad")}
            className={`flex flex-col items-center gap-0.5 text-[10px] font-semibold ${activeTab === "squad" ? "text-[var(--accent-primary)]" : "text-[var(--text-secondary)]"}`}
          >
            <Users className="h-4 w-4" />
            Elenco
          </button>
          <button
            type="button"
            onClick={() => setActiveTab("market")}
            className={`flex flex-col items-center gap-0.5 text-[10px] font-semibold ${activeTab === "market" ? "text-[var(--accent-primary)]" : "text-[var(--text-secondary)]"}`}
          >
            <ShoppingBag className="h-4 w-4" />
            Mercado
          </button>
        </nav>

        <MatchLiveModal />
        <TutorialOverlay
          activeTab={activeTab}
          onNavigateTab={setActiveTab}
          manualTourNonce={manualTourNonce}
          hasPendingInterview={
            (activeSave.world.pressInterviews ?? []).some((i) => i.status === "pending")
          }
          hasActiveStadiumConstruction={Boolean(
            userClub?.stadiumProfile?.activeProject,
          )}
        />
        <AppToast />
      </div>
    </AuthGate>
  );
}
