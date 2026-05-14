/** @type {import('next').NextConfig} */
import createNextIntlPlugin from "next-intl/plugin";

// next-intl plugin: tells Next where the request-config lives so server
// components can read the active locale + messages without each page importing them.
const withNextIntl = createNextIntlPlugin("./src/i18n/request.ts");

// Stub CSP — sẽ siết chặt ở PHASE-04 (App Shell) và PHASE-18b (Security Audit).
const isDev = process.env.NODE_ENV !== "production";

const cspDirectives = [
  "default-src 'self'",
  `script-src 'self'${isDev ? " 'unsafe-eval' 'unsafe-inline'" : ""}`,
  "style-src 'self' 'unsafe-inline'",
  "img-src 'self' data: blob: https:",
  "font-src 'self' data:",
  "connect-src 'self' ws: wss: http://localhost:* https:",
  "media-src 'self' blob:",
  "object-src 'none'",
  "base-uri 'self'",
  "form-action 'self'",
  "frame-ancestors 'none'",
];

const securityHeaders = [
  { key: "Content-Security-Policy", value: cspDirectives.join("; ") },
  { key: "X-Frame-Options", value: "DENY" },
  { key: "X-Content-Type-Options", value: "nosniff" },
  { key: "Referrer-Policy", value: "strict-origin-when-cross-origin" },
  { key: "Permissions-Policy", value: "camera=(self), microphone=(self), geolocation=()" },
  { key: "Strict-Transport-Security", value: "max-age=63072000; includeSubDomains; preload" },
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
  // Loud warning at build time. In production, deploy must set this; missing
  // means /admin won't be reachable via the obscured URL (security feature).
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
  async headers() {
    return [{ source: "/:path*", headers: securityHeaders }];
  },
  async rewrites() {
    return adminRewrite;
  },
  basePath: "",
};

export default withNextIntl(nextConfig);
