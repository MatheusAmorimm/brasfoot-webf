import type { NextConfig } from "next";

function extractOrigin(raw: string | undefined): string {
  if (!raw) return "";
  try {
    return new URL(raw).origin;
  } catch {
    return "";
  }
}

const supabaseOrigin = extractOrigin(process.env.NEXT_PUBLIC_SUPABASE_URL);
const assetsOrigin = extractOrigin(process.env.NEXT_PUBLIC_ASSETS_BASE_URL);

const uniqueOrigins = (items: readonly string[]): string =>
  Array.from(new Set(items.filter(Boolean))).join(" ");

const imgSrc = uniqueOrigins(["'self'", "data:", "blob:", "https://*.supabase.co", assetsOrigin]);
const mediaSrc = uniqueOrigins(["'self'", "data:", "blob:", "https://*.supabase.co", assetsOrigin]);
const connectSrc = uniqueOrigins([
  "'self'",
  "https://*.supabase.co",
  "wss://*.supabase.co",
  supabaseOrigin,
  assetsOrigin,
]);

const cspDirectives = [
  "default-src 'self'",
  "script-src 'self' 'unsafe-inline' 'unsafe-eval'",
  "style-src 'self' 'unsafe-inline'",
  `img-src ${imgSrc}`,
  `media-src ${mediaSrc}`,
  "font-src 'self' data:",
  "manifest-src 'self'",
  "worker-src 'self'",
  `connect-src ${connectSrc}`,
  "frame-ancestors 'none'",
  "base-uri 'self'",
  "form-action 'self'",
  "object-src 'none'",
];
if (process.env.NODE_ENV === "production") {
  cspDirectives.push("upgrade-insecure-requests");
}
const cspHeader = cspDirectives.join("; ");

const nextConfig: NextConfig = {
  reactStrictMode: true,
  poweredByHeader: false,
  productionBrowserSourceMaps: false,
  compiler: {
    removeConsole:
      process.env.NODE_ENV === "production" ? { exclude: ["error", "warn"] } : false,
  },
  images: {
    unoptimized: true,
  },
  turbopack: {},
  webpack(config, { dev }) {
    if (!dev) {
      config.cache = false;
    }
    return config;
  },
  async headers() {
    return [
      {
        source: "/(.*)",
        headers: [
          {
            key: "Strict-Transport-Security",
            value: "max-age=63072000; includeSubDomains; preload",
          },
          { key: "X-Frame-Options", value: "DENY" },
          { key: "X-Content-Type-Options", value: "nosniff" },
          {
            key: "Referrer-Policy",
            value: "strict-origin-when-cross-origin",
          },
          {
            key: "Permissions-Policy",
            value: "camera=(), microphone=(), geolocation=(), interest-cohort=()",
          },
          { key: "Cross-Origin-Opener-Policy", value: "same-origin" },
          { key: "Cross-Origin-Resource-Policy", value: "same-origin" },
          { key: "Content-Security-Policy", value: cspHeader },
        ],
      },
    ];
  },
};

export default nextConfig;
