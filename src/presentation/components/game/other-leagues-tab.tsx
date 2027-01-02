"use client";

import { useMemo, useState } from "react";
import { Award, Flag, Globe, Trophy } from "lucide-react";
import type { Player } from "@/domain/entities/player";
import type { GameSave } from "@/domain/entities/save";
import { ClubBadge } from "@/presentation/components/club-badge";
import { CupBracketView } from "@/presentation/components/game/cup-bracket-view";
import { PlayerProfileModal } from "@/presentation/components/game/player-profile-modal";
import { CountryFlag } from "@/presentation/components/ui/asset-image";
import { CustomSelect } from "@/presentation/components/ui/custom-select";
import {
  COMPETITION_LABELS_PT,
  formatDatePtBr,
  KNOCKOUT_STAGE_LABELS_PT,
} from "@/presentation/lib/format";
import { resolveStandingsZones } from "@/presentation/lib/standings-zones";
import { useGameStore } from "@/presentation/stores/game-store";

type SubView = "standings" | "scorers" | "champions" | "international";

export function OtherLeaguesTab({ save }: { readonly save: GameSave }) {
  const gameView = useGameStore((s) => s.gameView);
  const sortedRegions = useMemo(
    () => [...save.world.regions].sort((a, b) => a.name.localeCompare(b.name, "pt-BR")),
    [save.world.regions],
  );
  const [regionId, setRegionId] = useState(sortedRegions[0]?.id ?? "");
  const [subView, setSubView] = useState<SubView>("standings");
  const [profilePlayer, setProfilePlayer] = useState<Player | null>(null);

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
  const standings = season
    ? (gameView?.sortedStandingsBySeasonId[season.id] ?? season.standings)
    : [];
  const zones = resolveStandingsZones(effectiveLeague, standings.length);

  const leagueScorers = useMemo(() => {
    if (!effectiveLeague) return [];
    const clubIds = new Set(
      effectiveLeague.competitionType === "state_cup"
        ? save.world.clubs
            .filter((c) => c.stateLeagueId === effectiveLeague.id)
            .map((c) => c.id)
        : effectiveLeague.competitionType === "league"
          ? save.world.clubs
              .filter((c) => c.leagueId === effectiveLeague.id)
              .map((c) => c.id)
          : season?.standings.map((s) => s.clubId) ?? [],
    );
    return save.world.players
      .filter((p) => p.clubId !== null && clubIds.has(p.clubId) && p.seasonStats.goals > 0)
      .sort(
        (a, b) =>
          b.seasonStats.goals - a.seasonStats.goals ||
          b.seasonStats.assists - a.seasonStats.assists,
      )
      .slice(0, 20);
  }, [effectiveLeague, save.world.clubs, save.world.players, season]);

  const pastChampions = useMemo(() => {
    if (!effectiveLeague) return [];
    return save.world.seasons
      .filter(
        (s) =>
          s.leagueId === effectiveLeague.id &&
          s.status === "completed" &&
          s.championClubId !== null,
      )
      .sort((a, b) => b.seasonNumber - a.seasonNumber);
  }, [effectiveLeague, save.world.seasons]);

  const intlTournaments = save.world.internationalTournaments ?? [];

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
            <h2 className="text-base font-bold">Outras Ligas &amp; Seleções</h2>
            <p className="text-xs text-[var(--text-secondary)]">
              Acompanhamento sob demanda de {sortedRegions.length} país(es) e torneios internacionais
            </p>
          </div>
        </div>

        <div className="flex flex-wrap gap-1.5 text-xs">
          {(
            [
              { id: "standings", label: "Classificação", icon: Trophy },
              { id: "scorers", label: "Artilheiros", icon: Award },
              { id: "champions", label: "Campeões", icon: Trophy },
              { id: "international", label: "Seleções", icon: Flag },
            ] as const
          ).map(({ id, label, icon: Icon }) => (
            <button
              key={id}
              type="button"
              onClick={() => setSubView(id)}
              className={`inline-flex items-center gap-1.5 rounded-lg border px-3 py-1.5 font-semibold transition ${
                subView === id
                  ? "border-[var(--accent-primary)] bg-[var(--accent-primary)] text-[var(--accent-contrast)]"
                  : "border-[var(--border-subtle)] bg-[var(--bg-elevated)] text-[var(--text-secondary)] hover:text-[var(--text-primary)]"
              }`}
            >
              <Icon className="h-3.5 w-3.5" />
              {label}
            </button>
          ))}
        </div>
      </div>

      {subView !== "international" && (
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
      )}

      {subView === "standings" && effectiveLeague && (
        <>
          <CupBracketView
            fixtures={save.world.fixtures.filter((f) => f.leagueId === effectiveLeague.id)}
            clubs={save.world.clubs}
            userClubId={save.userClubId}
            championClubId={season?.championClubId ?? null}
            competitionName={effectiveLeague.name}
            season={season ?? null}
            ruleLabel={effectiveLeague.ruleLabel ?? null}
          />
          <div className="overflow-x-auto">
            <table className="w-full text-left text-xs">
              <thead className="border-b border-[var(--border-subtle)] text-[var(--text-secondary)]">
                <tr>
                  <th className="py-2 pl-2 pr-2">#</th>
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
                  const pos = idx + 1;
                  const zone = zones.getRowZone(pos);
                  const markerClass =
                    zone === "relegate"
                      ? "border-l-[3px] border-l-rose-500"
                      : zone === "qualify"
                        ? "border-l-[3px] border-l-emerald-500"
                        : "border-l-[3px] border-l-transparent";
                  const posClass =
                    zone === "relegate"
                      ? "font-bold text-rose-400"
                      : zone === "qualify"
                        ? "font-bold text-emerald-400"
                        : "text-[var(--text-secondary)]";
                  return (
                    <tr
                      key={row.clubId}
                      className={`${markerClass} hover:bg-[var(--bg-elevated)]/40`}
                    >
                      <td className={`py-2 pl-2 pr-2 ${posClass}`}>{pos}</td>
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
                      <td className="py-2 text-right font-bold">
                        {row.points - row.pointDeduction}
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
          {zones.legend.length > 0 && (
            <div className="mt-2 flex flex-wrap items-center gap-x-4 gap-y-1.5 border-t border-[var(--border-subtle)]/60 pt-2.5 text-[11px] text-[var(--text-secondary)]">
              {zones.legend.map((item) => (
                <span key={item.label} className="inline-flex items-center gap-1.5">
                  <span
                    className={`h-2.5 w-2.5 rounded-full ${
                      item.kind === "qualify" ? "bg-emerald-500" : "bg-rose-500"
                    }`}
                  />
                  {item.label}
                </span>
              ))}
            </div>
          )}
        </>
      )}

      {subView === "scorers" && (
        <div className="overflow-x-auto">
          {leagueScorers.length === 0 ? (
            <p className="py-8 text-center text-xs text-[var(--text-secondary)]">
              Nenhum gol registrado ainda nesta competição.
            </p>
          ) : (
            <table className="w-full text-left text-xs">
              <thead className="border-b border-[var(--border-subtle)] text-[var(--text-secondary)]">
                <tr>
                  <th className="py-2">#</th>
                  <th className="py-2">Jogador</th>
                  <th className="py-2">Clube</th>
                  <th className="py-2 text-center">J</th>
                  <th className="py-2 text-center">Assist.</th>
                  <th className="py-2 text-right font-bold">Gols</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[var(--border-subtle)]/50">
                {leagueScorers.map((p, idx) => (
                  <tr key={p.id} className="hover:bg-[var(--bg-elevated)]/40">
                    <td className="py-2 text-[var(--text-secondary)]">{idx + 1}</td>
                    <td className="py-2">
                      <button
                        type="button"
                        onClick={() => setProfilePlayer(p)}
                        className="font-semibold hover:text-[var(--accent-primary)] hover:underline"
                      >
                        {p.name}
                      </button>
                    </td>
                    <td className="py-2 text-[var(--text-secondary)]">
                      {clubById.get(p.clubId ?? "")?.name ?? "—"}
                    </td>
                    <td className="py-2 text-center">{p.seasonStats.appearances}</td>
                    <td className="py-2 text-center">{p.seasonStats.assists}</td>
                    <td className="py-2 text-right font-black text-[var(--accent-primary)]">
                      {p.seasonStats.goals}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          )}
        </div>
      )}

      {subView === "champions" && (
        <div>
          {pastChampions.length === 0 ? (
            <p className="py-8 text-center text-xs text-[var(--text-secondary)]">
              Conclua uma temporada para registrar os campeões desta competição.
            </p>
          ) : (
            <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
              {pastChampions.map((s) => {
                const champ = s.championClubId ? clubById.get(s.championClubId) : undefined;
                return (
                  <div
                    key={s.id}
                    className="flex items-center gap-3 rounded-xl border border-amber-500/30 bg-amber-500/10 p-3 text-xs"
                  >
                    <ClubBadge
                      assetKey={champ?.assetKey}
                      name={champ?.name ?? "Campeão"}
                      primaryColor={champ?.primaryColor}
                      secondaryColor={champ?.secondaryColor}
                      size={32}
                    />
                    <div>
                      <p className="font-bold text-amber-300">{champ?.name ?? "Campeão"}</p>
                      <p className="text-[11px] text-[var(--text-secondary)]">
                        Temporada {s.label}
                      </p>
                    </div>
                  </div>
                );
              })}
            </div>
          )}
        </div>
      )}

      {subView === "international" && (
        <div className="space-y-4">
          {intlTournaments.length === 0 ? (
            <p className="py-8 text-center text-xs text-[var(--text-secondary)]">
              Ative mais países para disputar Copa América, Eurocopa e Copa do Mundo de Seleções.
            </p>
          ) : (
            intlTournaments.map((t) => {
              const teamByCode = new Map(t.teams.map((tm) => [tm.countryCode, tm]));
              const champTeam = t.championCountryCode
                ? teamByCode.get(t.championCountryCode)
                : undefined;
              return (
                <section
                  key={t.id}
                  className="space-y-3 rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-elevated)]/45 p-4"
                >
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <div>
                      <h3 className="text-sm font-black">{t.name}</h3>
                      <p className="text-[11px] text-[var(--text-secondary)]">
                        {t.teams.length} seleções · {t.status === "completed" ? "Encerrado" : "Em andamento"}
                      </p>
                    </div>
                    {champTeam && (
                      <span className="inline-flex items-center gap-1.5 rounded-full border border-amber-500/40 bg-amber-500/15 px-3 py-1 text-[11px] font-bold text-amber-300">
                        <CountryFlag code={champTeam.countryCode} name={champTeam.name} size={16} />
                        Campeã: {champTeam.name}
                      </span>
                    )}
                  </div>
                  <div className="grid gap-2 text-xs sm:grid-cols-2 lg:grid-cols-3">
                    {t.fixtures.map((f) => {
                      const h = teamByCode.get(f.homeCountryCode)?.name ?? f.homeCountryCode;
                      const a = teamByCode.get(f.awayCountryCode)?.name ?? f.awayCountryCode;
                      return (
                        <div
                          key={f.id}
                          className="rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-surface)] px-3 py-2"
                        >
                          <div className="mb-1 flex justify-between text-[10px] text-[var(--text-secondary)]">
                            <span>{KNOCKOUT_STAGE_LABELS_PT[f.stage] ?? f.stage}</span>
                            <span>{formatDatePtBr(f.matchDate)}</span>
                          </div>
                          <div className="flex items-center justify-between gap-1 font-semibold">
                            <span className="inline-flex min-w-0 items-center gap-1 truncate">
                              <CountryFlag code={f.homeCountryCode} name={h} size={16} />
                              <span className="truncate">{h}</span>
                            </span>
                            <span className="mx-1 shrink-0 font-black text-[var(--accent-primary)]">
                              {f.status === "played"
                                ? `${f.homeGoals ?? 0} x ${f.awayGoals ?? 0}`
                                : "x"}
                            </span>
                            <span className="inline-flex min-w-0 items-center justify-end gap-1 truncate text-right">
                              <span className="truncate">{a}</span>
                              <CountryFlag code={f.awayCountryCode} name={a} size={16} />
                            </span>
                          </div>
                          {f.penaltyHomeGoals !== null && f.penaltyAwayGoals !== null && (
                            <p className="mt-0.5 text-center text-[10px] text-sky-300">
                              Pên.: {f.penaltyHomeGoals} x {f.penaltyAwayGoals}
                            </p>
                          )}
                        </div>
                      );
                    })}
                  </div>
                </section>
              );
            })
          )}
        </div>
      )}

      {profilePlayer && (
        <PlayerProfileModal
          save={save}
          player={profilePlayer}
          onClose={() => setProfilePlayer(null)}
        />
      )}
    </div>
  );
}
