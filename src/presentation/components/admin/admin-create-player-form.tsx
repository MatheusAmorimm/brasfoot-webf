"use client";

import { useEffect, useMemo, useState } from "react";
import { Plus, Search, UserPlus } from "lucide-react";
import type {
  CatalogClubSummary,
  CatalogRegionSummary,
} from "@/application/dtos/catalog.dto";
import type { PlayerAttributes } from "@/domain/entities/player";
import type { TransferOverride } from "@/domain/entities/save";
import {
  ALL_POSITIONS,
  type PlayStyle,
  type Position,
  type PreferredFoot,
} from "@/domain/types/enums";
import { ClubBadge } from "@/presentation/components/club-badge";
import { CustomSelect } from "@/presentation/components/ui/custom-select";
import { CustomSlider } from "@/presentation/components/ui/custom-slider";
import { PLAY_STYLE_LABELS_PT } from "@/presentation/lib/format";
import { previewPlayerOverallApi } from "@/presentation/lib/game-api-client";
import { trimPlainText } from "@/presentation/lib/ui-validation";

const ALL_STYLES = Object.keys(PLAY_STYLE_LABELS_PT) as PlayStyle[];

interface AdminCreatePlayerFormProps {
  readonly regions: readonly CatalogRegionSummary[];
  readonly onSave: (override: TransferOverride) => Promise<void>;
}

export function AdminCreatePlayerForm({ regions, onSave }: AdminCreatePlayerFormProps) {
  const [name, setName] = useState("");
  const [age, setAge] = useState(21);
  const [nationalityCode, setNationalityCode] = useState("BRA");
  const [position, setPosition] = useState<Position>("MEI");
  const [preferredFoot, setPreferredFoot] = useState<PreferredFoot>("right");
  const [potential, setPotential] = useState(84);
  const [styles, setStyles] = useState<PlayStyle[]>([]);
  const [notes, setNotes] = useState("");

  const [clubCountry, setClubCountry] = useState("BRA");
  const [clubQuery, setClubQuery] = useState("");
  const [clubs, setClubs] = useState<readonly CatalogClubSummary[]>([]);
  const [selectedClub, setSelectedClub] = useState<CatalogClubSummary | null>(null);
  const [freeAgent, setFreeAgent] = useState(false);

  const [statA, setStatA] = useState(74);
  const [statB, setStatB] = useState(72);
  const [statC, setStatC] = useState(74);
  const [statD, setStatD] = useState(75);
  const [statE, setStatE] = useState(55);
  const [statF, setStatF] = useState(70);

  const isGk = position === "GOL";

  const attributes: PlayerAttributes = useMemo(
    () =>
      isGk
        ? {
            kind: "goalkeeper",
            diving: statA,
            handling: statB,
            kicking: statC,
            reflexes: statD,
            speed: statE,
            positioning: statF,
          }
        : {
            kind: "outfield",
            pace: statA,
            shooting: statB,
            passing: statC,
            dribbling: statD,
            defending: statE,
            physical: statF,
          },
    [isGk, statA, statB, statC, statD, statE, statF],
  );

  const [liveOverall, setLiveOverall] = useState(72);

  useEffect(() => {
    let cancelled = false;
    const timer = setTimeout(() => {
      void previewPlayerOverallApi(position, attributes).then((ovr) => {
        if (!cancelled && ovr !== null) setLiveOverall(ovr);
      });
    }, 120);
    return () => {
      cancelled = true;
      clearTimeout(timer);
    };
  }, [position, attributes]);

  useEffect(() => {
    if (freeAgent) return;
    const params = new URLSearchParams({ limit: "24" });
    if (clubQuery.trim()) params.set("q", clubQuery.trim());
    else params.set("country", clubCountry);
    fetch(`/api/catalog/clubs?${params.toString()}`)
      .then((r) => r.json())
      .then((d: { clubs?: CatalogClubSummary[] }) => setClubs(d.clubs ?? []))
      .catch(() => {});
  }, [clubCountry, clubQuery, freeAgent]);

  const statDefs = isGk
    ? [
        { label: "Elasticidade", val: statA, set: setStatA },
        { label: "Manejo", val: statB, set: setStatB },
        { label: "Chute", val: statC, set: setStatC },
        { label: "Reflexos", val: statD, set: setStatD },
        { label: "Velocidade", val: statE, set: setStatE },
        { label: "Posicionamento", val: statF, set: setStatF },
      ]
    : [
        { label: "RIT (Ritmo)", val: statA, set: setStatA },
        { label: "FIN (Finalização)", val: statB, set: setStatB },
        { label: "PAS (Passe)", val: statC, set: setStatC },
        { label: "DRI (Drible)", val: statD, set: setStatD },
        { label: "DEF (Defesa)", val: statE, set: setStatE },
        { label: "FIS (Físico)", val: statF, set: setStatF },
      ];

  const toggleStyle = (style: PlayStyle) => {
    setStyles((prev) =>
      prev.includes(style)
        ? prev.filter((s) => s !== style)
        : prev.length < 3
          ? [...prev, style]
          : prev,
    );
  };

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    const cleanName = trimPlainText(name, 80);
    if (cleanName.length < 2) return;
    if (!freeAgent && !selectedClub) return;

    const cleanNat = trimPlainText(nationalityCode, 5).toUpperCase() || "BRA";
    const cleanNotes = trimPlainText(notes, 160);

    const override: TransferOverride = {
      id: crypto.randomUUID(),
      playerId: crypto.randomUUID(),
      playerName: cleanName,
      fromClubId: null,
      toClubId: freeAgent ? null : (selectedClub?.id ?? null),
      overrideType: "attribute_update",
      fee: 0,
      notes: cleanNotes || null,
      effectiveDate: new Date().toISOString().slice(0, 10),
      patch: {
        age,
        overall: liveOverall,
        potential: Math.max(potential, liveOverall),
        createPlayer: {
          primaryPosition: position,
          nationalityCode: cleanNat,
          preferredFoot,
          playStyles: styles,
          attributes,
          clubName: freeAgent ? "Agente Livre" : selectedClub?.name,
        },
      },
    };

    await onSave(override);
    setName("");
    setNotes("");
    setStyles([]);
  }

  return (
    <form
      onSubmit={(e) => void handleSubmit(e)}
      className="space-y-4 rounded-2xl border border-[var(--border-subtle)] bg-[var(--bg-surface)] p-5 shadow lg:col-span-2"
    >
      <div className="flex flex-wrap items-center justify-between gap-2 border-b border-[var(--border-subtle)] pb-3">
        <div>
          <h2 className="flex items-center gap-2 text-sm font-black">
            <UserPlus className="h-4 w-4 text-[var(--accent-primary)]" />
            Adicionar Novo Jogador na Base Oficial
          </h2>
          <p className="text-[11px] text-[var(--text-secondary)]">
            O jogador será incluído automaticamente ao iniciar novas carreiras.
          </p>
        </div>
        <div className="rounded-xl border border-[var(--accent-primary)]/40 bg-[var(--accent-primary)]/15 px-3 py-1.5 text-center">
          <p className="text-[9px] font-bold uppercase text-[var(--text-secondary)]">OVR</p>
          <p className="font-mono text-lg font-black leading-none text-[var(--accent-primary)]">
            {liveOverall}
          </p>
        </div>
      </div>

      <div className="grid gap-3 text-xs sm:grid-cols-2 lg:grid-cols-3">
        <div className="sm:col-span-2 lg:col-span-1">
          <label className="text-[var(--text-secondary)]">Nome completo</label>
          <input
            type="text"
            required
            minLength={2}
            maxLength={80}
            placeholder="Ex: Estêvão Willian"
            value={name}
            onChange={(e) => setName(e.target.value)}
            className="mt-1 w-full rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-elevated)] px-3 py-2 outline-none focus:border-[var(--accent-primary)]"
          />
        </div>
        <div>
          <label className="text-[var(--text-secondary)]">Nacionalidade (sigla)</label>
          <input
            type="text"
            required
            maxLength={5}
            value={nationalityCode}
            onChange={(e) => setNationalityCode(e.target.value.toUpperCase())}
            className="mt-1 w-full rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-elevated)] px-3 py-2"
          />
        </div>
        <div>
          <label className="text-[var(--text-secondary)]">Posição Principal</label>
          <CustomSelect
            value={position}
            onChange={(v) => setPosition(v as Position)}
            className="mt-1 w-full"
            options={ALL_POSITIONS.map((pos) => ({ value: pos, label: pos }))}
          />
        </div>
        <div>
          <label className="text-[var(--text-secondary)]">Pé Preferido</label>
          <CustomSelect
            value={preferredFoot}
            onChange={(v) => setPreferredFoot(v as PreferredFoot)}
            className="mt-1 w-full"
            options={[
              { value: "right", label: "Destro" },
              { value: "left", label: "Canhoto" },
              { value: "both", label: "Ambidestro" },
            ]}
          />
        </div>
        <div>
          <label className="text-[var(--text-secondary)]">Idade</label>
          <input
            type="number"
            min={15}
            max={48}
            value={age}
            onChange={(e) => setAge(Number(e.target.value))}
            className="mt-1 w-full rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-elevated)] px-3 py-2"
          />
        </div>
        <div>
          <label className="text-[var(--text-secondary)]">Potencial</label>
          <input
            type="number"
            min={1}
            max={99}
            value={potential}
            onChange={(e) => setPotential(Number(e.target.value))}
            className="mt-1 w-full rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-elevated)] px-3 py-2"
          />
        </div>
      </div>

      {/* Club Assignment */}
      <div className="space-y-2 rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-elevated)]/60 p-3 text-xs">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <p className="font-bold">Clube de Destino</p>
          <button
            type="button"
            onClick={() => {
              setFreeAgent((v) => !v);
              setSelectedClub(null);
            }}
            className={`rounded-md border px-2.5 py-1 text-[10px] font-bold transition ${
              freeAgent
                ? "border-[var(--accent-primary)] bg-[var(--accent-primary)] text-slate-950"
                : "border-[var(--border-subtle)] bg-[var(--bg-surface)] text-[var(--text-secondary)]"
            }`}
          >
            {freeAgent ? "Agente Livre (Sem Clube) ✓" : "Definir como Agente Livre"}
          </button>
        </div>

        {!freeAgent && (
          <>
            <div className="flex gap-2">
              <CustomSelect
                value={clubCountry}
                onChange={setClubCountry}
                searchable
                className="w-40"
                options={regions.map((r) => ({ value: r.countryCode, label: r.name }))}
              />
              <div className="relative flex-1">
                <Search className="pointer-events-none absolute left-2.5 top-2.5 h-3.5 w-3.5 text-[var(--text-secondary)]" />
                <input
                  type="text"
                  placeholder="Buscar clube..."
                  value={clubQuery}
                  onChange={(e) => setClubQuery(e.target.value)}
                  className="w-full rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-surface)] py-2 pl-8 pr-2 text-xs outline-none focus:border-[var(--accent-primary)]"
                />
              </div>
            </div>
            <div className="grid max-h-36 gap-1.5 overflow-y-auto sm:grid-cols-2">
              {clubs.map((c) => (
                <button
                  key={c.id}
                  type="button"
                  onClick={() => setSelectedClub(c)}
                  className={`flex items-center gap-2 rounded-lg border px-2.5 py-1.5 text-left text-xs ${
                    selectedClub?.id === c.id
                      ? "border-[var(--accent-primary)] bg-[var(--accent-primary)]/15"
                      : "border-[var(--border-subtle)] bg-[var(--bg-surface)]/70"
                  }`}
                >
                  <ClubBadge
                    assetKey={c.assetKey}
                    name={c.name}
                    primaryColor={c.primaryColor}
                    secondaryColor={c.secondaryColor}
                    size={20}
                  />
                  <span className="flex-1 truncate font-semibold">{c.name}</span>
                  <span className="text-[10px] text-[var(--text-secondary)]">{c.countryCode}</span>
                </button>
              ))}
            </div>
          </>
        )}
      </div>

      {/* Attributes */}
      <div className="space-y-2 rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-elevated)]/60 p-3 text-xs">
        <h3 className="font-bold">Atributos ({isGk ? "Goleiro" : "Linha"})</h3>
        <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
          {statDefs.map((s) => (
            <div key={s.label}>
              <div className="flex justify-between text-[11px]">
                <span>{s.label}</span>
                <strong>{s.val}</strong>
              </div>
              <CustomSlider min={1} max={99} value={s.val} label={s.label} onChange={s.set} />
            </div>
          ))}
        </div>
      </div>

      {/* PlayStyles */}
      <div className="text-xs">
        <p className="mb-1.5 font-bold">Especialidades ({styles.length}/3)</p>
        <div className="flex flex-wrap gap-1.5">
          {ALL_STYLES.map((st) => {
            const active = styles.includes(st);
            return (
              <button
                key={st}
                type="button"
                onClick={() => toggleStyle(st)}
                className={`rounded-md border px-2 py-1 text-[11px] font-medium ${
                  active
                    ? "border-[var(--accent-primary)] bg-[var(--accent-primary)]/20 text-[var(--text-primary)]"
                    : "border-[var(--border-subtle)] bg-[var(--bg-elevated)] text-[var(--text-secondary)]"
                }`}
              >
                {PLAY_STYLE_LABELS_PT[st] ?? st}
              </button>
            );
          })}
        </div>
      </div>

      <div className="flex flex-wrap items-end gap-3 text-xs">
        <div className="min-w-[200px] flex-1">
          <label className="text-[var(--text-secondary)]">Observações</label>
          <input
            type="text"
            placeholder="Ex: Promessa da base 2026"
            value={notes}
            onChange={(e) => setNotes(e.target.value)}
            className="mt-1 w-full rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-elevated)] px-3 py-2"
          />
        </div>
        <button
          type="submit"
          disabled={name.trim().length < 2 || (!freeAgent && !selectedClub)}
          className="inline-flex items-center gap-1.5 rounded-xl bg-[var(--accent-primary)] px-5 py-2.5 text-xs font-bold text-slate-950 transition hover:opacity-90 disabled:opacity-40"
        >
          <Plus className="h-4 w-4" />
          Adicionar à Base
        </button>
      </div>
    </form>
  );
}
