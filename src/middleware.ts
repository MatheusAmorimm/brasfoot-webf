import { NextRequest, NextResponse } from "next/server";
import { createServerClient } from "@supabase/ssr";
import {
  assertSafeOrigin,
  banClientIp,
  getClientIp,
  isClientIpBanned,
  isDecoyScannerPath,
} from "@/infrastructure/security/edge-security";
import { checkRateLimit } from "@/infrastructure/security/rate-limiter";
import { toSessionCookieOptions } from "@/infrastructure/supabase/server";

const MUTATING_METHODS = new Set(["POST", "PUT", "PATCH", "DELETE"]);

function applySecurityHeaders(res: NextResponse, isApi: boolean): NextResponse {
  res.headers.set("X-Content-Type-Options", "nosniff");
  res.headers.set("X-Frame-Options", "DENY");
  res.headers.set("Referrer-Policy", isApi ? "no-referrer" : "strict-origin-when-cross-origin");
  res.headers.set("Cross-Origin-Resource-Policy", "same-origin");
  if (isApi && !res.headers.get("Cache-Control")) {
    res.headers.set("Cache-Control", "no-store");
  }
  return res;
}

export async function middleware(req: NextRequest) {
  const { pathname } = req.nextUrl;
  const isApi = pathname.startsWith("/api/");

  // 0. Honeypot decoy routes catching automated vulnerability scanners
  if (isDecoyScannerPath(pathname) && pathname !== "/api/canary") {
    banClientIp(req);
    const canaryUrl = req.nextUrl.clone();
    canaryUrl.pathname = "/api/canary";
    const requestHeaders = new Headers(req.headers);
    requestHeaders.set("x-canary-original-path", pathname);
    return applySecurityHeaders(
      NextResponse.rewrite(canaryUrl, { request: { headers: requestHeaders } }),
      true,
    );
  }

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
    return applySecurityHeaders(new NextResponse(null, { status: 404 }), isApi);
  }

  if (isApi && pathname !== "/api/canary" && pathname !== "/api/health") {
    // 1. Block temporarily banned scanner / honeypot IPs
    if (isClientIpBanned(req)) {
      return applySecurityHeaders(
        NextResponse.json({ error: "Acesso bloqueado." }, { status: 403 }),
        true,
      );
    }

    // 2. Strict CSRF / exact-host Origin check on mutating API endpoints
    if (MUTATING_METHODS.has(req.method) && !assertSafeOrigin(req, { requireOrigin: true })) {
      return applySecurityHeaders(
        NextResponse.json({ error: "Origem não autorizada." }, { status: 403 }),
        true,
      );
    }

    // 3. Per-IP sliding-window rate limiting
    const isAccount = pathname.startsWith("/api/account/");
    const isAuth = pathname.startsWith("/api/auth/");
    const isBootstrap = pathname.startsWith("/api/saves/bootstrap");
    const limit = isAccount ? 5 : isAuth ? 15 : isBootstrap ? 20 : 180;
    const ip = getClientIp(req);
    const group = isAccount ? "account" : isAuth ? "auth" : isBootstrap ? "bootstrap" : "game";
    const rl = checkRateLimit(`${ip}:${group}`, limit, 60_000);
    if (!rl.allowed) {
      return applySecurityHeaders(
        NextResponse.json(
          { error: "Muitas tentativas. Aguarde um instante e tente novamente." },
          {
            status: 429,
            headers: { "Retry-After": String(rl.retryAfterSeconds) },
          },
        ),
        true,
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
    return applySecurityHeaders(redirectRes, false);
  }

  return applySecurityHeaders(res, isApi);
}

export const config = {
  matcher: [
    "/((?!_next/static|_next/image|favicon.ico|assets/|audio/|sw.js|manifest.webmanifest|icon.svg).*)",
  ],
};
