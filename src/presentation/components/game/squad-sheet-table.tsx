"use client";

import { useMemo, useState } from "react";
import { ArrowDown, ArrowUp } from "lucide-react";
import type { Club } from "@/domain/entities/club";
import type { Player } from "@/domain/entities/player";
import { POSITION_LABELS_PT, type PlayStyle, type Position } from "@/domain/types/enums";
import { formatDatePtBr, formatMoney } from "@/presentation/lib/format";

interface SquadSheetTableProps {
  readonly club: Club;
  readonly squad: readonly Player[];
  readonly starterSet: ReadonlySet<string>;
  readonly benchSet: ReadonlySet<string>;
  readonly currentDate: string;
  readonly isRealistic: boolean;
  readonly onOpenProfile: (player: Player) => void;
  readonly onCycleLayer: (playerId: string) => void;
  readonly onRenew: (player: Player) => void;
  readonly onToggleListing: (playerId: string, listing: "none" | "sale" | "loan") => void;
  readonly onRetirePromote: (playerId: string) => void;
}

type LayerFilter = "all" | "starters" | "bench" | "unlisted";
type SortColumn =
  | "sector"
  | "name"
  | "foot"
  | "overall"
  | "stamina"
  | "wage"
  | "value"
  | "goals"
  | "age"
  | "apps"
  | "assists"
  | "rating";

const SECTOR_META: Readonly<Record<Position, { readonly letter: string; readonly order: number }>> = {
  GOL: { letter: "G", order: 0 },
  LD: { letter: "L", order: 1 },
  LE: { letter: "L", order: 1 },
  ALA: { letter: "L", order: 1 },
  ZAG: { letter: "Z", order: 2 },
  VOL: { letter: "M", order: 3 },
  MC: { letter: "M", order: 3 },
  MEI: { letter: "M", order: 3 },
  MD: { letter: "M", order: 3 },
  ME: { letter: "M", order: 3 },
  PD: { letter: "A", order: 4 },
  PE: { letter: "A", order: 4 },
  SA: { letter: "A", order: 4 },
  ATA: { letter: "A", order: 4 },
};

const PLAYSTYLE_SHORT: Readonly<Record<PlayStyle, string>> = {
  clinical_finisher: "Fin",
  finesse_shot: "Col",
  playmaker: "Arm",
  dribbler: "Dri",
  aerial_threat: "Cab",
  dead_ball: "BPa",
  speedster: "Vel",
  ball_winner: "Des",
  sweeper_keeper: "SGo",
  penalty_saver: "DPe",
  leader: "Lid",
  engine: "Mot",
};

function getCharacteristicsPair(player: Player): string {
  const traits: string[] = [];
  for (const ps of player.playStyles) {
    const label = PLAYSTYLE_SHORT[ps];
    if (label && !traits.includes(label)) traits.push(label);
    if (traits.length === 2) return `${traits[0]}/${traits[1]}`;
  }

  const ranked =
    player.attributes.kind === "goalkeeper"
      ? [
          { code: "Ref", val: player.attributes.reflexes },
          { code: "Col", val: player.attributes.handling },
          { code: "Pul", val: player.attributes.diving },
          { code: "Pos", val: player.attributes.positioning },
          { code: "Rep", val: player.attributes.kicking },
          { code: "SGo", val: player.attributes.speed },
        ]
      : [
          { code: "Fin", val: player.attributes.shooting },
          { code: "Pas", val: player.attributes.passing },
          { code: "Dri", val: player.attributes.dribbling },
          { code: "Vel", val: player.attributes.pace },
          { code: "Mar", val: player.attributes.defending },
          { code: "For", val: player.attributes.physical },
        ];

  ranked.sort((a, b) => b.val - a.val);
  for (const r of ranked) {
    if (!traits.includes(r.code)) traits.push(r.code);
    if (traits.length === 2) break;
  }
  return `${traits[0] ?? "—"} / ${traits[1] ?? "—"}`.replace(" / ", "/");
}

function formatCompactBrasfootMoney(value: number): string {
  if (value >= 1_000_000) {
    const m = value / 1_000_000;
    const text = m >= 10 ? m.toFixed(0) : m.toFixed(1).replace(/\.0$/, "");
    return `${text.replace(".", ",")}M`;
  }
  if (value >= 1_000) {
    const k = value / 1_000;
    const text = k >= 10 ? k.toFixed(0) : k.toFixed(1).replace(/\.0$/, "");
    return `${text.replace(".", ",")} mil`;
  }
  return String(Math.round(value));
}

function getAverageRating(player: Player): number | null {
  if (player.seasonStats.ratingCount <= 0) return null;
  return player.seasonStats.ratingSum / player.seasonStats.ratingCount;
}

export function SquadSheetTable({
  club,
  squad,
  starterSet,
  benchSet,
  currentDate,
  isRealistic,
  onOpenProfile,
  onCycleLayer,
  onRenew,
  onToggleListing,
  onRetirePromote,
}: SquadSheetTableProps) {
  const [layerFilter, setLayerFilter] = useState<LayerFilter>("all");
  const [sortCol, setSortCol] = useState<SortColumn>("sector");
  const [sortAsc, setSortAsc] = useState(true);

  const toggleSort = (col: SortColumn) => {
    if (sortCol === col) {
      setSortAsc((prev) => !prev);
      return;
    }
    setSortCol(col);
    setSortAsc(col === "sector" || col === "name" || col === "age");
  };

  const filtered = useMemo(() => {
    return squad.filter((p) => {
      if (layerFilter === "starters") return starterSet.has(p.id);
      if (layerFilter === "bench") return benchSet.has(p.id);
      if (layerFilter === "unlisted") return !starterSet.has(p.id) && !benchSet.has(p.id);
      return true;
    });
  }, [squad, layerFilter, starterSet, benchSet]);

  const sorted = useMemo(() => {
    const list = [...filtered];
    list.sort((a, b) => {
      let cmp = 0;
      switch (sortCol) {
        case "sector": {
          cmp = SECTOR_META[a.primaryPosition].order - SECTOR_META[b.primaryPosition].order;
          if (cmp === 0) {
            const aLayer = starterSet.has(a.id) ? 0 : benchSet.has(a.id) ? 1 : 2;
            const bLayer = starterSet.has(b.id) ? 0 : benchSet.has(b.id) ? 1 : 2;
            cmp = aLayer - bLayer;
          }
          if (cmp === 0) cmp = b.overall - a.overall;
          break;
        }
        case "name":
          cmp = a.name.localeCompare(b.name, "pt-BR");
          break;
        case "foot":
          cmp = a.preferredFoot.localeCompare(b.preferredFoot);
          break;
        case "overall":
          cmp = a.overall - b.overall;
          break;
        case "stamina":
          cmp = a.stamina - b.stamina;
          break;
        case "wage":
          cmp = a.wage - b.wage;
          break;
        case "value":
          cmp = a.marketValue - b.marketValue;
          break;
        case "goals":
          cmp = a.seasonStats.goals - b.seasonStats.goals;
          break;
        case "age":
          cmp = a.age - b.age;
          break;
        case "apps":
          cmp = a.seasonStats.appearances - b.seasonStats.appearances;
          break;
        case "assists":
          cmp = a.seasonStats.assists - b.seasonStats.assists;
          break;
        case "rating":
          cmp = (getAverageRating(a) ?? -1) - (getAverageRating(b) ?? -1);
          break;
      }
      return sortAsc ? cmp : -cmp;
    });
    return list;
  }, [filtered, sortCol, sortAsc, starterSet, benchSet]);

  const totalWage = squad.reduce((s, p) => s + p.wage, 0);
  const totalValue = squad.reduce((s, p) => s + p.marketValue, 0);
  const avgOvr =
    squad.length > 0 ? Math.round(squad.reduce((s, p) => s + p.overall, 0) / squad.length) : 0;
  const avgAge =
    squad.length > 0 ? (squad.reduce((s, p) => s + p.age, 0) / squad.length).toFixed(1) : "0";

  const renderSortIcon = (col: SortColumn) => {
    if (sortCol !== col) return null;
    return sortAsc ? (
      <ArrowUp className="ml-0.5 inline h-3 w-3 text-[var(--accent-primary)]" />
    ) : (
      <ArrowDown className="ml-0.5 inline h-3 w-3 text-[var(--accent-primary)]" />
    );
  };

  const thClass =
    "cursor-pointer select-none whitespace-nowrap px-2 py-2 font-bold transition hover:text-[var(--text-primary)]";

  return (
    <div className="space-y-3">
      {/* Compact Header Summary & Layer Filter */}
      <div className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-surface)] px-4 py-2.5 text-xs shadow">
        <div className="flex flex-wrap gap-1">
          {(
            [
              { id: "all", label: `Todos (${squad.length})` },
              { id: "starters", label: `Titulares (${starterSet.size})` },
              { id: "bench", label: `Banco (${benchSet.size})` },
              {
                id: "unlisted",
                label: `Não rel. (${Math.max(0, squad.length - starterSet.size - benchSet.size)})`,
              },
            ] as const
          ).map((tab) => (
            <button
              key={tab.id}
              type="button"
              onClick={() => setLayerFilter(tab.id)}
              className={`rounded-lg px-2.5 py-1 text-[11px] font-bold transition ${
                layerFilter === tab.id
                  ? "bg-[var(--accent-primary)] text-slate-950"
                  : "bg-[var(--bg-elevated)] text-[var(--text-secondary)] hover:text-[var(--text-primary)]"
              }`}
            >
              {tab.label}
            </button>
          ))}
        </div>

        <div className="flex flex-wrap items-center gap-4 text-[11px]">
          <span>
            Folha: <strong className="text-amber-300">{formatMoney(totalWage)}/mês</strong>
          </span>
          <span>
            Elenco: <strong className="text-emerald-300">{formatMoney(totalValue)}</strong>
          </span>
          <span>
            OVR Méd: <strong>{avgOvr}</strong>
          </span>
          <span>
            Idade Méd: <strong>{avgAge.replace(".", ",")}</strong>
          </span>
        </div>
      </div>

      {/* Classic Brasfoot Squad Spreadsheet */}
      <div className="overflow-x-auto rounded-2xl border border-[var(--border-subtle)] bg-[var(--bg-surface)] shadow">
        <table className="w-full border-collapse text-left text-[12px]">
          <thead className="border-b border-[var(--border-subtle)] bg-[var(--bg-elevated)]/90 text-[11px] text-[var(--text-secondary)]">
            <tr>
              <th onClick={() => toggleSort("sector")} className={`${thClass} text-center`} title="Posição">
                P{renderSortIcon("sector")}
              </th>
              <th className="w-8 px-1 py-2 text-center" title="Status (cartão / lesão / capitão)">
                ●
              </th>
              <th onClick={() => toggleSort("name")} className={thClass}>
                Nome{renderSortIcon("name")}
              </th>
              <th onClick={() => toggleSort("foot")} className={`${thClass} text-center`} title="Pé preferido">
                L{renderSortIcon("foot")}
              </th>
              <th onClick={() => toggleSort("overall")} className={`${thClass} text-center`} title="Força (Overall)">
                OVR{renderSortIcon("overall")}
              </th>
              <th onClick={() => toggleSort("stamina")} className={`${thClass} min-w-[96px] text-center`}>
                Energia{renderSortIcon("stamina")}
              </th>
              <th onClick={() => toggleSort("wage")} className={`${thClass} text-right`}>
                Salário{renderSortIcon("wage")}
              </th>
              <th onClick={() => toggleSort("value")} className={`${thClass} text-right`}>
                Passe{renderSortIcon("value")}
              </th>
              <th onClick={() => toggleSort("goals")} className={`${thClass} text-center`} title="Gols na temporada">
                G{renderSortIcon("goals")}
              </th>
              <th className="whitespace-nowrap px-2 py-2 font-bold" title="Características principais">
                Car.
              </th>
              <th onClick={() => toggleSort("age")} className={`${thClass} text-center`}>
                Idade{renderSortIcon("age")}
              </th>
              <th onClick={() => toggleSort("apps")} className={`${thClass} text-center`} title="Jogos disputados">
                J{renderSortIcon("apps")}
              </th>
              <th onClick={() => toggleSort("assists")} className={`${thClass} text-center`} title="Assistências">
                A{renderSortIcon("assists")}
              </th>
              <th onClick={() => toggleSort("rating")} className={`${thClass} text-center`} title="Nota Média na temporada">
                NM{renderSortIcon("rating")}
              </th>
              <th className="whitespace-nowrap px-2 py-2 text-right font-bold">
                Ações
              </th>
            </tr>
          </thead>

          <tbody className="divide-y divide-[var(--border-subtle)]/40">
            {sorted.map((p) => {
              const isStarter = starterSet.has(p.id);
              const isBench = benchSet.has(p.id);
              const isInjured = p.injuredUntil !== null && p.injuredUntil > currentDate;
              const isSuspended = p.suspendedMatches > 0;
              const hasYellow = p.seasonStats.yellowCards > 0;
              const isCaptain = club.tactics.captainId === p.id;
              const footLetter =
                p.preferredFoot === "left" ? "E" : p.preferredFoot === "right" ? "D" : "A";
              const avgRating = getAverageRating(p);
              const ratingClass =
                avgRating === null
                  ? "text-[var(--text-secondary)]"
                  : avgRating >= 7.0
                    ? "font-black text-emerald-400"
                    : avgRating < 5.2
                      ? "font-bold text-rose-400"
                      : "text-[var(--text-primary)]";
              const ageClass =
                p.age <= 23
                  ? "font-semibold text-sky-400"
                  : p.age >= 31
                    ? "font-semibold text-rose-400"
                    : "text-[var(--text-primary)]";
              const barColor =
                p.stamina >= 70
                  ? club.primaryColor || "#7f1d1d"
                  : p.stamina >= 45
                    ? "#d97706"
                    : "#dc2626";

              return (
                <tr
                  key={p.id}
                  className={`transition hover:bg-[var(--bg-elevated)]/65 ${
                    isStarter ? "bg-[var(--accent-primary)]/[0.06]" : ""
                  }`}
                >
                  <td
                    className="px-2 py-1.5 text-center font-mono font-bold text-[var(--text-secondary)]"
                    title={POSITION_LABELS_PT[p.primaryPosition]}
                  >
                    {SECTOR_META[p.primaryPosition].letter}
                  </td>

                  <td className="px-1 py-1.5 text-center">
                    <div className="inline-flex items-center justify-center gap-0.5">
                      {isCaptain && (
                        <span
                          className="rounded bg-amber-400 px-1 text-[9px] font-black text-slate-950"
                          title="Capitão"
                        >
                          C
                        </span>
                      )}
                      {isInjured && (
                        <span className="text-[11px] font-black text-rose-500" title="Lesionado">
                          ✚
                        </span>
                      )}
                      {!isInjured && isSuspended && (
                        <span
                          className="inline-block h-3 w-2 rounded-[1px] bg-rose-600"
                          title={`Suspenso (${p.suspendedMatches} jogo(s))`}
                        />
                      )}
                      {!isInjured && !isSuspended && hasYellow && (
                        <span
                          className="inline-block h-3 w-2 rounded-[1px] border border-amber-700 bg-amber-400"
                          title={`${p.seasonStats.yellowCards} cartão(ões) amarelo(s)`}
                        />
                      )}
                    </div>
                  </td>

                  <td className="whitespace-nowrap px-2 py-1.5">
                    <button
                      type="button"
                      onClick={() => onOpenProfile(p)}
                      className={`text-left hover:text-[var(--accent-primary)] hover:underline ${
                        isStarter
                          ? "font-black text-[var(--text-primary)]"
                          : isBench
                            ? "font-medium text-[var(--text-primary)]/90"
                            : "font-normal text-[var(--text-secondary)]"
                      }`}
                    >
                      {p.name}
                    </button>
                  </td>

                  <td className="px-2 py-1.5 text-center font-mono text-[11px] text-[var(--text-secondary)]">
                    {footLetter}
                  </td>

                  <td className="px-2 py-1.5 text-center font-mono font-bold">
                    {p.overall}
                  </td>

                  <td className="px-2 py-1.5">
                    <div
                      className="relative mx-auto h-4 w-[84px] overflow-hidden rounded-sm border border-black/30 bg-slate-900"
                      style={{ height: 16, width: 84 }}
                    >
                      <div
                        className="h-full transition-all"
                        style={{
                          width: `${Math.max(4, Math.min(100, p.stamina))}%`,
                          backgroundColor: barColor,
                        }}
                      />
                      <span className="pointer-events-none absolute inset-0 flex items-center justify-center font-mono text-[10px] font-black text-white drop-shadow-[0_1px_1px_rgba(0,0,0,0.9)]">
                        {p.stamina}%
                      </span>
                    </div>
                  </td>

                  <td className="whitespace-nowrap px-2 py-1.5 text-right font-mono text-[11px]">
                    {formatCompactBrasfootMoney(p.wage)}
                  </td>

                  <td className="whitespace-nowrap px-2 py-1.5 text-right font-mono text-[11px]">
                    {formatCompactBrasfootMoney(p.marketValue)}
                  </td>

                  <td className="px-2 py-1.5 text-center font-mono text-[11px]">
                    {p.seasonStats.goals}
                  </td>

                  <td className="whitespace-nowrap px-2 py-1.5 font-mono text-[11px] text-[var(--text-secondary)]">
                    {getCharacteristicsPair(p)}
                  </td>

                  <td className={`px-2 py-1.5 text-center font-mono text-[11px] ${ageClass}`}>
                    {p.age}
                  </td>

                  <td className="px-2 py-1.5 text-center font-mono text-[11px]">
                    {p.seasonStats.appearances}
                  </td>

                  <td className="px-2 py-1.5 text-center font-mono text-[11px]">
                    {p.seasonStats.assists}
                  </td>

                  <td className={`px-2 py-1.5 text-center font-mono text-[11px] ${ratingClass}`}>
                    {avgRating !== null ? avgRating.toFixed(2).replace(".", ",") : "--"}
                  </td>

                  <td className="whitespace-nowrap px-2 py-1.5 text-right">
                    <div className="inline-flex items-center gap-1">
                      <button
                        type="button"
                        onClick={() => onCycleLayer(p.id)}
                        title="Alternar entre Titular, Banco e Não relacionado"
                        className={`rounded border px-1.5 py-0.5 text-[9px] font-bold uppercase ${
                          isStarter
                            ? "border-[var(--accent-primary)] bg-[var(--accent-primary)] text-slate-950"
                            : isBench
                              ? "border-sky-400/50 bg-sky-500/20 text-sky-300"
                              : "border-[var(--border-subtle)] bg-[var(--bg-elevated)] text-[var(--text-secondary)]"
                        }`}
                      >
                        {isStarter ? "Tit" : isBench ? "Bco" : "NRel"}
                      </button>
                      <button
                        type="button"
                        onClick={() =>
                          onToggleListing(p.id, p.transferListing === "sale" ? "none" : "sale")
                        }
                        className={`rounded border px-1.5 py-0.5 text-[9px] font-bold ${
                          p.transferListing === "sale"
                            ? "border-amber-400 bg-amber-500/20 text-amber-300"
                            : "border-[var(--border-subtle)] bg-[var(--bg-elevated)] text-[var(--text-secondary)] hover:text-white"
                        }`}
                        title="Listar para venda"
                      >
                        V
                      </button>
                      <button
                        type="button"
                        onClick={() =>
                          onToggleListing(p.id, p.transferListing === "loan" ? "none" : "loan")
                        }
                        className={`rounded border px-1.5 py-0.5 text-[9px] font-bold ${
                          p.transferListing === "loan"
                            ? "border-sky-400 bg-sky-500/20 text-sky-300"
                            : "border-[var(--border-subtle)] bg-[var(--bg-elevated)] text-[var(--text-secondary)] hover:text-white"
                        }`}
                        title="Disponibilizar para empréstimo"
                      >
                        E
                      </button>
                      {p.age >= 32 && (
                        <button
                          type="button"
                          onClick={() => onRetirePromote(p.id)}
                          title="Aposentar veterano e promover jovem"
                          className="rounded border border-rose-500/50 bg-rose-500/15 px-1.5 py-0.5 text-[9px] font-bold text-rose-300 hover:bg-rose-500/25"
                        >
                          Apos.
                        </button>
                      )}
                      <button
                        type="button"
                        onClick={() => onRenew(p)}
                        title={`Contrato até ${formatDatePtBr(p.contractEndDate)}`}
                        className="rounded border border-[var(--border-subtle)] bg-[var(--bg-elevated)] px-1.5 py-0.5 text-[9px] font-bold text-emerald-300 hover:border-emerald-400"
                      >
                        {isRealistic ? "Ren." : "+3a"}
                      </button>
                    </div>
                  </td>
                </tr>
              );
            })}
          </tbody>
        </table>
      </div>
    </div>
  );
}
