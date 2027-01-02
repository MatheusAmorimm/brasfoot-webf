import { secureJsonResponse } from "@/infrastructure/security/edge-security";

export const dynamic = "force-dynamic";

export async function GET(): Promise<Response> {
  return secureJsonResponse({ ok: true }, 200);
}

