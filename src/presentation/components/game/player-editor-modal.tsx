"use client";

import { useEffect, useMemo, useState } from "react";
import { X } from "lucide-react";
import type { Player, PlayerAttributes } from "@/domain/entities/player";
import {
  ALL_POSITIONS,
  type PlayStyle,
  type Position,
  type PreferredFoot,
} from "@/domain/types/enums";
import { CustomSelect } from "@/presentation/components/ui/custom-select";
import { CustomSlider } from "@/presentation/components/ui/custom-slider";
import { PLAY_STYLE_LABELS_PT } from "@/presentation/lib/format";
import { previewPlayerOverallApi } from "@/presentation/lib/game-api-client";
import { useGameStore } from "@/presentation/stores/game-store";

interface PlayerEditorModalProps {
  readonly clubId: string;
  readonly player: Player | null; // null = create new player
  readonly onClose: () => void;
}

const ALL_STYLES = Object.keys(PLAY_STYLE_LABELS_PT) as PlayStyle[];

export function PlayerEditorModal({ clubId, player, onClose }: PlayerEditorModalProps) {
  const dispatchCommand = useGameStore((s) => s.dispatchCommand);

  const [name, setName] = useState(player?.name ?? "Novo Craque");
  const [age, setAge] = useState(player?.age ?? 21);
  const [nationalityCode, setNationalityCode] = useState(player?.nationalityCode ?? "BRA");
  const [position, setPosition] = useState<Position>(player?.primaryPosition ?? "MEI");
  const [preferredFoot, setPreferredFoot] = useState<PreferredFoot>(player?.preferredFoot ?? "right");
  const [potential, setPotential] = useState(player?.potential ?? 84);
  const [styles, setStyles] = useState<string[]>([...(player?.playStyles ?? [])]);

  const [statA, setStatA] = useState(
    player?.attributes.kind === "goalkeeper" ? player.attributes.diving : (player?.attributes.pace ?? 74),
  );
  const [statB, setStatB] = useState(
    player?.attributes.kind === "goalkeeper" ? player.attributes.handling : (player?.attributes.shooting ?? 72),
  );
  const [statC, setStatC] = useState(
    player?.attributes.kind === "goalkeeper" ? player.attributes.kicking : (player?.attributes.passing ?? 74),
  );
  const [statD, setStatD] = useState(
    player?.attributes.kind === "goalkeeper" ? player.attributes.reflexes : (player?.attributes.dribbling ?? 75),
  );
  const [statE, setStatE] = useState(
    player?.attributes.kind === "goalkeeper" ? player.attributes.speed : (player?.attributes.defending ?? 55),
  );
  const [statF, setStatF] = useState(
    player?.attributes.kind === "goalkeeper" ? player.attributes.positioning : (player?.attributes.physical ?? 70),
  );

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

  const [liveOverall, setLiveOverall] = useState<number>(player?.overall ?? 72);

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

  const toggleStyle = (style: string) => {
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
    const payload = {
      playerId: player?.id,
      clubId,
      name,
      age,
      nationalityCode,
      primaryPosition: position,
      preferredFoot,
      potential: Math.max(potential, liveOverall),
      playStyles: styles,
      attributes,
    };
    const ok = player
      ? await dispatchCommand({ type: "edit_player", input: payload })
      : await dispatchCommand({ type: "create_custom_player", input: payload });
    if (ok) onClose();
  }

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/75 p-4">
      <form
        onSubmit={(e) => void handleSubmit(e)}
        className="flex max-h-[92vh] w-full max-w-xl flex-col overflow-hidden rounded-2xl border border-[var(--border-subtle)] bg-[var(--bg-surface)] shadow-2xl"
      >
        <div className="flex items-center justify-between border-b border-[var(--border-subtle)] px-6 py-4">
          <div>
            <h2 className="text-lg font-bold">
              {player ? `Editar: ${player.name}` : "Criar Novo Jogador"}
            </h2>
            <p className="text-xs text-[var(--text-secondary)]">
              Overall recalculado em tempo real: <strong className="text-lg text-[var(--accent-primary)]">{liveOverall}</strong>
            </p>
          </div>
          <button type="button" onClick={onClose} aria-label="Fechar">
            <X className="h-5 w-5 text-[var(--text-secondary)]" />
          </button>
        </div>

        <div className="flex-1 space-y-4 overflow-y-auto px-6 py-4 text-xs">
          <div className="grid gap-3 sm:grid-cols-2">
            <div>
              <label className="text-[var(--text-secondary)]">Nome</label>
              <input
                type="text"
                required
                minLength={2}
                value={name}
                onChange={(e) => setName(e.target.value)}
                className="mt-1 w-full rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-elevated)] px-3 py-2"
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

          <div className="space-y-2 rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-elevated)]/60 p-3">
            <h3 className="font-bold">Atributos ({isGk ? "Goleiro" : "Linha"})</h3>
            <div className="grid gap-3 sm:grid-cols-2">
              {statDefs.map((s) => (
                <div key={s.label}>
                  <div className="flex justify-between text-[11px]">
                    <span>{s.label}</span>
                    <strong>{s.val}</strong>
                  </div>
                  <CustomSlider
                    min={1}
                    max={99}
                    value={s.val}
                    label={s.label}
                    onChange={s.set}
                  />
                </div>
              ))}
            </div>
          </div>

          <div>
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
        </div>

        <div className="flex justify-end gap-2 border-t border-[var(--border-subtle)] px-6 py-3">
          <button
            type="button"
            onClick={onClose}
            className="rounded-lg border border-[var(--border-subtle)] px-4 py-2 text-xs font-semibold"
          >
            Cancelar
          </button>
          <button
            type="submit"
            className="rounded-lg bg-[var(--accent-primary)] px-5 py-2 text-xs font-bold text-slate-950"
          >
            {player ? "Salvar Alterações" : "Criar Jogador"}
          </button>
        </div>
      </form>
    </div>
  );
}

