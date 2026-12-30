"use client";

import { useEffect } from "react";
import Link from "next/link";
import {
  ArrowLeftRight,
  Calendar,
  Globe,
  Home,
  Play,
  Shield,
  ShoppingBag,
  Trophy,
  Users,
} from "lucide-react";
import { AppToast } from "@/presentation/components/app-toast";
import { ClubBadge } from "@/presentation/components/club-badge";
import { CalendarTab } from "@/presentation/components/game/calendar-tab";
import { LeagueOverviewTab } from "@/presentation/components/game/league-overview-tab";
import { MarketTab } from "@/presentation/components/game/market-tab";
import { OtherLeaguesTab } from "@/presentation/components/game/other-leagues-tab";
import { SquadTacticsTab } from "@/presentation/components/game/squad-tactics-tab";
import { MatchLiveModal } from "@/presentation/components/match/match-live-modal";
import { ThemeSwitcher } from "@/presentation/components/theme-switcher";
import { formatDatePtBr, formatMoney } from "@/presentation/lib/format";
import { useGameStore, type GameTab } from "@/presentation/stores/game-store";

const TABS: ReadonlyArray<{ id: GameTab; label: string; icon: typeof Trophy }> = [
  { id: "overview", label: "Visão Geral", icon: Trophy },
  { id: "squad", label: "Elenco & Tática", icon: Users },
  { id: "market", label: "Mercado", icon: ShoppingBag },
  { id: "calendar", label: "Calendário & Copas", icon: Calendar },
  { id: "other_leagues", label: "Outras Ligas", icon: Globe },
];

export function GameShell() {
  const initApp = useGameStore((s) => s.initApp);
  const initialized = useGameStore((s) => s.initialized);
  const activeSave = useGameStore((s) => s.activeSave);
  const activeTab = useGameStore((s) => s.activeTab);
  const setActiveTab = useGameStore((s) => s.setActiveTab);
  const prepareNextMatch = useGameStore((s) => s.prepareNextMatch);

  useEffect(() => {
    void initApp();
  }, [initApp]);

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
  const userLeague = activeSave.world.leagues.find((l) => l.id === userClub?.leagueId);

  return (
    <div className="min-h-screen bg-[var(--bg-canvas)] text-[var(--text-primary)]">
      <header className="sticky top-0 z-30 border-b border-[var(--border-subtle)] bg-[var(--bg-surface)]/95 backdrop-blur">
        <div className="mx-auto flex max-w-7xl flex-wrap items-center justify-between gap-3 px-5 py-3">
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
              </div>
              <p className="text-[11px] text-[var(--text-secondary)]">
                {userLeague?.name ?? "Liga"} · {formatDatePtBr(activeSave.currentDate)} ·{" "}
                <strong className="text-[var(--accent-primary)]">
                  {formatMoney(userClub?.finances.balance ?? 0)}
                </strong>{" "}
                · Diretoria {activeSave.boardConfidence}%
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
            <Link
              href="/transfer-manager"
              className="inline-flex items-center gap-1 rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-elevated)] px-2.5 py-2 text-xs hover:border-[var(--accent-primary)]"
              title="Gerenciar transferências da base"
            >
              <ArrowLeftRight className="h-3.5 w-3.5" />
            </Link>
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

        <nav className="mx-auto flex max-w-7xl gap-1 overflow-x-auto px-5 pb-2">
          {TABS.map((t) => {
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

      <main className="mx-auto max-w-7xl px-5 py-6">
        {activeTab === "overview" && (
          <LeagueOverviewTab save={activeSave} onPlayNextMatch={prepareNextMatch} />
        )}
        {activeTab === "squad" && <SquadTacticsTab save={activeSave} />}
        {activeTab === "market" && <MarketTab save={activeSave} />}
        {activeTab === "calendar" && <CalendarTab save={activeSave} />}
        {activeTab === "other_leagues" && <OtherLeaguesTab save={activeSave} />}
      </main>

      <MatchLiveModal />
      <AppToast />
    </div>
  );
}

