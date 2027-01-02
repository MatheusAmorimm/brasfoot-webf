"use client";

import { useMemo, useState } from "react";
import { CalendarPlus, FileText } from "lucide-react";
import type { Fixture } from "@/domain/entities/fixture";
import { WEATHER_LABELS_PT } from "@/domain/types/enums";
import type { GameSave } from "@/domain/entities/save";
import { CupBracketView } from "@/presentation/components/game/cup-bracket-view";
import { MatchLogModal } from "@/presentation/components/game/match-log-modal";
import { CustomSelect } from "@/presentation/components/ui/custom-select";
import { COMPETITION_LABELS_PT, formatDatePtBr } from "@/presentation/lib/format";
import { useGameStore } from "@/presentation/stores/game-store";

function addIsoDays(iso: string, days: number): string {
  const dt = new Date(`${iso}T00:00:00Z`);
  dt.setUTCDate(dt.getUTCDate() + days);
  return dt.toISOString().slice(0, 10);
}

export function CalendarTab({ save }: { readonly save: GameSave }) {
  const dispatchCommand = useGameStore((s) => s.dispatchCommand);
  const [compFilter, setCompFilter] = useState("ALL");
  const [selectedFixture, setSelectedFixture] = useState<Fixture | null>(null);
  const [friendlyOpponentId, setFriendlyOpponentId] = useState("");
  const [friendlyDate, setFriendlyDate] = useState(() => addIsoDays(save.currentDate, 5));
  const clubById = useMemo(
    () => new Map(save.world.clubs.map((c) => [c.id, c])),
    [save.world.clubs],
  );
  const leagueById = useMemo(
    () => new Map(save.world.leagues.map((l) => [l.id, l])),
    [save.world.leagues],
  );

  const userFixtures = useMemo(() => {
    return save.world.fixtures
      .filter((f) => f.homeClubId === save.userClubId || f.awayClubId === save.userClubId)
      .filter((f) => compFilter === "ALL" || f.leagueId === compFilter)
      .sort((a, b) => a.matchDate.localeCompare(b.matchDate));
  }, [save.world.fixtures, save.userClubId, compFilter]);

  const userCompetitions = useMemo(() => {
    const ids = new Set(
      save.world.fixtures
        .filter((f) => f.homeClubId === save.userClubId || f.awayClubId === save.userClubId)
        .map((f) => f.leagueId),
    );
    return save.world.leagues.filter((l) => ids.has(l.id));
  }, [save.world.fixtures, save.world.leagues, save.userClubId]);

  const selectedLeague =
    compFilter !== "ALL" ? leagueById.get(compFilter) : undefined;
  const selectedSeason = selectedLeague
    ? save.world.seasons.find((s) => s.leagueId === selectedLeague.id)
    : undefined;
  const selectedLeagueFixtures = selectedLeague
    ? save.world.fixtures.filter((f) => f.leagueId === selectedLeague.id)
    : [];

  const friendlyOptions = useMemo(
    () =>
      save.world.clubs
        .filter((c) => c.id !== save.userClubId)
        .sort((a, b) => b.reputation - a.reputation || a.name.localeCompare(b.name, "pt-BR"))
        .slice(0, 80)
        .map((c) => ({ value: c.id, label: c.name, hint: `Rep ${c.reputation}` })),
    [save.world.clubs, save.userClubId],
  );

  return (
    <div className="space-y-4">
      {/* Marcar Amistoso (Brasfoot F9) */}
      <div className="flex flex-wrap items-end justify-between gap-3 rounded-2xl border border-[var(--border-subtle)] bg-[var(--bg-surface)] p-4 shadow">
        <div>
          <h3 className="inline-flex items-center gap-1.5 text-sm font-bold">
            <CalendarPlus className="h-4 w-4 text-[var(--accent-primary)]" />
            Marcar Amistoso (F9)
          </h3>
          <p className="text-[11px] text-[var(--text-secondary)]">
            Agende jogos preparatórios em datas livres para ganhar renda e testar o elenco.
          </p>
        </div>
        <div className="flex flex-wrap items-end gap-2">
          <CustomSelect
            value={friendlyOpponentId}
            onChange={setFriendlyOpponentId}
            searchable
            placeholder="Escolha o adversário..."
            className="w-56"
            options={friendlyOptions}
          />
          <input
            type="date"
            value={friendlyDate}
            min={addIsoDays(save.currentDate, 1)}
            onChange={(e) => setFriendlyDate(e.target.value)}
            className="rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-elevated)] px-3 py-2 text-xs"
          />
          <button
            type="button"
            disabled={!friendlyOpponentId || !friendlyDate}
            onClick={() =>
              void dispatchCommand({
                type: "schedule_friendly",
                opponentClubId: friendlyOpponentId,
                matchDate: friendlyDate,
              })
            }
            className="rounded-xl bg-[var(--accent-primary)] px-4 py-2 text-xs font-bold text-slate-950 hover:opacity-90 disabled:opacity-40"
          >
            Agendar
          </button>
        </div>
      </div>

      {selectedLeague && (
        <CupBracketView
          fixtures={selectedLeagueFixtures}
          clubs={save.world.clubs}
          userClubId={save.userClubId}
          championClubId={selectedSeason?.championClubId ?? null}
          competitionName={selectedLeague.name}
          season={selectedSeason}
          ruleLabel={selectedLeague.ruleLabel}
        />
      )}

    <div className="space-y-4 rounded-2xl border border-[var(--border-subtle)] bg-[var(--bg-surface)] p-5 shadow">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h2 className="text-base font-bold">Calendário &amp; Copas</h2>
          <p className="text-xs text-[var(--text-secondary)]">
            {userFixtures.length} partida(s) listada(s) do seu clube
          </p>
        </div>
        <CustomSelect
          value={compFilter}
          onChange={setCompFilter}
          className="w-64"
          options={[
            { value: "ALL", label: "Todas as competições" },
            ...userCompetitions.map((l) => ({
              value: l.id,
              label: l.name,
              hint: COMPETITION_LABELS_PT[l.competitionType] ?? l.competitionType,
            })),
          ]}
        />
      </div>

      <div className="max-h-[520px] overflow-y-auto">
        <table className="w-full text-left text-xs">
          <thead className="sticky top-0 bg-[var(--bg-surface)] text-[var(--text-secondary)]">
            <tr className="border-b border-[var(--border-subtle)]">
              <th className="py-2">Data</th>
              <th className="py-2">Competição</th>
              <th className="py-2 text-right">Mandante</th>
              <th className="py-2 text-center">Placar</th>
              <th className="py-2">Visitante</th>
              <th className="py-2">Clima</th>
              <th className="py-2 text-right">Súmula</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-[var(--border-subtle)]/50">
            {userFixtures.map((f) => {
              const home = clubById.get(f.homeClubId);
              const away = clubById.get(f.awayClubId);
              const comp = leagueById.get(f.leagueId);
              const hasLog =
                f.status === "played" &&
                save.world.matchLogs.some((l) => l.fixtureId === f.id);
              return (
                <tr
                  key={f.id}
                  onClick={() => hasLog && setSelectedFixture(f)}
                  className={`${hasLog ? "cursor-pointer" : ""} hover:bg-[var(--bg-elevated)]/40`}
                >
                  <td className="py-2 text-[var(--text-secondary)]">{formatDatePtBr(f.matchDate)}</td>
                  <td className="py-2">{comp?.name ?? "Competição"}</td>
                  <td className={`py-2 text-right ${f.homeClubId === save.userClubId ? "font-bold text-[var(--accent-primary)]" : ""}`}>
                    {home?.name ?? "Mandante"}
                  </td>
                  <td className="py-2 text-center font-black">
                    {f.status === "played" ? `${f.homeGoals ?? 0} - ${f.awayGoals ?? 0}` : "x"}
                  </td>
                  <td className={`py-2 ${f.awayClubId === save.userClubId ? "font-bold text-[var(--accent-primary)]" : ""}`}>
                    {away?.name ?? "Visitante"}
                  </td>
                  <td className="py-2 text-[var(--text-secondary)]">
                    {f.weather ? `${WEATHER_LABELS_PT[f.weather.type]} (${f.weather.temperatureC}°C)` : "—"}
                  </td>
                  <td className="py-2 text-right">
                    {hasLog ? (
                      <span className="inline-flex items-center gap-1 rounded-md border border-[var(--border-subtle)] bg-[var(--bg-elevated)] px-2 py-0.5 text-[10px] font-semibold text-[var(--accent-secondary)]">
                        <FileText className="h-3 w-3" />
                        Ver
                      </span>
                    ) : (
                      <span className="text-[var(--text-secondary)]">—</span>
                    )}
                  </td>
                </tr>
              );
            })}
          </tbody>
        </table>
      </div>
    </div>

      {selectedFixture && (() => {
        const log = save.world.matchLogs.find((l) => l.fixtureId === selectedFixture.id);
        return log ? (
          <MatchLogModal
            save={save}
            fixture={selectedFixture}
            matchLog={log}
            onClose={() => setSelectedFixture(null)}
          />
        ) : null;
      })()}
    </div>
  );
}

