import { NextRequest, NextResponse } from "next/server";
import { createServerClient } from "@supabase/ssr";
import { checkRateLimit } from "@/infrastructure/security/rate-limiter";
import { toSessionCookieOptions } from "@/infrastructure/supabase/server";

const MUTATING_METHODS = new Set(["POST", "PUT", "PATCH", "DELETE"]);

function getClientIp(req: NextRequest): string {
  const fwd = req.headers.get("x-forwarded-for");
  if (fwd) return fwd.split(",")[0]?.trim() || "unknown";
  return req.headers.get("x-real-ip")?.trim() || "local";
}

function isSameOriginRequest(req: NextRequest): boolean {
  const secFetchSite = req.headers.get("sec-fetch-site")?.toLowerCase();
  if (secFetchSite === "cross-site") return false;
  const origin = req.headers.get("origin");
  if (!origin) return true; // non-browser / same-origin CLI requests without Origin
  const host = req.headers.get("host");
  if (!host) return false;
  try {
    return new URL(origin).host === host;
  } catch {
    return false;
  }
}

function applySecurityHeaders(res: NextResponse): NextResponse {
  res.headers.set("X-Content-Type-Options", "nosniff");
  res.headers.set("X-Frame-Options", "DENY");
  res.headers.set("Referrer-Policy", "strict-origin-when-cross-origin");
  res.headers.set("Cross-Origin-Resource-Policy", "same-origin");
  return res;
}

export async function middleware(req: NextRequest) {
  const { pathname } = req.nextUrl;

  const isQaRoute =
    pathname === "/qa-lab" ||
    pathname.startsWith("/qa-lab/") ||
    pathname.startsWith("/api/qa/");
  if (
    isQaRoute &&
    (process.env.NODE_ENV !== "development" ||
      Boolean(process.env.VERCEL) ||
      Boolean(process.env.VERCEL_ENV))
  ) {
    return applySecurityHeaders(new NextResponse(null, { status: 404 }));
  }

  if (pathname.startsWith("/api/")) {
    // 1. CSRF / Same-Origin check on mutating API endpoints
    if (MUTATING_METHODS.has(req.method) && !isSameOriginRequest(req)) {
      return NextResponse.json(
        { error: "Origem não autorizada." },
        { status: 403 },
      );
    }

    // 2. Per-IP sliding-window rate limiting
    const isAuth = pathname.startsWith("/api/auth/");
    const isBootstrap = pathname.startsWith("/api/saves/bootstrap");
    const limit = isAuth ? 15 : isBootstrap ? 20 : 180;
    const ip = getClientIp(req);
    const group = isAuth ? "auth" : isBootstrap ? "bootstrap" : "game";
    const rl = checkRateLimit(`${ip}:${group}`, limit, 60_000);
    if (!rl.allowed) {
      return NextResponse.json(
        { error: "Muitas tentativas. Aguarde um instante e tente novamente." },
        {
          status: 429,
          headers: { "Retry-After": String(rl.retryAfterSeconds) },
        },
      );
    }
  }

  let res = NextResponse.next({ request: req });

  // 3. Only hit Supabase Auth in middleware during PKCE email/recovery ?code= callbacks
  const code = !pathname.startsWith("/api/") ? req.nextUrl.searchParams.get("code") : null;
  const url = process.env.NEXT_PUBLIC_SUPABASE_URL;
  const key = process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY;

  if (code && url && key) {
    const supabase = createServerClient(url, key, {
      cookies: {
        getAll() {
          return req.cookies.getAll();
        },
        setAll(cookiesToSet) {
          for (const { name, value } of cookiesToSet) {
            req.cookies.set(name, value);
          }
          res = NextResponse.next({ request: req });
          for (const { name, value, options } of cookiesToSet) {
            res.cookies.set(name, value, toSessionCookieOptions(options));
          }
        },
      },
    });
    await supabase.auth.exchangeCodeForSession(code).catch(() => null);
    const cleanUrl = req.nextUrl.clone();
    cleanUrl.searchParams.delete("code");
    if (pathname === "/auth/reset-password") {
      cleanUrl.searchParams.set("recovery_verified", "1");
    } else {
      cleanUrl.searchParams.set("auth_verified", "1");
    }
    const redirectRes = NextResponse.redirect(cleanUrl);
    for (const cookie of res.cookies.getAll()) {
      redirectRes.cookies.set(cookie);
    }
    return applySecurityHeaders(redirectRes);
  }

  return applySecurityHeaders(res);
}

export const config = {
  matcher: [
    "/((?!_next/static|_next/image|favicon.ico|assets/|audio/|sw.js|manifest.webmanifest|icon.svg).*)",
  ],
};
