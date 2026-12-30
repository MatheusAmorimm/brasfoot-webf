import type { ThemeId } from "@/domain/types/enums";

export function formatMoney(value: number): string {
  const abs = Math.abs(value);
  const sign = value < 0 ? "-" : "";
  if (abs >= 1_000_000_000) return `${sign}R$ ${(abs / 1_000_000_000).toFixed(2)}B`;
  if (abs >= 1_000_000) return `${sign}R$ ${(abs / 1_000_000).toFixed(1)}M`;
  if (abs >= 1_000) return `${sign}R$ ${(abs / 1_000).toFixed(0)}k`;
  return `${sign}R$ ${abs}`;
}

export function formatDatePtBr(isoDate: string): string {
  const [y, m, d] = isoDate.split("-");
  if (!y || !m || !d) return isoDate;
  return `${d}/${m}/${y}`;
}

export function getPositionBadgeClass(pos: string): string {
  if (pos === "GOL") return "bg-amber-500/20 text-amber-300 border-amber-500/30";
  if (["ZAG", "LD", "LE", "ALA"].includes(pos)) return "bg-sky-500/20 text-sky-300 border-sky-500/30";
  if (["VOL", "MC", "MEI", "MD", "ME"].includes(pos)) return "bg-emerald-500/20 text-emerald-300 border-emerald-500/30";
  return "bg-rose-500/20 text-rose-300 border-rose-500/30";
}

export const THEME_OPTIONS: ReadonlyArray<{ id: ThemeId; label: string }> = [
  { id: "dark", label: "Dark" },
  { id: "classic", label: "Clássico" },
  { id: "light", label: "Claro" },
];

export const COMPETITION_LABELS_PT: Readonly<Record<string, string>> = {
  league: "Liga Nacional",
  state_cup: "Estadual",
  national_cup: "Copa Nacional",
  continental_cup: "Continental",
  international: "Seleções",
};

export const PLAY_STYLE_LABELS_PT: Readonly<Record<string, string>> = {
  clinical_finisher: "Finalizador",
  finesse_shot: "Chute Colocado",
  playmaker: "Armador",
  engine: "Motorzinho",
  ball_winner: "Cão de Guarda",
  leader: "Líder",
  penalty_saver: "Pegador de Pênalti",
  aerial_threat: "Jogo Aéreo",
  speedster: "Velocista",
  dead_ball: "Bola Parada",
  dribbler: "Driblador",
  sweeper_keeper: "Goleiro-Líbero",
};

