"use client";

import type { Club } from "@/domain/entities/club";
import type { MatchEvent } from "@/domain/entities/fixture";
import type { Player } from "@/domain/entities/player";
import { POSITION_LABELS_PT } from "@/domain/types/enums";

interface MatchClassicViewProps {
  readonly homeClub: Club;
  readonly awayClub: Club;
  readonly homeStarters: readonly Player[];
  readonly awayStarters: readonly Player[];
  readonly events: readonly MatchEvent[];
  readonly minute: number;
  readonly homePossession: number;
  readonly subsUsed: ReadonlyArray<{
    readonly playerId: string;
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
  starters,
  events,
  minute,
  align,
}: {
  readonly club: Club;
  readonly starters: readonly Player[];
  readonly events: readonly MatchEvent[];
  readonly minute: number;
  readonly align: "left" | "right";
}) {
  return (
    <div className="rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-elevated)]/60 p-3">
      <div
        className={`mb-2.5 flex items-center gap-2 border-b border-[var(--border-subtle)] pb-2 ${
          align === "right" ? "flex-row-reverse text-right" : ""
        }`}
      >
        <span
          className="h-3.5 w-3.5 shrink-0 rounded-full border border-white/40"
          style={{ backgroundColor: club.primaryColor || "#16a34a" }}
        />
        <div className="min-w-0">
          <p className="truncate text-xs font-black">{club.name}</p>
          <p className="text-[10px] text-[var(--text-secondary)]">
            Esquema {club.tactics.formation}
          </p>
        </div>
      </div>

      <ul className="space-y-1.5 text-xs">
        {starters.slice(0, 11).map((p) => {
          const badges = computeBadges(events, p.id, minute);
          const drain = Math.round((minute / 90) * 34);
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
              className="flex items-center justify-between gap-2 rounded-lg bg-[var(--bg-surface)]/80 px-2.5 py-1.5"
            >
              <div className="flex min-w-0 flex-1 items-center gap-2">
                <span className="w-8 shrink-0 rounded bg-[var(--bg-elevated)] py-0.5 text-center font-mono text-[9px] font-bold text-[var(--accent-secondary)]">
                  {p.primaryPosition}
                </span>
                <div className="min-w-0 flex-1">
                  <div className="flex items-center gap-1.5">
                    <span
                      className={`truncate font-semibold ${badges.red > 0 ? "text-rose-400 line-through" : ""}`}
                      title={POSITION_LABELS_PT[p.primaryPosition]}
                    >
                      {p.name}
                    </span>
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
                    <div className="h-1 w-16 overflow-hidden rounded-full bg-[var(--bg-elevated)]">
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

export function MatchClassicView({
  homeClub,
  awayClub,
  homeStarters,
  awayStarters,
  events,
  minute,
  homePossession,
  subsUsed,
  userClubId,
}: MatchClassicViewProps) {
  // Subtle dynamic pressure oscillation around real homePossession
  const momentumShift = Math.round(Math.sin(minute * 0.35) * 9);
  const homePressure = Math.max(25, Math.min(75, homePossession + momentumShift));
  const awayPressure = 100 - homePressure;

  const userSubs = subsUsed.filter((s) => s.minute <= minute);

  return (
    <div className="space-y-3">
      {/* Live Pressure Bar */}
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
      </div>

      {/* Side-by-side Classic Brasfoot Lineups */}
      <div className="grid gap-3 md:grid-cols-2">
        <TeamLineupColumn
          club={homeClub}
          starters={homeStarters}
          events={events}
          minute={minute}
          align="left"
        />
        <TeamLineupColumn
          club={awayClub}
          starters={awayStarters}
          events={events}
          minute={minute}
          align="right"
        />
      </div>

      {userSubs.length > 0 && (
        <div className="rounded-xl border border-indigo-500/30 bg-indigo-500/10 px-3 py-2 text-[11px] text-indigo-200">
          <strong>Substituições realizadas ({userClubId === homeClub.id ? homeClub.name : awayClub.name}):</strong>{" "}
          {userSubs.map((s) => `${s.name} (${s.minute}')`).join(" · ")}
        </div>
      )}
    </div>
  );
}

