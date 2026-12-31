import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";
import { parseSaveBackup } from "@/domain/services/save-backup";

import { readJsonBody } from "@/infrastructure/http/read-json-body";
import { jsonGzipResponse } from "@/infrastructure/http/json-response";

export const dynamic = "force-dynamic";

const bodySchema = z.object({
  rawJson: z.string().min(2),
});

export async function POST(req: NextRequest) {
  try {
    const raw: unknown = await readJsonBody(req);
    const parsed = bodySchema.safeParse(raw);
    if (!parsed.success) {
      return NextResponse.json({ error: "Backup inválido." }, { status: 400 });
    }
    const result = parseSaveBackup(parsed.data.rawJson);
    if (!result.ok) {
      return NextResponse.json({ error: result.error }, { status: 400 });
    }
    return jsonGzipResponse({ save: result.save });
  } catch {
    return NextResponse.json(
      { error: "Não foi possível ler o arquivo de backup." },
      { status: 400 },
    );
  }
}

