import {
  banClientIp,
  DEFAULT_BAN_DURATION_MS,
  recordEdgeSecurityEvent,
  secureJsonResponse,
} from "@/infrastructure/security/edge-security";

export const dynamic = "force-dynamic";

const DEFAULT_TARPIT_DELAY_MS = 600;

async function handleCanaryTrap(
  request: Request,
  tarpitMs: number = process.env.NODE_ENV === "test" ? 0 : DEFAULT_TARPIT_DELAY_MS,
): Promise<Response> {
  banClientIp(request, DEFAULT_BAN_DURATION_MS);

  const ua = (request.headers.get("user-agent") ?? "unknown").slice(0, 80);
  let path = request.headers.get("x-canary-original-path")?.slice(0, 80) ?? "";
  if (!path) {
    try {
      path = new URL(request.url).pathname.slice(0, 80);
    } catch {
      path = "/unknown";
    }
  }

  await recordEdgeSecurityEvent(
    request,
    "honeypot_edge_route",
    `${request.method} ${path} | ${ua}`,
  );

  if (tarpitMs > 0) {
    await new Promise((resolve) => setTimeout(resolve, tarpitMs));
  }

  return secureJsonResponse({ error: "Not Found" }, 404);
}

// Honeypot canary endpoint catching automated scanners probing decoy routes.
export async function GET(request: Request): Promise<Response> {
  return handleCanaryTrap(request);
}

export async function POST(request: Request): Promise<Response> {
  return handleCanaryTrap(request);
}

export async function PUT(request: Request): Promise<Response> {
  return handleCanaryTrap(request);
}

export async function PATCH(request: Request): Promise<Response> {
  return handleCanaryTrap(request);
}

export async function DELETE(request: Request): Promise<Response> {
  return handleCanaryTrap(request);
}

export async function HEAD(request: Request): Promise<Response> {
  return handleCanaryTrap(request);
}

