import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";
import type {
  LiveMatchSessionDto,
  LivePenaltyDecisionDto,
} from "@/application/dtos/game-view.dto";
import { commitLiveMatch } from "@/application/use-cases/commit-live-match.use-case";
import type { CustomPitchSlot } from "@/domain/entities/club";

import { readJsonBody } from "@/infrastructure/http/read-json-body";
import { jsonGzipResponse } from "@/infrastructure/http/json-response";

export const dynamic = "force-dynamic";
export const maxDuration = 60;

const customSlotSchema = z.object({
  index: z.number().int().min(0).max(10),
  zoneId: z.string().min(1),
  roleLabel: z.enum([
    "GOL",
    "ZAG",
    "LD",
    "LE",
    "ALA",
    "VOL",
    "MC",
    "MEI",
    "MD",
    "ME",
    "PD",
    "PE",
    "SA",
    "ATA",
  ]),
  sector: z.enum(["GK", "DEF", "MID", "ATT"]),
  xPercent: z.number().min(0).max(100),
  yPercent: z.number().min(0).max(100),
  defaultNumber: z.number().int().min(1).max(99),
});

const bodySchema = z.object({
  liveMatch: z.object({ fixture: z.object({ id: z.string() }).passthrough() }).passthrough(),
  overrideMentality: z.enum(["defensive", "balanced", "attacking"]).optional(),
  overrideFormation: z
    .enum([
      "5-4-1",
      "5-3-2",
      "4-5-1",
      "4-4-2",
      "4-3-3",
      "3-5-2",
      "3-4-3",
      "4-2-3-1",
      "4-1-4-1",
    ])
    .optional(),
  overrideMarkingStyle: z.enum(["light", "heavy", "very_heavy"]).optional(),
  overrideAttackFocus: z.enum(["center", "wings"]).optional(),
  overrideCustomSlots: z.array(customSlotSchema).length(11).nullable().optional(),
  liveSubs: z
    .array(
      z.object({
        playerId: z.string().min(1),
        outPlayerId: z.string().min(1).optional(),
        minute: z.number().int().min(1).max(90),
      }),
    )
    .max(5)
    .optional(),
  livePenalties: z
    .array(
      z.object({
        penaltyMinute: z.number().int().min(1).max(120),
        side: z.enum(["for", "against"]).optional(),
        kickerId: z.string().min(1),
        kickerName: z.string().min(1),
        scored: z.boolean(),
        outcome: z.enum(["goal", "saved", "missed"]),
        originallyScored: z.boolean(),
        originalOutcomeMinute: z.number().int().min(1).max(120),
        originalScorerId: z.string().nullable(),
        description: z.string().min(1),
      }),
    )
    .max(10)
    .optional(),
  unlockedEntries: z.array(z.tuple([z.string(), z.string()])).default([]),
});

export async function POST(req: NextRequest) {
  try {
    const raw: unknown = await readJsonBody(req);
    const parsed = bodySchema.safeParse(raw);
    if (!parsed.success) {
      return NextResponse.json({ error: "Dados da partida inválidos." }, { status: 400 });
    }
    const result = commitLiveMatch(
      parsed.data.liveMatch as unknown as LiveMatchSessionDto,
      parsed.data.overrideMentality,
      parsed.data.liveSubs,
      new Map(parsed.data.unlockedEntries),
      parsed.data.overrideFormation,
      parsed.data.livePenalties as readonly LivePenaltyDecisionDto[] | undefined,
      parsed.data.overrideMarkingStyle,
      parsed.data.overrideAttackFocus,
      parsed.data.overrideCustomSlots as readonly CustomPitchSlot[] | null | undefined,
    );
    return jsonGzipResponse(result);
  } catch (err) {
    console.error("[api/game/match/commit]", err);
    return NextResponse.json(
      { error: "Não foi possível concluir a rodada." },
      { status: 500 },
    );
  }
}

