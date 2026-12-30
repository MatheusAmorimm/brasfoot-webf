"use client";

import { Trophy } from "lucide-react";
import type { Club } from "@/domain/entities/club";
import type { Fixture } from "@/domain/entities/fixture";
import {
  isKnockoutStage,
  KNOCKOUT_STAGE_LABELS_PT,
} from "@/domain/services/knockout-engine";
import { ClubBadge } from "@/presentation/components/club-badge";

interface CupBracketViewProps {
  readonly fixtures: readonly Fixture[];
  readonly clubs: readonly Club[];
  readonly userClubId: string | null;
  readonly championClubId: string | null;
  readonly competitionName: string;
}

const STAGE_ORDER = ["round_of_32", "round_of_16", "quarter", "semi", "final"] as const;

export function CupBracketView({
  fixtures,
  clubs,
  userClubId,
  championClubId,
  competitionName,
}: CupBracketViewProps) {
  const clubById = new Map(clubs.map((c) => [c.id, c]));
  const koFixtures = fixtures.filter((f) => isKnockoutStage(f.stage));

  if (koFixtures.length === 0) return null;

  const activeStages = STAGE_ORDER.filter((st) => koFixtures.some((f) => f.stage === st));
  const champion = championClubId ? clubById.get(championClubId) : undefined;

  return (
    <div className="space-y-3 rounded-2xl border border-[var(--border-subtle)] bg-[var(--bg-surface)] p-4 shadow">
      <div className="flex items-center justify-between">
        <div className="flex items-center gap-2">
          <Trophy className="h-4 w-4 text-amber-400" />
          <h3 className="text-sm font-bold">Chaveamento Mata-Mata — {competitionName}</h3>
        </div>
        {champion && (
          <span className="inline-flex items-center gap-1.5 rounded-full bg-amber-500/20 px-3 py-1 text-[11px] font-bold text-amber-300">
            Campeão: {champion.name}
          </span>
        )}
      </div>

      <div className="flex gap-4 overflow-x-auto pb-2">
        {activeStages.map((stage) => {
          const matches = koFixtures.filter((f) => f.stage === stage);
          return (
            <div key={stage} className="min-w-[230px] flex-1 space-y-2">
              <p className="rounded-lg bg-[var(--bg-elevated)] px-3 py-1.5 text-center text-[11px] font-bold uppercase tracking-wider text-[var(--accent-secondary)]">
                {KNOCKOUT_STAGE_LABELS_PT[stage] ?? stage}
              </p>
              <div className="space-y-2">
                {matches.map((m) => {
                  const home = clubById.get(m.homeClubId);
                  const away = clubById.get(m.awayClubId);
                  const involvesUser = m.homeClubId === userClubId || m.awayClubId === userClubId;
                  const hasPens =
                    m.penaltyHomeGoals !== null &&
                    m.penaltyHomeGoals !== undefined &&
                    m.penaltyAwayGoals !== null &&
                    m.penaltyAwayGoals !== undefined;

                  return (
                    <div
                      key={m.id}
                      className={`rounded-xl border p-2.5 text-xs ${
                        involvesUser
                          ? "border-[var(--accent-primary)] bg-[var(--accent-primary)]/10"
                          : "border-[var(--border-subtle)] bg-[var(--bg-elevated)]/60"
                      }`}
                    >
                      <div className="flex items-center justify-between gap-2">
                        <div className="flex min-w-0 items-center gap-1.5">
                          <ClubBadge
                            assetKey={home?.assetKey}
                            name={home?.name ?? "Casa"}
                            primaryColor={home?.primaryColor}
                            secondaryColor={home?.secondaryColor}
                            size={18}
                          />
                          <span className="truncate font-semibold">{home?.name ?? "Casa"}</span>
                        </div>
                        <span className="font-black">
                          {m.status === "played" ? m.homeGoals : "–"}
                        </span>
                      </div>

                      <div className="mt-1.5 flex items-center justify-between gap-2">
                        <div className="flex min-w-0 items-center gap-1.5">
                          <ClubBadge
                            assetKey={away?.assetKey}
                            name={away?.name ?? "Fora"}
                            primaryColor={away?.primaryColor}
                            secondaryColor={away?.secondaryColor}
                            size={18}
                          />
                          <span className="truncate font-semibold">{away?.name ?? "Fora"}</span>
                        </div>
                        <span className="font-black">
                          {m.status === "played" ? m.awayGoals : "–"}
                        </span>
                      </div>

                      {hasPens && (
                        <p className="mt-1 text-center text-[10px] font-bold text-sky-300">
                          Pênaltis: {m.penaltyHomeGoals} x {m.penaltyAwayGoals}
                        </p>
                      )}
                    </div>
                  );
                })}
              </div>
            </div>
          );
        })}
      </div>
    </div>
  );
}

