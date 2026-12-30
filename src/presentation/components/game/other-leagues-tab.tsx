"use client";

import { useMemo, useState } from "react";
import { Globe } from "lucide-react";
import type { GameSave } from "@/domain/entities/save";
import { sortStandings } from "@/domain/services/calendar-scheduler";
import { ClubBadge } from "@/presentation/components/club-badge";
import { CupBracketView } from "@/presentation/components/game/cup-bracket-view";
import { CustomSelect } from "@/presentation/components/ui/custom-select";
import { COMPETITION_LABELS_PT } from "@/presentation/lib/format";

export function OtherLeaguesTab({ save }: { readonly save: GameSave }) {
  const sortedRegions = useMemo(
    () => [...save.world.regions].sort((a, b) => a.name.localeCompare(b.name, "pt-BR")),
    [save.world.regions],
  );
  const [regionId, setRegionId] = useState(sortedRegions[0]?.id ?? "");

  const regionLeagues = useMemo(
    () => save.world.leagues.filter((l) => l.regionId === regionId),
    [save.world.leagues, regionId],
  );
  const [leagueId, setLeagueId] = useState(regionLeagues[0]?.id ?? "");

  const effectiveLeague =
    regionLeagues.find((l) => l.id === leagueId) ?? regionLeagues[0];
  const season = save.world.seasons.find(
    (s) => s.leagueId === effectiveLeague?.id && s.status === "active",
  );
  const clubById = useMemo(
    () => new Map(save.world.clubs.map((c) => [c.id, c])),
    [save.world.clubs],
  );
  const standings = season ? sortStandings(season.standings) : [];

  const handleRegionChange = (nextRegionId: string) => {
    setRegionId(nextRegionId);
    const firstLeague = save.world.leagues.find((l) => l.regionId === nextRegionId);
    setLeagueId(firstLeague?.id ?? "");
  };

  return (
    <div className="space-y-4 rounded-2xl border border-[var(--border-subtle)] bg-[var(--bg-surface)] p-5 shadow">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="flex items-center gap-2">
          <Globe className="h-5 w-5 text-[var(--accent-secondary)]" />
          <div>
            <h2 className="text-base font-bold">Outras Ligas do Mundo</h2>
            <p className="text-xs text-[var(--text-secondary)]">
              Carregamento sob demanda de {sortedRegions.length} país(es) ativos neste save
            </p>
          </div>
        </div>

        <div className="flex flex-wrap gap-2">
          <CustomSelect
            value={regionId}
            onChange={handleRegionChange}
            searchable
            className="w-52"
            options={sortedRegions.map((r) => ({
              value: r.id,
              label: r.name,
              hint: r.calendarType === "annual" ? "Calendário Anual" : "Calendário Europeu",
            }))}
          />
          <CustomSelect
            value={effectiveLeague?.id ?? ""}
            onChange={setLeagueId}
            className="w-60"
            options={regionLeagues.map((l) => ({
              value: l.id,
              label: l.name,
              hint: COMPETITION_LABELS_PT[l.competitionType] ?? l.competitionType,
            }))}
          />
        </div>
      </div>

      {effectiveLeague && (
        <CupBracketView
          fixtures={save.world.fixtures.filter((f) => f.leagueId === effectiveLeague.id)}
          clubs={save.world.clubs}
          userClubId={save.userClubId}
          championClubId={season?.championClubId ?? null}
          competitionName={effectiveLeague.name}
        />
      )}

      {effectiveLeague && (
        <div className="overflow-x-auto">
          <table className="w-full text-left text-xs">
            <thead className="border-b border-[var(--border-subtle)] text-[var(--text-secondary)]">
              <tr>
                <th className="py-2">#</th>
                <th className="py-2">Clube</th>
                <th className="py-2 text-center">J</th>
                <th className="py-2 text-center">V</th>
                <th className="py-2 text-center">E</th>
                <th className="py-2 text-center">D</th>
                <th className="py-2 text-center">GP</th>
                <th className="py-2 text-center">GC</th>
                <th className="py-2 text-right font-bold">PTS</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-[var(--border-subtle)]/50">
              {standings.map((row, idx) => {
                const club = clubById.get(row.clubId);
                return (
                  <tr key={row.clubId} className="hover:bg-[var(--bg-elevated)]/40">
                    <td className="py-2 text-[var(--text-secondary)]">{idx + 1}</td>
                    <td className="py-2">
                      <div className="flex items-center gap-2">
                        <ClubBadge
                          assetKey={club?.assetKey}
                          name={club?.name ?? "Clube"}
                          primaryColor={club?.primaryColor}
                          secondaryColor={club?.secondaryColor}
                          size={22}
                        />
                        <span>{club?.name ?? row.clubId}</span>
                      </div>
                    </td>
                    <td className="py-2 text-center">{row.played}</td>
                    <td className="py-2 text-center">{row.won}</td>
                    <td className="py-2 text-center">{row.drawn}</td>
                    <td className="py-2 text-center">{row.lost}</td>
                    <td className="py-2 text-center">{row.goalsFor}</td>
                    <td className="py-2 text-center">{row.goalsAgainst}</td>
                    <td className="py-2 text-right font-bold">{row.points - row.pointDeduction}</td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      )}
    </div>
  );
}

