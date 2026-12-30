import { z } from "zod";
import type { GameSave } from "@/domain/entities/save";

const GameSaveMinimalSchema = z.object({
  id: z.string().min(1),
  name: z.string().min(1).max(120),
  gameMode: z.enum(["classic", "realistic"]),
  currentDate: z.string().regex(/^\d{4}-\d{2}-\d{2}$/),
  userClubId: z.string().nullable(),
  boardConfidence: z.number().min(0).max(100),
  activeCountryCodes: z.array(z.string()),
  rngState: z.number(),
  snapshotVersion: z.number().int().min(1),
  world: z.object({
    regions: z.array(z.unknown()),
    leagues: z.array(z.unknown()),
    seasons: z.array(z.unknown()),
    clubs: z.array(z.unknown()),
    players: z.array(z.unknown()),
    playerHistory: z.array(z.unknown()),
    contracts: z.array(z.unknown()),
    sponsorships: z.array(z.unknown()),
    loans: z.array(z.unknown()),
    stadiumEvents: z.array(z.unknown()),
    fixtures: z.array(z.unknown()),
    matchLogs: z.array(z.unknown()),
    awards: z.array(z.unknown()),
    news: z.array(z.unknown()),
  }),
});

const SaveBackupEnvelopeSchema = z.object({
  format: z.literal("brasfoot-web-save"),
  version: z.literal(1),
  exportedAt: z.string(),
  save: GameSaveMinimalSchema,
});

export function serializeSaveBackup(save: GameSave): string {
  return JSON.stringify(
    {
      format: "brasfoot-web-save",
      version: 1,
      exportedAt: new Date().toISOString(),
      save,
    },
    null,
    2,
  );
}

export type ParseSaveBackupResult =
  | { readonly ok: true; readonly save: GameSave }
  | { readonly ok: false; readonly error: string };

export function parseSaveBackup(rawJson: string): ParseSaveBackupResult {
  try {
    const parsed: unknown = JSON.parse(rawJson);
    const envelope = SaveBackupEnvelopeSchema.safeParse(parsed);
    if (!envelope.success) {
      return {
        ok: false,
        error: "Arquivo de backup inválido ou incompatível.",
      };
    }
    return {
      ok: true,
      save: envelope.data.save as unknown as GameSave,
    };
  } catch {
    return {
      ok: false,
      error: "Não foi possível ler o arquivo JSON.",
    };
  }
}

