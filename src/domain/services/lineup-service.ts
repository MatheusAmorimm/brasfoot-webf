import type { Club } from "@/domain/entities/club";
import type { Player } from "@/domain/entities/player";
import type { Position, TacticalFormation } from "@/domain/types/enums";

export type PositionFit = "natural" | "adapted" | "out_of_position";
export type PitchSector = "GK" | "DEF" | "MID" | "ATT";

export interface FormationSlot {
  readonly index: number;
  readonly roleLabel: Position;
  readonly preferredPositions: readonly Position[];
  readonly sector: PitchSector;
  readonly xPercent: number; // 0 = left, 100 = right
  readonly yPercent: number; // 0 = attack/top, 100 = GK/bottom
  readonly defaultNumber: number; // 1..11
}

export interface ResolvedPitchSlot {
  readonly slot: FormationSlot;
  readonly playerId: string | null;
  readonly shirtNumber: number;
  readonly fit: PositionFit;
}

export interface SquadSectorRatings {
  readonly overall: number;
  readonly attack: number;
  readonly midfield: number;
  readonly defense: number;
}

export interface SetPieceRoles {
  readonly captainId: string | null;
  readonly freeKickTakerId: string | null;
  readonly cornerTakerId: string | null;
}

export interface TacticalPitchZone {
  readonly zoneId: string;
  readonly label: string;
  readonly roleLabel: Position;
  readonly preferredPositions: readonly Position[];
  readonly sector: PitchSector;
  readonly xPercent: number;
  readonly yPercent: number;
}

export const TACTICAL_PITCH_ZONES: readonly TacticalPitchZone[] = [
  // Attack line
  { zoneId: "pe", label: "PE", roleLabel: "PE", preferredPositions: ["PE", "ME", "SA"], sector: "ATT", xPercent: 12, yPercent: 18 },
  { zoneId: "ata_l", label: "ATA", roleLabel: "ATA", preferredPositions: ["ATA", "SA"], sector: "ATT", xPercent: 33, yPercent: 16 },
  { zoneId: "ca", label: "CA", roleLabel: "ATA", preferredPositions: ["ATA", "SA"], sector: "ATT", xPercent: 50, yPercent: 13 },
  { zoneId: "ata_r", label: "ATA", roleLabel: "ATA", preferredPositions: ["ATA", "SA"], sector: "ATT", xPercent: 67, yPercent: 16 },
  { zoneId: "pd", label: "PD", roleLabel: "PD", preferredPositions: ["PD", "MD", "SA"], sector: "ATT", xPercent: 88, yPercent: 18 },
  // Second striker line
  { zoneId: "sa_l", label: "SA", roleLabel: "SA", preferredPositions: ["SA", "ATA", "MEI", "PE"], sector: "ATT", xPercent: 26, yPercent: 28 },
  { zoneId: "sa_c", label: "SA", roleLabel: "SA", preferredPositions: ["SA", "ATA", "MEI"], sector: "ATT", xPercent: 50, yPercent: 28 },
  { zoneId: "sa_r", label: "SA", roleLabel: "SA", preferredPositions: ["SA", "ATA", "MEI", "PD"], sector: "ATT", xPercent: 74, yPercent: 28 },
  // Attacking / Wide midfield
  { zoneId: "me", label: "ME", roleLabel: "ME", preferredPositions: ["ME", "PE", "ALA", "MEI"], sector: "MID", xPercent: 12, yPercent: 42 },
  { zoneId: "mei_l", label: "MEI", roleLabel: "MEI", preferredPositions: ["MEI", "MC", "SA"], sector: "MID", xPercent: 32, yPercent: 39 },
  { zoneId: "mei_c", label: "MEI", roleLabel: "MEI", preferredPositions: ["MEI", "MC", "SA"], sector: "MID", xPercent: 50, yPercent: 38 },
  { zoneId: "mei_r", label: "MEI", roleLabel: "MEI", preferredPositions: ["MEI", "MC", "SA"], sector: "MID", xPercent: 68, yPercent: 39 },
  { zoneId: "md", label: "MD", roleLabel: "MD", preferredPositions: ["MD", "PD", "ALA", "MEI"], sector: "MID", xPercent: 88, yPercent: 42 },
  // Central / Defensive midfield
  { zoneId: "mc_l", label: "MC", roleLabel: "MC", preferredPositions: ["MC", "VOL", "MEI"], sector: "MID", xPercent: 28, yPercent: 52 },
  { zoneId: "vol_c", label: "VOL", roleLabel: "VOL", preferredPositions: ["VOL", "MC"], sector: "MID", xPercent: 50, yPercent: 52 },
  { zoneId: "mc_r", label: "MC", roleLabel: "MC", preferredPositions: ["MC", "VOL", "MEI"], sector: "MID", xPercent: 72, yPercent: 52 },
  { zoneId: "ala_l", label: "ALA", roleLabel: "ALA", preferredPositions: ["ALA", "LE", "ME"], sector: "MID", xPercent: 12, yPercent: 58 },
  { zoneId: "ala_r", label: "ALA", roleLabel: "ALA", preferredPositions: ["ALA", "LD", "MD"], sector: "MID", xPercent: 88, yPercent: 58 },
  // Defense line
  { zoneId: "le", label: "LE", roleLabel: "LE", preferredPositions: ["LE", "ALA"], sector: "DEF", xPercent: 13, yPercent: 72 },
  { zoneId: "zag_l", label: "ZAG", roleLabel: "ZAG", preferredPositions: ["ZAG"], sector: "DEF", xPercent: 30, yPercent: 68 },
  { zoneId: "zag_c", label: "ZAG", roleLabel: "ZAG", preferredPositions: ["ZAG"], sector: "DEF", xPercent: 50, yPercent: 68 },
  { zoneId: "zag_r", label: "ZAG", roleLabel: "ZAG", preferredPositions: ["ZAG"], sector: "DEF", xPercent: 70, yPercent: 68 },
  { zoneId: "ld", label: "LD", roleLabel: "LD", preferredPositions: ["LD", "ALA"], sector: "DEF", xPercent: 87, yPercent: 72 },
  // Deep defense line
  { zoneId: "zag_dl", label: "ZAG", roleLabel: "ZAG", preferredPositions: ["ZAG"], sector: "DEF", xPercent: 34, yPercent: 77 },
  { zoneId: "zag_dc", label: "ZAG", roleLabel: "ZAG", preferredPositions: ["ZAG"], sector: "DEF", xPercent: 50, yPercent: 78 },
  { zoneId: "zag_dr", label: "ZAG", roleLabel: "ZAG", preferredPositions: ["ZAG"], sector: "DEF", xPercent: 66, yPercent: 77 },
  // Goalkeeper
  { zoneId: "gol", label: "GOL", roleLabel: "GOL", preferredPositions: ["GOL"], sector: "GK", xPercent: 50, yPercent: 88 },
];

export function deriveCustomFormationLabel(slots: readonly FormationSlot[]): string {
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

export const MAX_BENCH_SIZE = 12;

export interface ResolvedSquadLineup {
  readonly formation: TacticalFormation;
  readonly formationLabel?: string;
  readonly isCustomFormation?: boolean;
  readonly slots: readonly ResolvedPitchSlot[];
  readonly orderedStarterIds: readonly string[];
  readonly orderedBenchIds: readonly string[];
  readonly shirtNumbersByPlayerId: Readonly<Record<string, number>>;
  readonly ratings: SquadSectorRatings;
  readonly roles: SetPieceRoles;
}

function getPositionSector(pos: Position): PitchSector {
  switch (pos) {
    case "GOL":
      return "GK";
    case "ZAG":
    case "LD":
    case "LE":
    case "ALA":
      return "DEF";
    case "VOL":
    case "MC":
    case "MEI":
    case "MD":
    case "ME":
      return "MID";
    case "PD":
    case "PE":
    case "SA":
    case "ATA":
      return "ATT";
  }
}

export const FORMATION_SLOTS: Readonly<Record<TacticalFormation, readonly FormationSlot[]>> = {
  "5-4-1": [
    { index: 0, roleLabel: "GOL", preferredPositions: ["GOL"], sector: "GK", xPercent: 50, yPercent: 88, defaultNumber: 1 },
    { index: 1, roleLabel: "LE", preferredPositions: ["LE", "ALA"], sector: "DEF", xPercent: 13, yPercent: 67, defaultNumber: 6 },
    { index: 2, roleLabel: "ZAG", preferredPositions: ["ZAG"], sector: "DEF", xPercent: 32, yPercent: 74, defaultNumber: 4 },
    { index: 3, roleLabel: "ZAG", preferredPositions: ["ZAG"], sector: "DEF", xPercent: 50, yPercent: 76, defaultNumber: 3 },
    { index: 4, roleLabel: "ZAG", preferredPositions: ["ZAG"], sector: "DEF", xPercent: 68, yPercent: 74, defaultNumber: 5 },
    { index: 5, roleLabel: "LD", preferredPositions: ["LD", "ALA"], sector: "DEF", xPercent: 87, yPercent: 67, defaultNumber: 2 },
    { index: 6, roleLabel: "ME", preferredPositions: ["ME", "PE", "MEI"], sector: "MID", xPercent: 16, yPercent: 45, defaultNumber: 11 },
    { index: 7, roleLabel: "VOL", preferredPositions: ["VOL", "MC"], sector: "MID", xPercent: 39, yPercent: 48, defaultNumber: 8 },
    { index: 8, roleLabel: "MC", preferredPositions: ["MC", "MEI", "VOL"], sector: "MID", xPercent: 61, yPercent: 48, defaultNumber: 10 },
    { index: 9, roleLabel: "MD", preferredPositions: ["MD", "PD", "MEI"], sector: "MID", xPercent: 84, yPercent: 45, defaultNumber: 7 },
    { index: 10, roleLabel: "ATA", preferredPositions: ["ATA", "SA"], sector: "ATT", xPercent: 50, yPercent: 18, defaultNumber: 9 },
  ],
  "4-5-1": [
    { index: 0, roleLabel: "GOL", preferredPositions: ["GOL"], sector: "GK", xPercent: 50, yPercent: 88, defaultNumber: 1 },
    { index: 1, roleLabel: "LE", preferredPositions: ["LE", "ALA"], sector: "DEF", xPercent: 14, yPercent: 73, defaultNumber: 6 },
    { index: 2, roleLabel: "ZAG", preferredPositions: ["ZAG"], sector: "DEF", xPercent: 38, yPercent: 75, defaultNumber: 3 },
    { index: 3, roleLabel: "ZAG", preferredPositions: ["ZAG"], sector: "DEF", xPercent: 62, yPercent: 75, defaultNumber: 4 },
    { index: 4, roleLabel: "LD", preferredPositions: ["LD", "ALA"], sector: "DEF", xPercent: 86, yPercent: 73, defaultNumber: 2 },
    { index: 5, roleLabel: "ME", preferredPositions: ["ME", "PE", "MEI"], sector: "MID", xPercent: 14, yPercent: 44, defaultNumber: 11 },
    { index: 6, roleLabel: "VOL", preferredPositions: ["VOL", "MC"], sector: "MID", xPercent: 32, yPercent: 53, defaultNumber: 5 },
    { index: 7, roleLabel: "MC", preferredPositions: ["MC", "VOL"], sector: "MID", xPercent: 50, yPercent: 44, defaultNumber: 8 },
    { index: 8, roleLabel: "MEI", preferredPositions: ["MEI", "MC"], sector: "MID", xPercent: 68, yPercent: 53, defaultNumber: 10 },
    { index: 9, roleLabel: "MD", preferredPositions: ["MD", "PD", "MEI"], sector: "MID", xPercent: 86, yPercent: 44, defaultNumber: 7 },
    { index: 10, roleLabel: "ATA", preferredPositions: ["ATA", "SA"], sector: "ATT", xPercent: 50, yPercent: 17, defaultNumber: 9 },
  ],
  "3-4-3": [
    { index: 0, roleLabel: "GOL", preferredPositions: ["GOL"], sector: "GK", xPercent: 50, yPercent: 88, defaultNumber: 1 },
    { index: 1, roleLabel: "ZAG", preferredPositions: ["ZAG", "LE"], sector: "DEF", xPercent: 27, yPercent: 74, defaultNumber: 4 },
    { index: 2, roleLabel: "ZAG", preferredPositions: ["ZAG"], sector: "DEF", xPercent: 50, yPercent: 76, defaultNumber: 3 },
    { index: 3, roleLabel: "ZAG", preferredPositions: ["ZAG", "LD"], sector: "DEF", xPercent: 73, yPercent: 74, defaultNumber: 2 },
    { index: 4, roleLabel: "ME", preferredPositions: ["ME", "ALA", "LE"], sector: "MID", xPercent: 14, yPercent: 48, defaultNumber: 6 },
    { index: 5, roleLabel: "VOL", preferredPositions: ["VOL", "MC"], sector: "MID", xPercent: 39, yPercent: 50, defaultNumber: 5 },
    { index: 6, roleLabel: "MC", preferredPositions: ["MC", "MEI", "VOL"], sector: "MID", xPercent: 61, yPercent: 50, defaultNumber: 8 },
    { index: 7, roleLabel: "MD", preferredPositions: ["MD", "ALA", "LD"], sector: "MID", xPercent: 86, yPercent: 48, defaultNumber: 10 },
    { index: 8, roleLabel: "PE", preferredPositions: ["PE", "ME", "SA"], sector: "ATT", xPercent: 19, yPercent: 24, defaultNumber: 11 },
    { index: 9, roleLabel: "ATA", preferredPositions: ["ATA", "SA"], sector: "ATT", xPercent: 50, yPercent: 17, defaultNumber: 9 },
    { index: 10, roleLabel: "PD", preferredPositions: ["PD", "MD", "SA"], sector: "ATT", xPercent: 81, yPercent: 24, defaultNumber: 7 },
  ],
  "4-4-2": [
    { index: 0, roleLabel: "GOL", preferredPositions: ["GOL"], sector: "GK", xPercent: 50, yPercent: 88, defaultNumber: 1 },
    { index: 1, roleLabel: "LE", preferredPositions: ["LE", "ALA"], sector: "DEF", xPercent: 14, yPercent: 72, defaultNumber: 6 },
    { index: 2, roleLabel: "ZAG", preferredPositions: ["ZAG"], sector: "DEF", xPercent: 38, yPercent: 74, defaultNumber: 3 },
    { index: 3, roleLabel: "ZAG", preferredPositions: ["ZAG"], sector: "DEF", xPercent: 62, yPercent: 74, defaultNumber: 4 },
    { index: 4, roleLabel: "LD", preferredPositions: ["LD", "ALA"], sector: "DEF", xPercent: 86, yPercent: 72, defaultNumber: 2 },
    { index: 5, roleLabel: "ME", preferredPositions: ["ME", "PE", "MEI"], sector: "MID", xPercent: 15, yPercent: 47, defaultNumber: 11 },
    { index: 6, roleLabel: "VOL", preferredPositions: ["VOL", "MC"], sector: "MID", xPercent: 39, yPercent: 51, defaultNumber: 5 },
    { index: 7, roleLabel: "MC", preferredPositions: ["MC", "MEI", "VOL"], sector: "MID", xPercent: 61, yPercent: 49, defaultNumber: 8 },
    { index: 8, roleLabel: "MD", preferredPositions: ["MD", "PD", "MEI"], sector: "MID", xPercent: 85, yPercent: 47, defaultNumber: 7 },
    { index: 9, roleLabel: "SA", preferredPositions: ["SA", "ATA", "MEI"], sector: "ATT", xPercent: 36, yPercent: 21, defaultNumber: 10 },
    { index: 10, roleLabel: "ATA", preferredPositions: ["ATA", "SA"], sector: "ATT", xPercent: 64, yPercent: 18, defaultNumber: 9 },
  ],
  "4-3-3": [
    { index: 0, roleLabel: "GOL", preferredPositions: ["GOL"], sector: "GK", xPercent: 50, yPercent: 88, defaultNumber: 1 },
    { index: 1, roleLabel: "LE", preferredPositions: ["LE", "ALA"], sector: "DEF", xPercent: 14, yPercent: 72, defaultNumber: 6 },
    { index: 2, roleLabel: "ZAG", preferredPositions: ["ZAG"], sector: "DEF", xPercent: 38, yPercent: 74, defaultNumber: 3 },
    { index: 3, roleLabel: "ZAG", preferredPositions: ["ZAG"], sector: "DEF", xPercent: 62, yPercent: 74, defaultNumber: 4 },
    { index: 4, roleLabel: "LD", preferredPositions: ["LD", "ALA"], sector: "DEF", xPercent: 86, yPercent: 72, defaultNumber: 2 },
    { index: 5, roleLabel: "VOL", preferredPositions: ["VOL", "MC"], sector: "MID", xPercent: 50, yPercent: 55, defaultNumber: 5 },
    { index: 6, roleLabel: "MC", preferredPositions: ["MC", "MEI", "VOL"], sector: "MID", xPercent: 29, yPercent: 46, defaultNumber: 8 },
    { index: 7, roleLabel: "MEI", preferredPositions: ["MEI", "MC"], sector: "MID", xPercent: 71, yPercent: 46, defaultNumber: 10 },
    { index: 8, roleLabel: "PE", preferredPositions: ["PE", "ME", "SA"], sector: "ATT", xPercent: 18, yPercent: 24, defaultNumber: 11 },
    { index: 9, roleLabel: "ATA", preferredPositions: ["ATA", "SA"], sector: "ATT", xPercent: 50, yPercent: 17, defaultNumber: 9 },
    { index: 10, roleLabel: "PD", preferredPositions: ["PD", "MD", "SA"], sector: "ATT", xPercent: 82, yPercent: 24, defaultNumber: 7 },
  ],
  "3-5-2": [
    { index: 0, roleLabel: "GOL", preferredPositions: ["GOL"], sector: "GK", xPercent: 50, yPercent: 88, defaultNumber: 1 },
    { index: 1, roleLabel: "ZAG", preferredPositions: ["ZAG", "LE"], sector: "DEF", xPercent: 27, yPercent: 74, defaultNumber: 4 },
    { index: 2, roleLabel: "ZAG", preferredPositions: ["ZAG"], sector: "DEF", xPercent: 50, yPercent: 76, defaultNumber: 3 },
    { index: 3, roleLabel: "ZAG", preferredPositions: ["ZAG", "LD"], sector: "DEF", xPercent: 73, yPercent: 74, defaultNumber: 2 },
    { index: 4, roleLabel: "ALA", preferredPositions: ["LE", "ALA", "ME"], sector: "MID", xPercent: 13, yPercent: 50, defaultNumber: 6 },
    { index: 5, roleLabel: "VOL", preferredPositions: ["VOL", "MC"], sector: "MID", xPercent: 37, yPercent: 55, defaultNumber: 5 },
    { index: 6, roleLabel: "MC", preferredPositions: ["MC", "VOL", "MEI"], sector: "MID", xPercent: 63, yPercent: 55, defaultNumber: 8 },
    { index: 7, roleLabel: "MEI", preferredPositions: ["MEI", "MC", "SA"], sector: "MID", xPercent: 50, yPercent: 38, defaultNumber: 10 },
    { index: 8, roleLabel: "ALA", preferredPositions: ["LD", "ALA", "MD"], sector: "MID", xPercent: 87, yPercent: 50, defaultNumber: 7 },
    { index: 9, roleLabel: "SA", preferredPositions: ["SA", "ATA", "PE"], sector: "ATT", xPercent: 36, yPercent: 20, defaultNumber: 11 },
    { index: 10, roleLabel: "ATA", preferredPositions: ["ATA", "SA"], sector: "ATT", xPercent: 64, yPercent: 18, defaultNumber: 9 },
  ],
  "4-2-3-1": [
    { index: 0, roleLabel: "GOL", preferredPositions: ["GOL"], sector: "GK", xPercent: 50, yPercent: 88, defaultNumber: 1 },
    { index: 1, roleLabel: "LE", preferredPositions: ["LE", "ALA"], sector: "DEF", xPercent: 14, yPercent: 73, defaultNumber: 6 },
    { index: 2, roleLabel: "ZAG", preferredPositions: ["ZAG"], sector: "DEF", xPercent: 38, yPercent: 75, defaultNumber: 3 },
    { index: 3, roleLabel: "ZAG", preferredPositions: ["ZAG"], sector: "DEF", xPercent: 62, yPercent: 75, defaultNumber: 4 },
    { index: 4, roleLabel: "LD", preferredPositions: ["LD", "ALA"], sector: "DEF", xPercent: 86, yPercent: 73, defaultNumber: 2 },
    { index: 5, roleLabel: "VOL", preferredPositions: ["VOL", "MC"], sector: "MID", xPercent: 36, yPercent: 57, defaultNumber: 5 },
    { index: 6, roleLabel: "MC", preferredPositions: ["MC", "VOL"], sector: "MID", xPercent: 64, yPercent: 57, defaultNumber: 8 },
    { index: 7, roleLabel: "ME", preferredPositions: ["ME", "PE", "MEI"], sector: "MID", xPercent: 18, yPercent: 38, defaultNumber: 11 },
    { index: 8, roleLabel: "MEI", preferredPositions: ["MEI", "SA", "MC"], sector: "MID", xPercent: 50, yPercent: 37, defaultNumber: 10 },
    { index: 9, roleLabel: "MD", preferredPositions: ["MD", "PD", "MEI"], sector: "MID", xPercent: 82, yPercent: 38, defaultNumber: 7 },
    { index: 10, roleLabel: "ATA", preferredPositions: ["ATA", "SA"], sector: "ATT", xPercent: 50, yPercent: 17, defaultNumber: 9 },
  ],
  "5-3-2": [
    { index: 0, roleLabel: "GOL", preferredPositions: ["GOL"], sector: "GK", xPercent: 50, yPercent: 88, defaultNumber: 1 },
    { index: 1, roleLabel: "LE", preferredPositions: ["LE", "ALA"], sector: "DEF", xPercent: 13, yPercent: 67, defaultNumber: 6 },
    { index: 2, roleLabel: "ZAG", preferredPositions: ["ZAG"], sector: "DEF", xPercent: 32, yPercent: 74, defaultNumber: 4 },
    { index: 3, roleLabel: "ZAG", preferredPositions: ["ZAG"], sector: "DEF", xPercent: 50, yPercent: 76, defaultNumber: 3 },
    { index: 4, roleLabel: "ZAG", preferredPositions: ["ZAG"], sector: "DEF", xPercent: 68, yPercent: 74, defaultNumber: 5 },
    { index: 5, roleLabel: "LD", preferredPositions: ["LD", "ALA"], sector: "DEF", xPercent: 87, yPercent: 67, defaultNumber: 2 },
    { index: 6, roleLabel: "MC", preferredPositions: ["MC", "VOL", "ME"], sector: "MID", xPercent: 28, yPercent: 48, defaultNumber: 8 },
    { index: 7, roleLabel: "VOL", preferredPositions: ["VOL", "MC"], sector: "MID", xPercent: 50, yPercent: 52, defaultNumber: 7 },
    { index: 8, roleLabel: "MEI", preferredPositions: ["MEI", "MC", "MD"], sector: "MID", xPercent: 72, yPercent: 48, defaultNumber: 10 },
    { index: 9, roleLabel: "SA", preferredPositions: ["SA", "ATA", "PE"], sector: "ATT", xPercent: 36, yPercent: 21, defaultNumber: 11 },
    { index: 10, roleLabel: "ATA", preferredPositions: ["ATA", "SA"], sector: "ATT", xPercent: 64, yPercent: 18, defaultNumber: 9 },
  ],
  "4-1-4-1": [
    { index: 0, roleLabel: "GOL", preferredPositions: ["GOL"], sector: "GK", xPercent: 50, yPercent: 88, defaultNumber: 1 },
    { index: 1, roleLabel: "LE", preferredPositions: ["LE", "ALA"], sector: "DEF", xPercent: 14, yPercent: 73, defaultNumber: 6 },
    { index: 2, roleLabel: "ZAG", preferredPositions: ["ZAG"], sector: "DEF", xPercent: 38, yPercent: 75, defaultNumber: 3 },
    { index: 3, roleLabel: "ZAG", preferredPositions: ["ZAG"], sector: "DEF", xPercent: 62, yPercent: 75, defaultNumber: 4 },
    { index: 4, roleLabel: "LD", preferredPositions: ["LD", "ALA"], sector: "DEF", xPercent: 86, yPercent: 73, defaultNumber: 2 },
    { index: 5, roleLabel: "VOL", preferredPositions: ["VOL", "MC"], sector: "MID", xPercent: 50, yPercent: 58, defaultNumber: 5 },
    { index: 6, roleLabel: "ME", preferredPositions: ["ME", "PE", "MEI"], sector: "MID", xPercent: 15, yPercent: 40, defaultNumber: 11 },
    { index: 7, roleLabel: "MC", preferredPositions: ["MC", "VOL", "MEI"], sector: "MID", xPercent: 38, yPercent: 41, defaultNumber: 8 },
    { index: 8, roleLabel: "MEI", preferredPositions: ["MEI", "MC"], sector: "MID", xPercent: 62, yPercent: 41, defaultNumber: 10 },
    { index: 9, roleLabel: "MD", preferredPositions: ["MD", "PD", "MEI"], sector: "MID", xPercent: 85, yPercent: 40, defaultNumber: 7 },
    { index: 10, roleLabel: "ATA", preferredPositions: ["ATA", "SA"], sector: "ATT", xPercent: 50, yPercent: 17, defaultNumber: 9 },
  ],
};

const RIGHT_SIDE_POSITIONS: ReadonlySet<Position> = new Set(["LD", "MD", "PD"]);
const LEFT_SIDE_POSITIONS: ReadonlySet<Position> = new Set(["LE", "ME", "PE"]);

export function evaluatePositionFit(player: Player, slot: FormationSlot): PositionFit {
  if (
    player.primaryPosition === slot.roleLabel ||
    slot.preferredPositions.includes(player.primaryPosition)
  ) {
    return "natural";
  }

  if (
    player.secondaryPositions.some(
      (sec) => sec === slot.roleLabel || slot.preferredPositions.includes(sec),
    )
  ) {
    return "adapted";
  }

  const playerSector = getPositionSector(player.primaryPosition);
  if (playerSector !== "GK" && slot.sector !== "GK" && playerSector === slot.sector) {
    return "adapted";
  }

  return "out_of_position";
}

function getSlotSidePreference(slot: FormationSlot): "left" | "right" | "center" {
  if (slot.preferredPositions.some((p) => RIGHT_SIDE_POSITIONS.has(p))) return "right";
  if (slot.preferredPositions.some((p) => LEFT_SIDE_POSITIONS.has(p))) return "left";
  return "center";
}

function getPlayerSideBias(player: Player): "left" | "right" | "center" {
  const all = [player.primaryPosition, ...player.secondaryPositions];
  const hasRight = all.some((p) => RIGHT_SIDE_POSITIONS.has(p));
  const hasLeft = all.some((p) => LEFT_SIDE_POSITIONS.has(p));
  if (hasRight && !hasLeft) return "right";
  if (hasLeft && !hasRight) return "left";
  return "center";
}

function scorePlayerForSlot(player: Player, slot: FormationSlot, isPreferredStarter: boolean): number {
  const fit = evaluatePositionFit(player, slot);
  const playerSector = getPositionSector(player.primaryPosition);

  let score = player.overall;

  if (slot.sector === "GK") {
    score += playerSector === "GK" ? 1000 : -1000;
  } else if (playerSector === "GK") {
    score -= 1000;
  }

  if (player.primaryPosition === slot.roleLabel) score += 60;
  else if (fit === "natural") score += 45;
  else if (fit === "adapted") score += 20;
  else score -= 35;

  const slotSide = getSlotSidePreference(slot);
  const playerSide = getPlayerSideBias(player);
  if (slotSide !== "center" && playerSide !== "center") {
    if (slotSide === playerSide) score += 14;
    else score -= 18;
  }

  if (isPreferredStarter) score += 250;
  return score;
}

export function arrangeStartersForFormation(
  preferredStarters: readonly Player[],
  fullSquad: readonly Player[],
  formation: TacticalFormation,
): readonly Player[] {
  const slots = FORMATION_SLOTS[formation];
  const preferredSet = new Set(preferredStarters.map((p) => p.id));

  // Deduplicate pool keeping preferred starters prioritized
  const poolMap = new Map<string, Player>();
  for (const p of preferredStarters) poolMap.set(p.id, p);
  for (const p of fullSquad) {
    if (!poolMap.has(p.id)) poolMap.set(p.id, p);
  }
  const pool = [...poolMap.values()];

  const assigned: Array<Player | null> = Array.from({ length: slots.length }, () => null);
  const usedIds = new Set<string>();

  // Assign GK slot first, then greedy best-score matching across all remaining slots
  const candidates: Array<{ slotIdx: number; player: Player; score: number }> = [];
  for (const slot of slots) {
    for (const player of pool) {
      candidates.push({
        slotIdx: slot.index,
        player,
        score: scorePlayerForSlot(player, slot, preferredSet.has(player.id)),
      });
    }
  }
  candidates.sort((a, b) => b.score - a.score);

  for (const cand of candidates) {
    if (assigned[cand.slotIdx] !== null) continue;
    if (usedIds.has(cand.player.id)) continue;
    assigned[cand.slotIdx] = cand.player;
    usedIds.add(cand.player.id);
    if (usedIds.size >= slots.length) break;
  }

  return assigned.filter((p): p is Player => p !== null);
}

export function autoPickBestLineup(
  squad: readonly Player[],
  formation: TacticalFormation,
  currentDate: string,
): readonly string[] {
  const slots = FORMATION_SLOTS[formation];
  const assigned: Array<Player | null> = Array.from({ length: slots.length }, () => null);
  const usedIds = new Set<string>();

  const candidates: Array<{ slotIdx: number; player: Player; score: number }> = [];
  for (const slot of slots) {
    for (const player of squad) {
      const unavailable =
        player.suspendedMatches > 0 ||
        (player.injuredUntil !== null && player.injuredUntil > currentDate);
      const base = scorePlayerForSlot(player, slot, false);
      const staminaAdj = (player.stamina - 70) * 0.25;
      const penalty = unavailable ? -500 : 0;
      candidates.push({
        slotIdx: slot.index,
        player,
        score: base + staminaAdj + penalty,
      });
    }
  }
  candidates.sort((a, b) => b.score - a.score);

  for (const cand of candidates) {
    if (assigned[cand.slotIdx] !== null) continue;
    if (usedIds.has(cand.player.id)) continue;
    assigned[cand.slotIdx] = cand.player;
    usedIds.add(cand.player.id);
    if (usedIds.size >= slots.length) break;
  }

  return assigned.filter((p): p is Player => p !== null).map((p) => p.id);
}

function averageOverall(players: readonly Player[]): number {
  if (players.length === 0) return 0;
  const total = players.reduce((sum, p) => sum + p.overall, 0);
  return Math.round(total / players.length);
}

function computeSectorRatings(slots: readonly ResolvedPitchSlot[], playerById: ReadonlyMap<string, Player>): SquadSectorRatings {
  const all: Player[] = [];
  const att: Player[] = [];
  const mid: Player[] = [];
  const def: Player[] = [];

  for (const rs of slots) {
    if (!rs.playerId) continue;
    const player = playerById.get(rs.playerId);
    if (!player) continue;
    all.push(player);
    if (rs.slot.sector === "ATT") att.push(player);
    else if (rs.slot.sector === "MID") mid.push(player);
    else def.push(player);
  }

  return {
    overall: averageOverall(all),
    attack: averageOverall(att),
    midfield: averageOverall(mid),
    defense: averageOverall(def),
  };
}

export function resolveEffectiveRoles(
  club: Club,
  starters: readonly Player[],
): SetPieceRoles {
  if (starters.length === 0) {
    return { captainId: null, freeKickTakerId: null, cornerTakerId: null };
  }

  const starterById = new Map(starters.map((p) => [p.id, p]));
  const outfield = starters.filter((p) => p.primaryPosition !== "GOL");
  const outfieldPool = outfield.length > 0 ? outfield : starters;

  const pickCaptain = (): string | null => {
    if (club.tactics.captainId && starterById.has(club.tactics.captainId)) {
      return club.tactics.captainId;
    }
    const sorted = [...starters].sort((a, b) => {
      const aLead = a.playStyles.includes("leader") ? 1 : 0;
      const bLead = b.playStyles.includes("leader") ? 1 : 0;
      if (aLead !== bLead) return bLead - aLead;
      const aScore = a.overall + a.age * 0.6 + Math.min(a.seasonsAtClub, 5) * 2;
      const bScore = b.overall + b.age * 0.6 + Math.min(b.seasonsAtClub, 5) * 2;
      return bScore - aScore;
    });
    return sorted[0]?.id ?? null;
  };

  const pickFreeKickTaker = (): string | null => {
    if (club.tactics.freeKickTakerId && starterById.has(club.tactics.freeKickTakerId)) {
      return club.tactics.freeKickTakerId;
    }
    const sorted = [...outfieldPool].sort((a, b) => {
      const score = (p: Player) => {
        const shooting = p.attributes.kind === "outfield" ? p.attributes.shooting : 20;
        const passing = p.attributes.kind === "outfield" ? p.attributes.passing : 20;
        return (
          shooting * 0.55 +
          passing * 0.45 +
          (p.playStyles.includes("dead_ball") ? 18 : 0) +
          (p.playStyles.includes("finesse_shot") ? 8 : 0)
        );
      };
      return score(b) - score(a);
    });
    return sorted[0]?.id ?? null;
  };

  const pickCornerTaker = (): string | null => {
    if (club.tactics.cornerTakerId && starterById.has(club.tactics.cornerTakerId)) {
      return club.tactics.cornerTakerId;
    }
    const sorted = [...outfieldPool].sort((a, b) => {
      const score = (p: Player) => {
        const passing = p.attributes.kind === "outfield" ? p.attributes.passing : 20;
        const dribbling = p.attributes.kind === "outfield" ? p.attributes.dribbling : 20;
        return (
          passing * 0.72 +
          dribbling * 0.28 +
          (p.playStyles.includes("dead_ball") ? 16 : 0) +
          (p.playStyles.includes("playmaker") ? 10 : 0)
        );
      };
      return score(b) - score(a);
    });
    return sorted[0]?.id ?? null;
  };

  return {
    captainId: pickCaptain(),
    freeKickTakerId: pickFreeKickTaker(),
    cornerTakerId: pickCornerTaker(),
  };
}

export function resolveBenchIds(
  club: Club,
  squad: readonly Player[],
  starterIds: readonly string[],
): string[] {
  const starterSet = new Set(starterIds);
  const playerById = new Map(squad.map((p) => [p.id, p]));

  if (club.tactics.benchIds !== undefined) {
    const out: string[] = [];
    const seen = new Set<string>();
    for (const id of club.tactics.benchIds) {
      if (starterSet.has(id) || seen.has(id) || !playerById.has(id)) continue;
      seen.add(id);
      out.push(id);
      if (out.length >= MAX_BENCH_SIZE) break;
    }
    return out;
  }

  return squad
    .filter((p) => !starterSet.has(p.id))
    .sort((a, b) => {
      const aGk = a.primaryPosition === "GOL" ? 0 : 1;
      const bGk = b.primaryPosition === "GOL" ? 0 : 1;
      if (aGk !== bGk) return aGk - bGk;
      return b.overall - a.overall;
    })
    .slice(0, MAX_BENCH_SIZE)
    .map((p) => p.id);
}

export function autoPickBenchIds(
  squad: readonly Player[],
  starterIds: readonly string[],
  currentDate: string,
): string[] {
  const starterSet = new Set(starterIds);
  return squad
    .filter((p) => !starterSet.has(p.id))
    .sort((a, b) => {
      const aAvail = !(a.injuredUntil && a.injuredUntil > currentDate) && a.suspendedMatches === 0 ? 0 : 1;
      const bAvail = !(b.injuredUntil && b.injuredUntil > currentDate) && b.suspendedMatches === 0 ? 0 : 1;
      if (aAvail !== bAvail) return aAvail - bAvail;
      const aGk = a.primaryPosition === "GOL" ? 0 : 1;
      const bGk = b.primaryPosition === "GOL" ? 0 : 1;
      if (aGk !== bGk) return aGk - bGk;
      return b.overall - a.overall;
    })
    .slice(0, MAX_BENCH_SIZE)
    .map((p) => p.id);
}

export function resolveSquadLineup(
  club: Club,
  squad: readonly Player[],
): ResolvedSquadLineup {
  const formation = club.tactics.formation;
  const hasCustomSlots = Boolean(club.tactics.customSlots && club.tactics.customSlots.length === 11);
  const formationSlots: readonly FormationSlot[] = hasCustomSlots
    ? club.tactics.customSlots!.map((cs) => ({
        index: cs.index,
        roleLabel: cs.roleLabel,
        preferredPositions:
          TACTICAL_PITCH_ZONES.find((z) => z.zoneId === cs.zoneId)?.preferredPositions ?? [cs.roleLabel],
        sector: cs.sector,
        xPercent: cs.xPercent,
        yPercent: cs.yPercent,
        defaultNumber: cs.defaultNumber,
      }))
    : FORMATION_SLOTS[formation];
  const playerById = new Map(squad.map((p) => [p.id, p]));

  const hasValidSlotOrder =
    (hasCustomSlots || club.tactics.slotOrdered === true) &&
    club.tactics.starterIds.length === 11 &&
    new Set(club.tactics.starterIds).size === 11 &&
    club.tactics.starterIds.every((id) => playerById.has(id));

  let orderedPlayers: readonly Player[];
  if (hasValidSlotOrder) {
    orderedPlayers = club.tactics.starterIds
      .map((id) => playerById.get(id))
      .filter((p): p is Player => p !== undefined);
  } else {
    const preferredStarters = club.tactics.starterIds
      .map((id) => playerById.get(id))
      .filter((p): p is Player => p !== undefined);
    orderedPlayers = arrangeStartersForFormation(preferredStarters, squad, formation);
  }

  const shirtNumbersByPlayerId: Record<string, number> = {};
  const starterIdSet = new Set<string>();

  const slots: ResolvedPitchSlot[] = formationSlots.map((slot, idx) => {
    const player = orderedPlayers[idx] ?? null;
    if (player) {
      shirtNumbersByPlayerId[player.id] = slot.defaultNumber;
      starterIdSet.add(player.id);
    }
    return {
      slot,
      playerId: player?.id ?? null,
      shirtNumber: slot.defaultNumber,
      fit: player ? evaluatePositionFit(player, slot) : "out_of_position",
    };
  });

  // Assign unique numbers starting at 12 for bench first, then unlisted players
  const orderedStarterIds = orderedPlayers.map((p) => p.id);
  const orderedBenchIds = resolveBenchIds(club, squad, orderedStarterIds);
  const benchSet = new Set(orderedBenchIds);
  const unlisted = squad
    .filter((p) => !starterIdSet.has(p.id) && !benchSet.has(p.id))
    .sort((a, b) => b.overall - a.overall);

  let nextNumber = 12;
  for (const benchId of orderedBenchIds) {
    shirtNumbersByPlayerId[benchId] = nextNumber;
    nextNumber += 1;
  }
  for (const reserve of unlisted) {
    shirtNumbersByPlayerId[reserve.id] = nextNumber;
    nextNumber += 1;
  }

  return {
    formation,
    formationLabel: hasCustomSlots
      ? `${deriveCustomFormationLabel(formationSlots)} (Custom)`
      : formation,
    isCustomFormation: hasCustomSlots,
    slots,
    orderedStarterIds,
    orderedBenchIds,
    shirtNumbersByPlayerId,
    ratings: computeSectorRatings(slots, playerById),
    roles: resolveEffectiveRoles(club, orderedPlayers),
  };
}

