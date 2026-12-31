import { NextRequest, NextResponse } from "next/server";
import {
  honeypotPayloadSchema,
  safeEmailSchema,
  validateHoneypot,
} from "@/domain/services/input-security";

export const dynamic = "force-dynamic";

const preflightSchema = honeypotPayloadSchema.extend({
  email: safeEmailSchema,
});

export async function POST(req: NextRequest) {
  try {
    const raw: unknown = await req.json();
    const parsed = preflightSchema.safeParse(raw);
    if (!parsed.success) {
      return NextResponse.json(
        { error: "Verifique os dados informados e tente novamente." },
        { status: 400 },
      );
    }

    const hp = validateHoneypot(parsed.data.trap, 0, parsed.data.elapsedMs, 800);
    if (!hp.ok) {
      return NextResponse.json(
        { error: "Não foi possível validar sua solicitação." },
        { status: 400 },
      );
    }

    return NextResponse.json({ ok: true });
  } catch {
    return NextResponse.json(
      { error: "Solicitação inválida." },
      { status: 400 },
    );
  }
}

