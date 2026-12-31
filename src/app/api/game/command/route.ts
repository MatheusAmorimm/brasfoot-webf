import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";
import type { GameCommand } from "@/application/dtos/game-view.dto";
import { executeGameCommand } from "@/application/use-cases/execute-game-command.use-case";
import type { GameSave } from "@/domain/entities/save";
import { jsonGzipResponse } from "@/infrastructure/http/json-response";
import { readJsonBody } from "@/infrastructure/http/read-json-body";
import { resolveIsAdmin } from "@/infrastructure/repositories/profile-admin.repository";
import { createServerSupabaseClient } from "@/infrastructure/supabase/server";

export const dynamic = "force-dynamic";
export const maxDuration = 60;

const ADMIN_ONLY_COMMANDS = new Set(["edit_player", "create_custom_player"]);

const bodySchema = z.object({
  save: z.object({ id: z.string().min(1), world: z.object({}).passthrough() }).passthrough(),
  command: z.object({ type: z.string().min(1) }).passthrough(),
  unlockedEntries: z.array(z.tuple([z.string(), z.string()])).default([]),
});

export async function POST(req: NextRequest) {
  try {
    const raw: unknown = await readJsonBody(req);
    const parsed = bodySchema.safeParse(raw);
    if (!parsed.success) {
      return NextResponse.json({ error: "Comando inválido." }, { status: 400 });
    }
    const save = parsed.data.save as unknown as GameSave;
    const command = parsed.data.command as unknown as GameCommand;
    const unlockedMap = new Map(parsed.data.unlockedEntries);

    if (ADMIN_ONLY_COMMANDS.has(command.type)) {
      const client = await createServerSupabaseClient();
      if (!client) {
        return NextResponse.json(
          { error: "Ação exclusiva para contas administradoras." },
          { status: 403 },
        );
      }
      const { data: userData, error: userErr } = await client.auth.getUser();
      if (userErr || !userData.user) {
        return NextResponse.json(
          { error: "Ação exclusiva para contas administradoras." },
          { status: 403 },
        );
      }
      const isAdmin = await resolveIsAdmin(client, userData.user);
      if (!isAdmin) {
        return NextResponse.json(
          { error: "Ação exclusiva para contas administradoras." },
          { status: 403 },
        );
      }
    }

    const result = executeGameCommand(save, command, unlockedMap);
    return jsonGzipResponse(result, result.ok ? 200 : 400);
  } catch (err) {
    console.error("[api/game/command]", err);
    return NextResponse.json(
      { error: "Não foi possível processar a ação agora." },
      { status: 500 },
    );
  }
}

