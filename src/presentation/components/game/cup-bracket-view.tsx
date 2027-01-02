"use client";

import { Trophy } from "lucide-react";
import type { Club } from "@/domain/entities/club";
import type { Season } from "@/domain/entities/competition";
import type { Fixture } from "@/domain/entities/fixture";
import { ClubBadge } from "@/presentation/components/club-badge";
import {
  isKnockoutStageLabel,
  KNOCKOUT_STAGE_LABELS_PT,
} from "@/presentation/lib/format";

interface CupBracketViewProps {
  readonly fixtures: readonly Fixture[];
  readonly clubs: readonly Club[];
  readonly userClubId: string | null;
  readonly championClubId: string | null;
  readonly competitionName: string;
  readonly season?: Season | null;
  readonly ruleLabel?: string | null;
}

const STAGE_ORDER = [
  "turn1_playoff",
  "turn1_semi",
  "turn1_final",
  "turn2_playoff",
  "turn2_semi",
  "turn2_final",
  "overall_final",
  "repescagem",
  "round_of_32",
  "round_of_16",
  "quarter",
  "semi",
  "third_place",
  "fifth_place",
  "final",
  "secondary_semi",
  "secondary_final",
  "relegation_playoff",
] as const;

export function CupBracketView({
  fixtures,
  clubs,
  userClubId,
  championClubId,
  competitionName,
  season,
  ruleLabel,
}: CupBracketViewProps) {
  const clubById = new Map(clubs.map((c) => [c.id, c]));
  const koFixtures = fixtures.filter((f) => isKnockoutStageLabel(f.stage));
  const st = season?.stateTournament;
  const secondaryEntries = Object.entries(st?.secondaryTrophyWinners ?? {});
  const hasRelegationQuad = Boolean(st?.relegationTable);
  const hasBerths = Boolean(
    st?.berths &&
      (st.berths.copaDoBrasil.length > 0 ||
        st.berths.serieD.length > 0 ||
        st.berths.regionalCup.length > 0),
  );

  if (koFixtures.length === 0 && secondaryEntries.length === 0 && !hasRelegationQuad && !ruleLabel) {
    return null;
  }

  const activeStages = STAGE_ORDER.filter((stage) => koFixtures.some((f) => f.stage === stage));
  const champion = championClubId ? clubById.get(championClubId) : undefined;

  return (
    <div className="space-y-3 rounded-2xl border border-[var(--border-subtle)] bg-[var(--bg-surface)] p-4 shadow">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div>
          <div className="flex items-center gap-2">
            <Trophy className="h-4 w-4 text-amber-400" />
            <h3 className="text-sm font-bold">Chaveamento &amp; Regulamento — {competitionName}</h3>
          </div>
          {ruleLabel && (
            <p className="mt-0.5 text-[11px] text-[var(--text-secondary)]">{ruleLabel}</p>
          )}
        </div>
        {champion && (
          <span className="inline-flex items-center gap-1.5 rounded-full bg-amber-500/20 px-3 py-1 text-[11px] font-bold text-amber-300">
            Campeão: {champion.name}
          </span>
        )}
      </div>

      {secondaryEntries.length > 0 && (
        <div className="flex flex-wrap gap-2 text-[11px]">
          {secondaryEntries.map(([trophyKey, winnerId]) => {
            const winner = clubById.get(winnerId);
            const label =
              trophyKey === "taca_guanabara"
                ? "Taça Guanabara"
                : trophyKey === "trofeu_inconfidencia"
                  ? "Troféu Inconfidência"
                  : trophyKey === "taca_farroupilha"
                    ? "Taça Farroupilha"
                    : trophyKey === "turno_1"
                      ? "1º Turno"
                      : trophyKey === "turno_2"
                        ? "2º Turno"
                        : trophyKey;
            return (
              <span
                key={trophyKey}
                className="inline-flex items-center gap-1 rounded-full border border-emerald-500/30 bg-emerald-500/15 px-2.5 py-0.5 font-semibold text-emerald-300"
              >
                {label}: {winner?.name ?? "—"}
              </span>
            );
          })}
        </div>
      )}

      {activeStages.length > 0 && (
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
                    const legLabel = m.knockoutRule?.legs === 2 ? (m.leg === 2 ? "Volta" : "Ida") : null;

                    return (
                      <div
                        key={m.id}
                        className={`rounded-xl border p-2.5 text-xs ${
                          involvesUser
                            ? "border-[var(--accent-primary)] bg-[var(--accent-primary)]/10"
                            : "border-[var(--border-subtle)] bg-[var(--bg-elevated)]/60"
                        }`}
                      >
                        {legLabel && (
                          <p className="mb-1 text-[9px] font-bold uppercase tracking-wider text-[var(--text-secondary)]">
                            Jogo de {legLabel}
                          </p>
                        )}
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
      )}

      {st?.relegationTable && (
        <div className="rounded-xl border border-rose-500/30 bg-rose-500/5 p-3">
          <p className="mb-2 text-[11px] font-bold uppercase tracking-wider text-rose-300">
            {st.relegationTable.name}
          </p>
          <div className="grid gap-1 text-[11px]">
            {[...st.relegationTable.standings]
              .sort((a, b) => b.points - a.points || b.won - a.won || (b.goalsFor - b.goalsAgainst) - (a.goalsFor - a.goalsAgainst))
              .map((row, idx) => {
                const club = clubById.get(row.clubId);
                const dropped = st.relegatedClubIds.includes(row.clubId);
                return (
                  <div
                    key={row.clubId}
                    className={`flex items-center justify-between rounded-lg px-2 py-1 ${
                      dropped ? "bg-rose-500/20 text-rose-200" : "bg-[var(--bg-elevated)]/60"
                    }`}
                  >
                    <span className="truncate font-semibold">
                      {idx + 1}º {club?.name ?? "Clube"}
                    </span>
                    <span className="font-bold">
                      {row.points} pts · {row.played}J · SG {row.goalsFor - row.goalsAgainst}
                    </span>
                  </div>
                );
              })}
          </div>
        </div>
      )}

      {hasBerths && st?.berths && (
        <div className="flex flex-wrap gap-3 border-t border-[var(--border-subtle)] pt-2 text-[10px] text-[var(--text-secondary)]">
          {st.berths.copaDoBrasil.length > 0 && (
            <span>
              <strong className="text-[var(--text-primary)]">Copa do Brasil:</strong>{" "}
              {st.berths.copaDoBrasil.map((id) => clubById.get(id)?.name ?? id).join(", ")}
            </span>
          )}
          {st.berths.serieD.length > 0 && (
            <span>
              <strong className="text-[var(--text-primary)]">Série D:</strong>{" "}
              {st.berths.serieD.map((id) => clubById.get(id)?.name ?? id).join(", ")}
            </span>
          )}
          {st.berths.regionalCup.length > 0 && (
            <span>
              <strong className="text-[var(--text-primary)]">Copa Regional:</strong>{" "}
              {st.berths.regionalCup.map((id) => clubById.get(id)?.name ?? id).join(", ")}
            </span>
          )}
        </div>
      )}
    </div>
  );
}
