"use client";

import { useMemo, useState } from "react";
import {
  Bar,
  BarChart,
  CartesianGrid,
  Legend,
  Line,
  LineChart,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from "recharts";
import { BarChart3, TrendingUp } from "lucide-react";
import type { Player } from "@/domain/entities/player";
import type { GameSave } from "@/domain/entities/save";
import { formatDatePtBr, formatMoney } from "@/presentation/lib/format";

const COLORS = ["#10b981", "#38bdf8", "#f59e0b"] as const;

function attrValue(p: Player, key: "pace" | "shooting" | "passing" | "dribbling" | "defending" | "physical"): number {
  if (p.attributes.kind === "outfield") return p.attributes[key];
  if (key === "pace") return p.attributes.speed;
  if (key === "shooting") return p.attributes.kicking;
  if (key === "passing") return p.attributes.handling;
  if (key === "dribbling") return p.attributes.reflexes;
  if (key === "defending") return p.attributes.diving;
  return p.attributes.positioning;
}

export function AnalyticsTab({ save }: { readonly save: GameSave }) {
  const squad = useMemo(
    () =>
      save.world.players
        .filter((p) => p.clubId === save.userClubId)
        .sort((a, b) => b.overall - a.overall),
    [save.world.players, save.userClubId],
  );

  const [id1, setId1] = useState(squad[0]?.id ?? "");
  const [id2, setId2] = useState(squad[1]?.id ?? "");
  const [id3, setId3] = useState("");
  const [evoId, setEvoId] = useState(squad[0]?.id ?? "");

  const compared = useMemo(() => {
    const ids = [id1, id2, id3].filter(Boolean);
    return ids
      .map((id) => squad.find((p) => p.id === id))
      .filter((p): p is Player => p !== undefined);
  }, [squad, id1, id2, id3]);

  const barData = useMemo(() => {
    const metrics: Array<{ label: string; key: "pace" | "shooting" | "passing" | "dribbling" | "defending" | "physical" }> = [
      { label: "RIT", key: "pace" },
      { label: "FIN", key: "shooting" },
      { label: "PAS", key: "passing" },
      { label: "DRI", key: "dribbling" },
      { label: "DEF", key: "defending" },
      { label: "FIS", key: "physical" },
    ];
    return metrics.map((m) => {
      const row: Record<string, string | number> = { metric: m.label };
      compared.forEach((p, idx) => {
        row[`p${idx}`] = attrValue(p, m.key);
      });
      return row;
    });
  }, [compared]);

  const evoPlayer = squad.find((p) => p.id === evoId) ?? squad[0];
  const lineData = useMemo(() => {
    if (!evoPlayer) return [];
    const history = save.world.playerHistory
      .filter((h) => h.playerId === evoPlayer.id)
      .sort((a, b) => a.recordedDate.localeCompare(b.recordedDate))
      .map((h) => ({
        date: formatDatePtBr(h.recordedDate),
        overall: h.overall,
        valueM: Number((h.marketValue / 1_000_000).toFixed(2)),
      }));
    if (history.length === 0) {
      return [
        {
          date: formatDatePtBr(save.currentDate),
          overall: evoPlayer.overall,
          valueM: Number((evoPlayer.marketValue / 1_000_000).toFixed(2)),
        },
      ];
    }
    return history;
  }, [evoPlayer, save.world.playerHistory, save.currentDate]);

  if (squad.length === 0) {
    return (
      <div className="rounded-2xl border border-[var(--border-subtle)] bg-[var(--bg-surface)] p-8 text-center text-xs text-[var(--text-secondary)]">
        Nenhum jogador disponível para análise.
      </div>
    );
  }

  return (
    <div className="space-y-5">
      {/* Squad Comparator */}
      <section className="space-y-4 rounded-2xl border border-[var(--border-subtle)] bg-[var(--bg-surface)] p-5 shadow">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div className="flex items-center gap-2">
            <BarChart3 className="h-4 w-4 text-[var(--accent-primary)]" />
            <h2 className="text-sm font-bold">Comparador de Elenco (até 3 jogadores)</h2>
          </div>
          <div className="flex flex-wrap gap-2 text-xs">
            {[
              { value: id1, setter: setId1, label: "Jogador 1" },
              { value: id2, setter: setId2, label: "Jogador 2" },
              { value: id3, setter: setId3, label: "Jogador 3 (opcional)" },
            ].map((slot) => (
              <select
                key={slot.label}
                value={slot.value}
                onChange={(e) => slot.setter(e.target.value)}
                className="rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-elevated)] px-2.5 py-1.5"
              >
                <option value="">{slot.label}</option>
                {squad.map((p) => (
                  <option key={p.id} value={p.id}>
                    {p.name} ({p.primaryPosition} · {p.overall})
                  </option>
                ))}
              </select>
            ))}
          </div>
        </div>

        <div className="h-64 w-full">
          <ResponsiveContainer width="100%" height="100%">
            <BarChart data={barData}>
              <CartesianGrid strokeDasharray="3 3" stroke="#334155" />
              <XAxis dataKey="metric" stroke="#94a3b8" fontSize={12} />
              <YAxis domain={[0, 100]} stroke="#94a3b8" fontSize={12} />
              <Tooltip />
              <Legend />
              {compared.map((p, idx) => (
                <Bar
                  key={p.id}
                  dataKey={`p${idx}`}
                  name={p.name}
                  fill={COLORS[idx] ?? "#10b981"}
                  radius={[4, 4, 0, 0]}
                />
              ))}
            </BarChart>
          </ResponsiveContainer>
        </div>

        <div className="grid gap-3 sm:grid-cols-3">
          {compared.map((p, idx) => (
            <div
              key={p.id}
              className="rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-elevated)]/60 p-3 text-xs"
            >
              <div className="flex items-center gap-2">
                <span className="h-2.5 w-2.5 rounded-full" style={{ backgroundColor: COLORS[idx] }} />
                <strong className="truncate">{p.name}</strong>
              </div>
              <p className="mt-1 text-[11px] text-[var(--text-secondary)]">
                {p.primaryPosition} · {p.age}a · OVR <strong>{p.overall}</strong> · POT {p.potential}
              </p>
              <p className="text-[11px] text-[var(--text-secondary)]">
                Valor: {formatMoney(p.marketValue)} · Salário: {formatMoney(p.wage)}
              </p>
            </div>
          ))}
        </div>
      </section>

      {/* Evolution Chart */}
      <section className="space-y-4 rounded-2xl border border-[var(--border-subtle)] bg-[var(--bg-surface)] p-5 shadow">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div className="flex items-center gap-2">
            <TrendingUp className="h-4 w-4 text-[var(--accent-secondary)]" />
            <div>
              <h2 className="text-sm font-bold">Evolução Histórica (Overall &amp; Valor de Mercado)</h2>
              <p className="text-[11px] text-[var(--text-secondary)]">
                Snapshots registrados mensalmente e em cada virada de temporada.
              </p>
            </div>
          </div>
          <select
            value={evoId}
            onChange={(e) => setEvoId(e.target.value)}
            className="rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-elevated)] px-3 py-1.5 text-xs"
          >
            {squad.map((p) => (
              <option key={p.id} value={p.id}>
                {p.name} ({p.primaryPosition} · {p.overall})
              </option>
            ))}
          </select>
        </div>

        <div className="h-64 w-full">
          <ResponsiveContainer width="100%" height="100%">
            <LineChart data={lineData}>
              <CartesianGrid strokeDasharray="3 3" stroke="#334155" />
              <XAxis dataKey="date" stroke="#94a3b8" fontSize={11} />
              <YAxis yAxisId="ovr" domain={[40, 99]} stroke="#10b981" fontSize={11} />
              <YAxis yAxisId="val" orientation="right" stroke="#38bdf8" fontSize={11} />
              <Tooltip />
              <Legend />
              <Line
                yAxisId="ovr"
                type="monotone"
                dataKey="overall"
                name="Overall"
                stroke="#10b981"
                strokeWidth={2.5}
              />
              <Line
                yAxisId="val"
                type="monotone"
                dataKey="valueM"
                name="Valor (R$ M)"
                stroke="#38bdf8"
                strokeWidth={2}
              />
            </LineChart>
          </ResponsiveContainer>
        </div>
      </section>
    </div>
  );
}

