"use client";

import { useEffect, useRef, useState } from "react";
import type { LiveRoundMatchDto } from "@/application/dtos/game-view.dto";
import type { Club } from "@/domain/entities/club";
import type { MatchEvent } from "@/domain/entities/fixture";
import type { Player } from "@/domain/entities/player";
import { POSITION_LABELS_PT } from "@/domain/types/enums";
import { ClubBadge } from "@/presentation/components/club-badge";

interface MatchClassicViewProps {
  readonly homeClub: Club;
  readonly awayClub: Club;
  readonly homeFormationLabel?: string;
  readonly awayFormationLabel?: string;
  readonly homeStarters: readonly Player[];
  readonly awayStarters: readonly Player[];
  readonly events: readonly MatchEvent[];
  readonly chronologicalEvents: readonly MatchEvent[];
  readonly minute: number;
  readonly homePossession: number;
  readonly homeShots: number;
  readonly awayShots: number;
  readonly homeXg: number;
  readonly awayXg: number;
  readonly currentHomeGoals: number;
  readonly currentAwayGoals: number;
  readonly roundSummary: readonly LiveRoundMatchDto[];
  readonly competitionName: string;
  readonly subsUsed: ReadonlyArray<{
    readonly playerId: string;
    readonly outPlayerId?: string;
    readonly minute: number;
    readonly name: string;
  }>;
  readonly userClubId: string | null;
}

interface PlayerBadges {
  goals: number;
  yellow: number;
  red: number;
  injured: boolean;
}

function computeBadges(
  events: readonly MatchEvent[],
  playerId: string,
  minute: number,
): PlayerBadges {
  const b: PlayerBadges = { goals: 0, yellow: 0, red: 0, injured: false };
  for (const ev of events) {
    if (ev.minute > minute) continue;
    if (ev.playerId !== playerId) continue;
    if (ev.type === "goal") b.goals += 1;
    else if (ev.type === "yellow_card") b.yellow += 1;
    else if (ev.type === "red_card") b.red += 1;
    else if (ev.type === "injury") b.injured = true;
  }
  return b;
}

function TeamLineupColumn({
  club,
  formationLabel,
  starters,
  events,
  minute,
  subInMinuteByPlayerId,
  align,
}: {
  readonly club: Club;
  readonly formationLabel?: string;
  readonly starters: readonly Player[];
  readonly events: readonly MatchEvent[];
  readonly minute: number;
  readonly subInMinuteByPlayerId: ReadonlyMap<string, number>;
  readonly align: "left" | "right";
}) {
  return (
    <div className="h-[430px] overflow-y-auto rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-elevated)]/60 p-3">
      <div
        className={`mb-2.5 flex items-center gap-2 border-b border-[var(--border-subtle)] pb-2 ${
          align === "right" ? "flex-row-reverse text-right" : ""
        }`}
      >
        <ClubBadge
          assetKey={club.assetKey}
          name={club.name}
          primaryColor={club.primaryColor}
          secondaryColor={club.secondaryColor}
          size={22}
        />
        <div className="min-w-0">
          <p className="truncate text-xs font-black">{club.name}</p>
          <p className="text-[10px] text-[var(--text-secondary)]">
            Esquema {formationLabel ?? club.tactics.formation}
          </p>
        </div>
      </div>

      <ul className="space-y-1 text-xs">
        {starters.slice(0, 11).map((p) => {
          const badges = computeBadges(events, p.id, minute);
          const subInMinute = subInMinuteByPlayerId.get(p.id);
          const elapsed = subInMinute !== undefined ? Math.max(0, minute - subInMinute) : minute;
          const drain = Math.round((elapsed / 90) * 34);
          const liveStamina = Math.max(18, Math.min(100, p.stamina - drain));
          const stamColor =
            liveStamina >= 65
              ? "bg-emerald-400"
              : liveStamina >= 42
                ? "bg-amber-400"
                : "bg-rose-400";

          return (
            <li
              key={p.id}
              className="flex items-center justify-between gap-2 rounded-lg bg-[var(--bg-surface)]/80 px-2 py-1"
            >
              <div className="flex min-w-0 flex-1 items-center gap-2">
                <span className="w-8 shrink-0 rounded bg-[var(--bg-elevated)] py-0.5 text-center font-mono text-[9px] font-bold text-[var(--accent-secondary)]">
                  {p.primaryPosition}
                </span>
                <div className="min-w-0 flex-1">
                  <div className="flex items-center gap-1">
                    <span
                      className={`truncate font-semibold ${badges.red > 0 ? "text-rose-400 line-through" : ""}`}
                      title={POSITION_LABELS_PT[p.primaryPosition]}
                    >
                      {p.name}
                    </span>
                    {subInMinute !== undefined && subInMinute <= minute && (
                      <span
                        className="shrink-0 rounded bg-emerald-500/20 px-1 py-px font-mono text-[9px] font-bold text-emerald-300"
                        title={`Entrou aos ${subInMinute}'`}
                      >
                        ↑{subInMinute}&apos;
                      </span>
                    )}
                    {badges.goals > 0 && (
                      <span className="shrink-0 text-[10px] font-black text-emerald-400">
                        {"⚽".repeat(Math.min(3, badges.goals))}
                        {badges.goals > 3 ? `×${badges.goals}` : ""}
                      </span>
                    )}
                    {badges.yellow > 0 && (
                      <span className="h-3 w-2 shrink-0 rounded-[1px] bg-amber-400" title="Cartão amarelo" />
                    )}
                    {badges.red > 0 && (
                      <span className="h-3 w-2 shrink-0 rounded-[1px] bg-rose-500" title="Cartão vermelho" />
                    )}
                    {badges.injured && (
                      <span className="shrink-0 text-[10px] font-black text-rose-400" title="Lesionado">
                        ✚
                      </span>
                    )}
                  </div>
                  <div className="mt-0.5 flex items-center gap-1.5">
                    <div
                      className="h-1 w-14 overflow-hidden rounded-full bg-[var(--bg-elevated)]"
                      style={{ height: 4, width: 56 }}
                    >
                      <div
                        className={`h-full transition-all duration-300 ${stamColor}`}
                        style={{ width: `${liveStamina}%` }}
                      />
                    </div>
                    <span className="text-[9px] text-[var(--text-secondary)]">
                      {liveStamina}%
                    </span>
                  </div>
                </div>
              </div>
              <span className="shrink-0 font-mono text-[11px] font-bold text-[var(--text-secondary)]">
                {p.overall}
              </span>
            </li>
          );
        })}
      </ul>
    </div>
  );
}

function LiveRoundBoard({
  roundSummary,
  competitionName,
  minute,
  currentHomeGoals,
  currentAwayGoals,
}: {
  readonly roundSummary: readonly LiveRoundMatchDto[];
  readonly competitionName: string;
  readonly minute: number;
  readonly currentHomeGoals: number;
  readonly currentAwayGoals: number;
}) {
  const [filterMode, setFilterMode] = useState<"round" | "all">("round");
  const hasOtherCompetitions = roundSummary.some((r) => !r.isSameCompetition);
  const visibleMatches =
    hasOtherCompetitions && filterMode === "round"
      ? roundSummary.filter((r) => r.isSameCompetition)
      : roundSummary;

  const isFinished = minute >= 90;

  return (
    <div className="flex h-full flex-col rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-elevated)]/60 p-3">
      <div className="mb-2.5 flex flex-wrap items-center justify-between gap-2 border-b border-[var(--border-subtle)] pb-2">
        <div className="min-w-0">
          <h3 className="text-xs font-black uppercase tracking-wider text-[var(--text-primary)]">
            Jogos do Dia
          </h3>
          <p className="truncate text-[10px] text-[var(--text-secondary)]">
            {hasOtherCompetitions && filterMode === "all"
              ? "Todas as partidas de hoje"
              : competitionName}
          </p>
        </div>

        <span
          className={`inline-flex shrink-0 items-center gap-1.5 rounded-full border px-2 py-0.5 text-[10px] font-black uppercase tracking-wider ${
            isFinished
              ? "border-[var(--border-subtle)] bg-[var(--bg-surface)] text-[var(--text-secondary)]"
              : "border-emerald-400/50 bg-emerald-500/15 text-emerald-300"
          }`}
        >
          {!isFinished && (
            <span className="h-1.5 w-1.5 animate-pulse rounded-full bg-emerald-400" />
          )}
          {isFinished ? "FINAL" : "AO VIVO"}
        </span>
      </div>

      {hasOtherCompetitions && (
        <div className="mb-2.5 flex items-center gap-1 rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-surface)] p-0.5 text-[10px] font-bold">
          <button
            type="button"
            onClick={() => setFilterMode("round")}
            className={`flex-1 rounded-md px-2 py-1 transition ${
              filterMode === "round"
                ? "bg-[var(--accent-primary)] text-[var(--accent-contrast)]"
                : "text-[var(--text-secondary)] hover:text-[var(--text-primary)]"
            }`}
          >
            Esta Rodada
          </button>
          <button
            type="button"
            onClick={() => setFilterMode("all")}
            className={`flex-1 rounded-md px-2 py-1 transition ${
              filterMode === "all"
                ? "bg-[var(--accent-primary)] text-[var(--accent-contrast)]"
                : "text-[var(--text-secondary)] hover:text-[var(--text-primary)]"
            }`}
          >
            Todos do Dia ({roundSummary.length})
          </button>
        </div>
      )}

      {visibleMatches.length === 0 ? (
        <div className="flex flex-1 items-center justify-center rounded-lg border border-dashed border-[var(--border-subtle)] bg-[var(--bg-surface)]/40 px-4 py-8 text-center text-xs text-[var(--text-secondary)]">
          Nenhum outro jogo agendado hoje.
        </div>
      ) : (
        <ul className="max-h-[220px] space-y-1.5 overflow-y-auto pr-1 text-xs">
          {visibleMatches.map((r) => {
            const goalsSoFar = r.goalEvents.filter((g) => g.minute <= minute);
            let liveHome = 0;
            let liveAway = 0;
            if (r.isUserMatch) {
              liveHome = currentHomeGoals;
              liveAway = currentAwayGoals;
            } else if (isFinished) {
              liveHome = r.homeGoals;
              liveAway = r.awayGoals;
            } else {
              for (const g of goalsSoFar) {
                if (g.side === "home") liveHome += 1;
                else liveAway += 1;
              }
            }

            const recentGoal =
              !isFinished
                ? [...goalsSoFar]
                    .reverse()
                    .find((g) => minute - g.minute <= 2)
                : undefined;

            const showCompTag = filterMode === "all" && !r.isSameCompetition;
            const hasPenalties =
              isFinished && r.penaltyHomeGoals !== null && r.penaltyAwayGoals !== null;

            return (
              <li
                key={r.fixtureId}
                className={`rounded-lg border px-2.5 py-1.5 transition-colors ${
                  recentGoal
                    ? "animate-pulse border-emerald-400/60 bg-emerald-500/15"
                    : r.isUserMatch
                      ? "border-[var(--accent-primary)]/50 bg-[var(--accent-primary)]/10"
                      : "border-[var(--border-subtle)] bg-[var(--bg-surface)]/80"
                }`}
              >
                {(r.isUserMatch || showCompTag) && (
                  <div className="mb-1 flex items-center justify-between gap-2 text-[9px] font-bold uppercase tracking-wider">
                    <span className="truncate text-[var(--text-secondary)]">
                      {showCompTag ? r.competitionName : competitionName}
                    </span>
                    {r.isUserMatch && (
                      <span className="shrink-0 rounded bg-[var(--accent-primary)] px-1.5 py-px text-[var(--accent-contrast)]">
                        SEU JOGO
                      </span>
                    )}
                  </div>
                )}

                <div
                  className="grid grid-cols-[1fr_auto_1fr] items-center gap-2"
                  style={{
                    display: "grid",
                    gridTemplateColumns: "1fr auto 1fr",
                    alignItems: "center",
                    gap: 8,
                  }}
                >
                  <div className="flex min-w-0 items-center justify-end gap-1.5 text-right">
                    <span className="truncate font-semibold">{r.homeName}</span>
                    <ClubBadge
                      assetKey={r.homeAssetKey}
                      name={r.homeName}
                      primaryColor={r.homePrimaryColor}
                      secondaryColor={r.homeSecondaryColor}
                      size={18}
                    />
                  </div>

                  <div
                    className="min-w-[54px] rounded-md bg-slate-950/90 px-2 py-0.5 text-center font-mono text-xs font-black tracking-wide text-amber-400"
                    style={{ backgroundColor: "#020617", minWidth: 54 }}
                  >
                    {liveHome} x {liveAway}
                  </div>

                  <div className="flex min-w-0 items-center justify-start gap-1.5">
                    <ClubBadge
                      assetKey={r.awayAssetKey}
                      name={r.awayName}
                      primaryColor={r.awayPrimaryColor}
                      secondaryColor={r.awaySecondaryColor}
                      size={18}
                    />
                    <span className="truncate font-semibold">{r.awayName}</span>
                  </div>
                </div>

                {recentGoal && (
                  <p className="mt-1 truncate text-center text-[10px] font-black text-emerald-300">
                    ⚽ GOL! {recentGoal.scorerName} ({recentGoal.minute}&apos;)
                  </p>
                )}

                {hasPenalties && (
                  <p className="mt-1 text-center text-[10px] font-bold text-sky-300">
                    Pênaltis: {r.penaltyHomeGoals} x {r.penaltyAwayGoals}
                  </p>
                )}
              </li>
            );
          })}
        </ul>
      )}
    </div>
  );
}

function eventToneClass(type: MatchEvent["type"]): string {
  if (type === "goal") {
    return "border-emerald-400/50 bg-emerald-500/20 font-bold text-emerald-200";
  }
  if (type === "var_review") {
    return "border-fuchsia-400/50 bg-fuchsia-500/20 font-bold text-fuchsia-200";
  }
  if (type === "var_goal_disallowed") {
    return "border-rose-500/50 bg-rose-600/25 font-bold text-rose-200";
  }
  if (type === "var_penalty_awarded" || type === "penalty_awarded") {
    return "border-amber-400/50 bg-amber-500/25 font-bold text-amber-200";
  }
  if (type === "var_foul_card") {
    return "border-orange-400/50 bg-orange-500/25 font-semibold text-orange-200";
  }
  if (type === "penalty_shootout" || type === "penalty_saved") {
    return "border-sky-400/50 bg-sky-500/20 font-bold text-sky-200";
  }
  if (type === "big_chance") {
    return "border-cyan-400/30 bg-cyan-500/12 font-medium text-cyan-100";
  }
  if (type === "substitution") {
    return "border-indigo-400/40 bg-indigo-500/20 text-indigo-200";
  }
  if (type === "offside") {
    return "border-orange-400/35 bg-orange-500/15 text-orange-200";
  }
  if (type === "red_card") {
    return "border-rose-500/40 bg-rose-500/20 text-rose-200";
  }
  if (type === "yellow_card") {
    return "border-amber-400/35 bg-amber-500/15 text-amber-200";
  }
  return "border-[var(--border-subtle)] bg-[var(--bg-surface)]/80 text-[var(--text-primary)]";
}

function FixedEventsFeed({
  chronologicalEvents,
  minute,
}: {
  readonly chronologicalEvents: readonly MatchEvent[];
  readonly minute: number;
}) {
  const scrollRef = useRef<HTMLDivElement | null>(null);

  useEffect(() => {
    const el = scrollRef.current;
    if (!el) return;
    el.scrollTop = el.scrollHeight;
  }, [chronologicalEvents.length]);

  const latestEvent =
    chronologicalEvents.length > 0
      ? chronologicalEvents[chronologicalEvents.length - 1]
      : null;

  return (
    <div className="flex h-[430px] flex-col overflow-hidden rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-elevated)]/75 shadow-inner">
      <div className="flex shrink-0 items-center justify-between gap-2 border-b border-[var(--border-subtle)] px-3 py-2">
        <h3 className="text-[11px] font-black uppercase tracking-wider text-[var(--accent-secondary)]">
          Lance a Lance
        </h3>
        <span className="font-mono text-[10px] font-bold text-[var(--text-secondary)]">
          {chronologicalEvents.length} lance(s) · {minute}&apos;
        </span>
      </div>

      {/* Scrollable chronological history: older events at top, newest appended at bottom */}
      <div
        ref={scrollRef}
        className="min-h-0 flex-1 overflow-y-auto px-2.5 py-2"
      >
        {chronologicalEvents.length === 0 ? (
          <div className="flex h-full items-center justify-center px-4 text-center text-xs text-[var(--text-secondary)]">
            {minute === 0
              ? "Apita o árbitro! Bola rolando no gramado..."
              : "Bola rolando... aguardando os primeiros lances."}
          </div>
        ) : (
          <ul className="space-y-1.5 text-[11px]">
            {chronologicalEvents.map((e, i) => (
              <li
                key={`${e.minute}-${e.type}-${i}`}
                className={`rounded-md border px-2.5 py-1.5 leading-snug ${eventToneClass(e.type)}`}
              >
                <span className="mr-2 font-mono font-black opacity-80">{e.minute}&apos;</span>
                {e.description}
              </li>
            ))}
          </ul>
        )}
      </div>

      {/* Fixed bottom live highlight bar */}
      <div className="shrink-0 border-t border-[var(--border-subtle)] bg-slate-950/60 px-3 py-2 text-[11px]">
        <div className="flex items-center gap-2">
          <span className="shrink-0 rounded bg-slate-900 px-1.5 py-0.5 font-mono text-[10px] font-black text-amber-400">
            {latestEvent ? `${latestEvent.minute}'` : `${minute}'`}
          </span>
          <span className="min-w-0 flex-1 truncate text-[var(--text-secondary)]">
            {minute >= 90
              ? "Apito final! Confira o resumo da partida."
              : minute === 45
                ? "Intervalo! Equipes descem para o vestiário."
                : latestEvent
                  ? latestEvent.description
                  : "Aguardando as próximas emoções..."}
          </span>
        </div>
      </div>
    </div>
  );
}

export function MatchClassicView({
  homeClub,
  awayClub,
  homeFormationLabel,
  awayFormationLabel,
  homeStarters,
  awayStarters,
  events,
  chronologicalEvents,
  minute,
  homePossession,
  homeShots,
  awayShots,
  homeXg,
  awayXg,
  currentHomeGoals,
  currentAwayGoals,
  roundSummary,
  competitionName,
  subsUsed,
  userClubId,
}: MatchClassicViewProps) {
  // Subtle dynamic pressure oscillation around real homePossession
  const momentumShift = Math.round(Math.sin(minute * 0.35) * 9);
  const homePressure = Math.max(25, Math.min(75, homePossession + momentumShift));
  const awayPressure = 100 - homePressure;

  const userSubs = subsUsed.filter((s) => s.minute <= minute);
  const subInMinuteByPlayerId = new Map<string, number>();
  for (const s of userSubs) {
    subInMinuteByPlayerId.set(s.playerId, s.minute);
  }

  return (
    <div className="space-y-3">
      {/* Live Pressure Bar + Compact Match Stats */}
      <div className="rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-elevated)]/60 p-3">
        <div className="mb-1.5 flex items-center justify-between text-[11px] font-bold">
          <span className="truncate">{homeClub.name} ({homePressure}%)</span>
          <span className="text-[10px] uppercase tracking-wider text-[var(--text-secondary)]">
            Pressão ao Vivo
          </span>
          <span className="truncate">{awayClub.name} ({awayPressure}%)</span>
        </div>
        <div className="flex h-2.5 w-full overflow-hidden rounded-full bg-slate-900">
          <div
            className="h-full transition-all duration-300"
            style={{
              width: `${homePressure}%`,
              backgroundColor: homeClub.primaryColor || "#16a34a",
            }}
          />
          <div
            className="h-full transition-all duration-300"
            style={{
              width: `${awayPressure}%`,
              backgroundColor: awayClub.primaryColor || "#38bdf8",
            }}
          />
        </div>

        <div className="mt-3 grid grid-cols-3 gap-2 border-t border-[var(--border-subtle)]/70 pt-2.5 text-center text-xs">
          <div>
            <p className="text-[10px] uppercase text-[var(--text-secondary)]">Posse de Bola</p>
            <p className="font-black">
              {homePossession}% <span className="text-[var(--text-secondary)]">/</span>{" "}
              {100 - homePossession}%
            </p>
          </div>
          <div>
            <p className="text-[10px] uppercase text-[var(--text-secondary)]">Finalizações</p>
            <p className="font-black">
              {homeShots} <span className="text-[var(--text-secondary)]">x</span> {awayShots}
            </p>
          </div>
          <div>
            <p className="text-[10px] uppercase text-[var(--text-secondary)]">xG Esperado</p>
            <p className="font-black text-[var(--accent-secondary)]">
              {homeXg.toFixed(2)} <span className="text-[var(--text-secondary)]">x</span>{" "}
              {awayXg.toFixed(2)}
            </p>
          </div>
        </div>
      </div>

      {/* Main 3-Column Stage: Home Lineup | Fixed-Height Events Feed | Away Lineup */}
      <div className="grid gap-3 lg:grid-cols-[minmax(220px,1fr)_minmax(310px,1.25fr)_minmax(220px,1fr)]">
        <TeamLineupColumn
          club={homeClub}
          formationLabel={homeFormationLabel}
          starters={homeStarters}
          events={events}
          minute={minute}
          subInMinuteByPlayerId={subInMinuteByPlayerId}
          align="left"
        />

        <FixedEventsFeed
          chronologicalEvents={chronologicalEvents}
          minute={minute}
        />

        <TeamLineupColumn
          club={awayClub}
          formationLabel={awayFormationLabel}
          starters={awayStarters}
          events={events}
          minute={minute}
          subInMinuteByPlayerId={subInMinuteByPlayerId}
          align="right"
        />
      </div>

      {/* Jogos do Dia below with controlled height */}
      <LiveRoundBoard
        roundSummary={roundSummary}
        competitionName={competitionName}
        minute={minute}
        currentHomeGoals={currentHomeGoals}
        currentAwayGoals={currentAwayGoals}
      />

      {userSubs.length > 0 && (
        <div className="rounded-xl border border-indigo-500/30 bg-indigo-500/10 px-3 py-2 text-[11px] text-indigo-200">
          <strong>Substituições realizadas ({userClubId === homeClub.id ? homeClub.name : awayClub.name}):</strong>{" "}
          {userSubs.map((s) => `${s.name} (${s.minute}')`).join(" · ")}
        </div>
      )}
    </div>
  );
}
