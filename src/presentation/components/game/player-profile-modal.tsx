"use client";

import { useMemo } from "react";
import { Award, TrendingUp, X } from "lucide-react";
import {
  CartesianGrid,
  Line,
  LineChart,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from "recharts";
import type { Player } from "@/domain/entities/player";
import type { GameSave } from "@/domain/entities/save";
import { POSITION_LABELS_PT } from "@/domain/types/enums";
import { AwardBadgeIcon, CountryFlag } from "@/presentation/components/ui/asset-image";
import {
  formatDatePtBr,
  formatMoney,
  getPositionBadgeClass,
  PLAY_STYLE_LABELS_PT,
} from "@/presentation/lib/format";

const AWARD_LABELS_PT: Readonly<Record<string, string>> = {
  ballon_dor: "Bola de Ouro",
  fifa_the_best: "FIFA The Best",
  puskas: "Prêmio Puskás",
  golden_shoe: "Chuteira de Ouro",
  league_mvp: "Craque do Campeonato",
  top_scorer: "Artilheiro",
  top_assister: "Garçom",
  golden_glove: "Luva de Ouro",
  breakthrough_u21: "Revelação Sub-21",
  tots: "Time da Temporada (TOTS)",
  totw: "Seleção da Semana (TOTW)",
  potm: "Jogador do Mês (POTM)",
  team_of_month: "Time do Mês",
};

interface PlayerProfileModalProps {
  readonly save: GameSave;
  readonly player: Player;
  readonly onClose: () => void;
}

export function PlayerProfileModal({ save, player, onClose }: PlayerProfileModalProps) {
  const club = useMemo(
    () => save.world.clubs.find((c) => c.id === player.clubId),
    [save.world.clubs, player.clubId],
  );
  const loanParent = useMemo(
    () =>
      player.loanFromClubId
        ? save.world.clubs.find((c) => c.id === player.loanFromClubId)
        : undefined,
    [save.world.clubs, player.loanFromClubId],
  );

  const awardsWon = useMemo(
    () =>
      save.world.awards
        .filter(
          (a) =>
            a.winnerPlayerId === player.id ||
            (a.lineUpPlayerIds?.includes(player.id) ?? false),
        )
        .sort((a, b) => b.awardedDate.localeCompare(a.awardedDate)),
    [save.world.awards, player.id],
  );

  const historySeries = useMemo(() => {
    const raw = save.world.playerHistory
      .filter((h) => h.playerId === player.id)
      .sort((a, b) => a.recordedDate.localeCompare(b.recordedDate))
      .map((h) => ({ date: formatDatePtBr(h.recordedDate), overall: h.overall }));
    if (raw.length === 0) {
      return [{ date: formatDatePtBr(save.currentDate), overall: player.overall }];
    }
    return raw;
  }, [save.world.playerHistory, save.currentDate, player.id, player.overall]);

  const attrItems =
    player.attributes.kind === "goalkeeper"
      ? [
          { label: "Elasticidade", value: player.attributes.diving },
          { label: "Manejo", value: player.attributes.handling },
          { label: "Chute", value: player.attributes.kicking },
          { label: "Reflexos", value: player.attributes.reflexes },
          { label: "Velocidade", value: player.attributes.speed },
          { label: "Posicionamento", value: player.attributes.positioning },
        ]
      : [
          { label: "RIT", value: player.attributes.pace },
          { label: "FIN", value: player.attributes.shooting },
          { label: "PAS", value: player.attributes.passing },
          { label: "DRI", value: player.attributes.dribbling },
          { label: "DEF", value: player.attributes.defending },
          { label: "FIS", value: player.attributes.physical },
        ];

  const avgRating =
    player.seasonStats.ratingCount > 0
      ? (player.seasonStats.ratingSum / player.seasonStats.ratingCount).toFixed(2)
      : "—";

  const footLabel =
    player.preferredFoot === "left"
      ? "Canhoto"
      : player.preferredFoot === "both"
        ? "Ambidestro"
        : "Destro";

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/75 p-4">
      <div className="max-h-[90vh] w-full max-w-2xl space-y-4 overflow-y-auto rounded-2xl border border-[var(--border-subtle)] bg-[var(--bg-surface)] p-6 shadow-2xl">
        {/* Header */}
        <div className="flex items-start justify-between gap-3 border-b border-[var(--border-subtle)] pb-4">
          <div className="space-y-1">
            <div className="flex flex-wrap items-center gap-2">
              <span
                className={`inline-block rounded border px-2 py-0.5 text-[11px] font-bold ${getPositionBadgeClass(player.primaryPosition)}`}
              >
                {player.primaryPosition}
              </span>
              <h2 className="text-xl font-black">{player.name}</h2>
            </div>
            <p className="flex flex-wrap items-center gap-1.5 text-xs text-[var(--text-secondary)]">
              <span>{POSITION_LABELS_PT[player.primaryPosition]} · {player.age} anos ·</span>
              <CountryFlag code={player.nationalityCode} size={18} />
              <span>{player.nationalityCode} · {footLabel} · {club?.name ?? "Agente Livre"}</span>
            </p>
            {loanParent && (
              <p className="text-[11px] font-semibold text-amber-300">
                Emprestado por {loanParent.name}
              </p>
            )}
          </div>
          <div className="flex items-center gap-3">
            <div className="rounded-xl border border-[var(--accent-primary)]/40 bg-[var(--accent-primary)]/15 px-3 py-1.5 text-center">
              <p className="text-[10px] font-bold uppercase text-[var(--text-secondary)]">OVR</p>
              <p className="text-2xl font-black text-[var(--accent-primary)]">{player.overall}</p>
            </div>
            <div className="rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-elevated)] px-3 py-1.5 text-center">
              <p className="text-[10px] font-bold uppercase text-[var(--text-secondary)]">POT</p>
              <p className="text-2xl font-black">{player.potential}</p>
            </div>
            <button type="button" onClick={onClose} aria-label="Fechar" className="p-1">
              <X className="h-5 w-5 text-[var(--text-secondary)]" />
            </button>
          </div>
        </div>

        {/* Attributes Grid */}
        <div className="grid grid-cols-3 gap-2 sm:grid-cols-6">
          {attrItems.map((attr) => (
            <div
              key={attr.label}
              className="rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-elevated)]/70 p-2.5 text-center"
            >
              <p className="text-[10px] font-bold text-[var(--text-secondary)]">{attr.label}</p>
              <p className="mt-0.5 text-lg font-black">{attr.value}</p>
            </div>
          ))}
        </div>

        {/* PlayStyles */}
        <div className="flex flex-wrap items-center gap-1.5 text-xs">
          <span className="text-[var(--text-secondary)]">Especialidades:</span>
          {player.playStyles.length === 0 ? (
            <span className="text-[var(--text-secondary)]">Nenhuma definida</span>
          ) : (
            player.playStyles.map((ps) => (
              <span
                key={ps}
                className="rounded-full border border-[var(--accent-secondary)]/40 bg-[var(--accent-secondary)]/15 px-2.5 py-0.5 text-[11px] font-semibold text-[var(--accent-secondary)]"
              >
                {PLAY_STYLE_LABELS_PT[ps] ?? ps}
              </span>
            ))
          )}
        </div>

        {/* Season Stats & Condition */}
        <div className="grid grid-cols-2 gap-2 text-xs sm:grid-cols-5">
          <div className="rounded-lg bg-[var(--bg-elevated)]/60 p-2.5 text-center">
            <p className="text-[10px] text-[var(--text-secondary)]">Jogos</p>
            <p className="text-sm font-black">{player.seasonStats.appearances}</p>
          </div>
          <div className="rounded-lg bg-[var(--bg-elevated)]/60 p-2.5 text-center">
            <p className="text-[10px] text-[var(--text-secondary)]">Gols</p>
            <p className="text-sm font-black text-emerald-400">{player.seasonStats.goals}</p>
          </div>
          <div className="rounded-lg bg-[var(--bg-elevated)]/60 p-2.5 text-center">
            <p className="text-[10px] text-[var(--text-secondary)]">Assist.</p>
            <p className="text-sm font-black text-sky-400">{player.seasonStats.assists}</p>
          </div>
          <div className="rounded-lg bg-[var(--bg-elevated)]/60 p-2.5 text-center">
            <p className="text-[10px] text-[var(--text-secondary)]">Nota Média</p>
            <p className="text-sm font-black text-amber-300">{avgRating}</p>
          </div>
          <div className="rounded-lg bg-[var(--bg-elevated)]/60 p-2.5 text-center">
            <p className="text-[10px] text-[var(--text-secondary)]">Moral / Fôlego</p>
            <p className="text-sm font-black">
              {player.morale} / {player.stamina}%
            </p>
          </div>
        </div>

        {/* Contract Details */}
        <div className="rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-elevated)]/50 p-3 text-xs">
          <h3 className="mb-2 text-[11px] font-bold uppercase tracking-wider text-[var(--text-secondary)]">
            Contrato &amp; Cláusulas
          </h3>
          <div className="grid gap-2 sm:grid-cols-2">
            <p>
              Valor de Mercado: <strong>{formatMoney(player.marketValue)}</strong>
            </p>
            <p>
              Salário: <strong>{formatMoney(player.wage)}/mês</strong>
            </p>
            <p>
              Vencimento: <strong>{formatDatePtBr(player.contractEndDate)}</strong>
            </p>
            <p>
              Bônus Gol / Assist.:{" "}
              <strong>
                {formatMoney(player.goalBonus ?? 0)} / {formatMoney(player.assistBonus ?? 0)}
              </strong>
            </p>
            <p>
              Multa Nacional:{" "}
              <strong>
                {player.releaseClauseDomestic ? formatMoney(player.releaseClauseDomestic) : "—"}
              </strong>
            </p>
            <p>
              Multa Internacional:{" "}
              <strong>
                {player.releaseClauseInternational
                  ? formatMoney(player.releaseClauseInternational)
                  : "—"}
              </strong>
            </p>
            {player.autoRenewMinAppearances ? (
              <p className="sm:col-span-2 text-amber-300">
                Renovação automática ao completar {player.autoRenewMinAppearances} jogos na
                temporada ({player.seasonStats.appearances}/{player.autoRenewMinAppearances}).
              </p>
            ) : null}
          </div>
        </div>

        {/* Overall Evolution Chart */}
        <div className="rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-elevated)]/40 p-3">
          <h3 className="mb-2 inline-flex items-center gap-1.5 text-[11px] font-bold uppercase tracking-wider text-[var(--text-secondary)]">
            <TrendingUp className="h-3.5 w-3.5 text-[var(--accent-primary)]" />
            Evolução de Overall
          </h3>
          <div className="h-40 w-full">
            <ResponsiveContainer width="100%" height="100%">
              <LineChart data={historySeries}>
                <CartesianGrid strokeDasharray="3 3" stroke="rgba(148,163,184,0.2)" />
                <XAxis dataKey="date" tick={{ fontSize: 10, fill: "#94a3b8" }} />
                <YAxis domain={["dataMin - 3", "dataMax + 3"]} tick={{ fontSize: 10, fill: "#94a3b8" }} />
                <Tooltip
                  contentStyle={{
                    backgroundColor: "#0f172a",
                    borderColor: "#334155",
                    borderRadius: 8,
                    fontSize: 11,
                  }}
                />
                <Line
                  type="monotone"
                  dataKey="overall"
                  name="Overall"
                  stroke="#10b981"
                  strokeWidth={2.5}
                  dot={{ r: 3 }}
                />
              </LineChart>
            </ResponsiveContainer>
          </div>
        </div>

        {/* Individual Awards History */}
        <div className="space-y-2">
          <h3 className="inline-flex items-center gap-1.5 text-[11px] font-bold uppercase tracking-wider text-[var(--text-secondary)]">
            <Award className="h-3.5 w-3.5 text-amber-400" />
            Prêmios Individuais ({awardsWon.length})
          </h3>
          {awardsWon.length === 0 ? (
            <p className="rounded-lg border border-dashed border-[var(--border-subtle)] p-3 text-center text-xs text-[var(--text-secondary)]">
              Ainda sem prêmios individuais registrados.
            </p>
          ) : (
            <div className="grid gap-1.5 sm:grid-cols-2">
              {awardsWon.map((a) => (
                <div
                  key={a.id}
                  className="flex items-center justify-between gap-2 rounded-lg border border-amber-500/25 bg-amber-500/10 px-3 py-2 text-xs"
                >
                  <span className="inline-flex items-center gap-1.5 font-bold text-amber-300">
                    <AwardBadgeIcon awardType={a.awardType} size={18} />
                    {AWARD_LABELS_PT[a.awardType] ?? a.awardType}
                  </span>
                  <span className="text-[10px] text-[var(--text-secondary)]">{a.periodLabel}</span>
                </div>
              ))}
            </div>
          )}
        </div>
      </div>
    </div>
  );
}

