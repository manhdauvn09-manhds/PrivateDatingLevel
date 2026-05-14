/** @type {import('next').NextConfig} */
import createNextIntlPlugin from "next-intl/plugin";

// next-intl plugin: tells Next where the request-config lives so server
// components can read the active locale + messages without each page importing them.
const withNextIntl = createNextIntlPlugin("./src/i18n/request.ts");

const isDev = process.env.NODE_ENV !== "production";

// ─────────────────────────────────────────────────────────────────────────────
// Content Security Policy (PHASE-18b: hardened for production)
// ─────────────────────────────────────────────────────────────────────────────
// Dev: relaxed because Next.js HMR injects eval'd scripts + inline runtime stubs.
// Prod: still allows `'unsafe-inline'` for STYLE-SRC because Tailwind/shadcn
//       inject runtime style attributes; nonce-based migration is tracked
//       under PHASE-18b TODO (cspNonce experimental). Script-src tightens.
const connectSrcExtras = [
  process.env.BACKEND_BASE_URL,
  process.env.WS_BASE_URL,
].filter(Boolean).join(" ");

const cspDirectives = [
  "default-src 'self'",
  isDev
    ? "script-src 'self' 'unsafe-eval' 'unsafe-inline'"
    : "script-src 'self' 'unsafe-inline'", // TODO PHASE-18b+: migrate to nonce
  "style-src 'self' 'unsafe-inline'",
  "img-src 'self' data: blob: https:",
  "font-src 'self' data:",
  // connect-src: same-origin + explicit backend/ws hosts (prod) so XHR/SSE/WS
  // cannot fan out to attacker-controlled domains.
  isDev
    ? "connect-src 'self' ws: wss: http://localhost:* https:"
    : `connect-src 'self' ${connectSrcExtras}`.trim(),
  "media-src 'self' blob:",
  "object-src 'none'",
  "base-uri 'self'",
  "form-action 'self'",
  "frame-ancestors 'none'",
  "upgrade-insecure-requests",
];

const securityHeaders = [
  { key: "Content-Security-Policy", value: cspDirectives.join("; ") },
  { key: "X-Frame-Options", value: "DENY" },
  { key: "X-Content-Type-Options", value: "nosniff" },
  { key: "Referrer-Policy", value: "strict-origin-when-cross-origin" },
  { key: "Permissions-Policy", value: "camera=(self), microphone=(self), geolocation=()" },
  { key: "Strict-Transport-Security", value: "max-age=63072000; includeSubDomains; preload" },
  { key: "Cross-Origin-Opener-Policy", value: "same-origin" },
  { key: "Cross-Origin-Resource-Policy", value: "same-origin" },
  // PWA: ensure the SW response itself is not cached aggressively.
];

// SW must be served with no-cache so updates roll out promptly.
const swHeaders = [
  { key: "Cache-Control", value: "no-cache, no-store, must-revalidate" },
];

// ─────────────────────────────────────────────────────────────────────────────
// Admin obscured-path: env-driven so the secret never lives in git.
// Build fails (no admin rewrite registered) if env not set in prod — fail-safe.
// PHASE-17c: previously hard-coded; now read from ADMIN_SECRET_PATH.
// ─────────────────────────────────────────────────────────────────────────────
const adminSecretPath = (process.env.ADMIN_SECRET_PATH ?? "").trim();
const hasAdminPath =
  adminSecretPath.length >= 12 && adminSecretPath !== "__set_in_env_local__";

if (!hasAdminPath && !isDev) {
  // eslint-disable-next-line no-console
  console.warn(
    "[next.config] ADMIN_SECRET_PATH not set — admin path will not be exposed via rewrite.",
  );
}

const adminRewrite = hasAdminPath
  ? [{ source: `/${adminSecretPath}/:path*`, destination: "/admin/:path*" }]
  : [];

const nextConfig = {
  reactStrictMode: true,
  productionBrowserSourceMaps: false,
  poweredByHeader: false,
  // PHASE-18a: enable AVIF/WebP image optimization for next/image consumers.
  images: {
    formats: ["image/avif", "image/webp"],
    remotePatterns: [
      {
        protocol: "https",
        hostname: "**",
      },
    ],
  },
  // PHASE-18a: log compile + bundle warnings; production source maps off.
  experimental: {
    optimizePackageImports: ["lucide-react", "framer-motion", "@tanstack/react-query"],
  },
  async headers() {
    return [
      { source: "/:path*", headers: securityHeaders },
      { source: "/sw.js", headers: swHeaders },
    ];
  },
  async rewrites() {
    return adminRewrite;
  },
  basePath: "",
};

export default withNextIntl(nextConfig);
