import { NextResponse } from "next/server";
import { getVerifiedAuthUser } from "@/infrastructure/supabase/server";

export const dynamic = "force-dynamic";

/**
 * Returns minimal server-verified session state (validates JWT with Auth server).
 * Never returns raw access/refresh tokens to the client.
 */
export async function GET() {
  const session = await getVerifiedAuthUser();
  return NextResponse.json(
    {
      authenticated: session.authenticated,
      isAdmin: session.isAdmin,
    },
    {
      headers: {
        "Cache-Control": "no-store, max-age=0",
      },
    },
  );
}

