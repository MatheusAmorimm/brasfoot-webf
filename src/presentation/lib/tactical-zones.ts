import type { Position } from "@/domain/types/enums";

export interface VisualPitchZone {
  readonly zoneId: string;
  readonly label: string;
  readonly roleLabel: Position;
  readonly sector: "GK" | "DEF" | "MID" | "ATT";
  readonly xPercent: number;
  readonly yPercent: number;
}

/**
 * Coordinates for the free-positioning Brasfoot tactical grid shown when
 * dragging or selecting a starter on the pitch.
 */
export const VISUAL_PITCH_ZONES: readonly VisualPitchZone[] = [
  // Attack line
  { zoneId: "pe", label: "PE", roleLabel: "PE", sector: "ATT", xPercent: 12, yPercent: 18 },
  { zoneId: "ata_l", label: "ATA", roleLabel: "ATA", sector: "ATT", xPercent: 33, yPercent: 16 },
  { zoneId: "ca", label: "CA", roleLabel: "ATA", sector: "ATT", xPercent: 50, yPercent: 13 },
  { zoneId: "ata_r", label: "ATA", roleLabel: "ATA", sector: "ATT", xPercent: 67, yPercent: 16 },
  { zoneId: "pd", label: "PD", roleLabel: "PD", sector: "ATT", xPercent: 88, yPercent: 18 },
  // Second striker line
  { zoneId: "sa_l", label: "SA", roleLabel: "SA", sector: "ATT", xPercent: 26, yPercent: 28 },
  { zoneId: "sa_c", label: "SA", roleLabel: "SA", sector: "ATT", xPercent: 50, yPercent: 28 },
  { zoneId: "sa_r", label: "SA", roleLabel: "SA", sector: "ATT", xPercent: 74, yPercent: 28 },
  // Attacking / Wide midfield
  { zoneId: "me", label: "ME", roleLabel: "ME", sector: "MID", xPercent: 12, yPercent: 42 },
  { zoneId: "mei_l", label: "MEI", roleLabel: "MEI", sector: "MID", xPercent: 32, yPercent: 39 },
  { zoneId: "mei_c", label: "MEI", roleLabel: "MEI", sector: "MID", xPercent: 50, yPercent: 38 },
  { zoneId: "mei_r", label: "MEI", roleLabel: "MEI", sector: "MID", xPercent: 68, yPercent: 39 },
  { zoneId: "md", label: "MD", roleLabel: "MD", sector: "MID", xPercent: 88, yPercent: 42 },
  // Central / Defensive midfield
  { zoneId: "mc_l", label: "MC", roleLabel: "MC", sector: "MID", xPercent: 28, yPercent: 52 },
  { zoneId: "vol_c", label: "VOL", roleLabel: "VOL", sector: "MID", xPercent: 50, yPercent: 52 },
  { zoneId: "mc_r", label: "MC", roleLabel: "MC", sector: "MID", xPercent: 72, yPercent: 52 },
  { zoneId: "ala_l", label: "ALA", roleLabel: "ALA", sector: "MID", xPercent: 12, yPercent: 58 },
  { zoneId: "ala_r", label: "ALA", roleLabel: "ALA", sector: "MID", xPercent: 88, yPercent: 58 },
  // Defense line
  { zoneId: "le", label: "LE", roleLabel: "LE", sector: "DEF", xPercent: 13, yPercent: 72 },
  { zoneId: "zag_l", label: "ZAG", roleLabel: "ZAG", sector: "DEF", xPercent: 30, yPercent: 68 },
  { zoneId: "zag_c", label: "ZAG", roleLabel: "ZAG", sector: "DEF", xPercent: 50, yPercent: 68 },
  { zoneId: "zag_r", label: "ZAG", roleLabel: "ZAG", sector: "DEF", xPercent: 70, yPercent: 68 },
  { zoneId: "ld", label: "LD", roleLabel: "LD", sector: "DEF", xPercent: 87, yPercent: 72 },
  // Deep defense line
  { zoneId: "zag_dl", label: "ZAG", roleLabel: "ZAG", sector: "DEF", xPercent: 34, yPercent: 77 },
  { zoneId: "zag_dc", label: "ZAG", roleLabel: "ZAG", sector: "DEF", xPercent: 50, yPercent: 78 },
  { zoneId: "zag_dr", label: "ZAG", roleLabel: "ZAG", sector: "DEF", xPercent: 66, yPercent: 77 },
  // Goalkeeper
  { zoneId: "gol", label: "GOL", roleLabel: "GOL", sector: "GK", xPercent: 50, yPercent: 88 },
];

export function deriveCustomFormationLabelFromSlots(
  slots: readonly { readonly sector: "GK" | "DEF" | "MID" | "ATT" }[],
): string {
  let def = 0;
  let mid = 0;
  let att = 0;
  for (const s of slots) {
    if (s.sector === "DEF") def += 1;
    else if (s.sector === "MID") mid += 1;
    else if (s.sector === "ATT") att += 1;
  }
  return `${def}-${mid}-${att}`;
}

