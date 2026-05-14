/** @type {import('next').NextConfig} */
import createNextIntlPlugin from "next-intl/plugin";

const withNextIntl = createNextIntlPlugin("./src/i18n/request.ts");

const isDev = process.env.NODE_ENV !== "production";

// ─────────────────────────────────────────────────────────────────────────────
// Security headers — STATIC subset only.
// PHASE-19b moves the dynamic CSP (nonce per-request) into middleware.ts.
// Keep here only headers that don't depend on per-request state.
// ─────────────────────────────────────────────────────────────────────────────
const staticSecurityHeaders = [
  { key: "X-Frame-Options", value: "DENY" },
  { key: "X-Content-Type-Options", value: "nosniff" },
  { key: "Referrer-Policy", value: "strict-origin-when-cross-origin" },
  { key: "Permissions-Policy", value: "camera=(self), microphone=(self), geolocation=()" },
  { key: "Strict-Transport-Security", value: "max-age=63072000; includeSubDomains; preload" },
  { key: "Cross-Origin-Opener-Policy", value: "same-origin" },
  { key: "Cross-Origin-Resource-Policy", value: "same-origin" },
];

const swHeaders = [
  { key: "Cache-Control", value: "no-cache, no-store, must-revalidate" },
];

// ─────────────────────────────────────────────────────────────────────────────
// Admin obscured-path: env-driven so the secret never lives in git.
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
  images: {
    formats: ["image/avif", "image/webp"],
    remotePatterns: [{ protocol: "https", hostname: "**" }],
  },
  experimental: {
    optimizePackageImports: ["lucide-react", "framer-motion", "@tanstack/react-query"],
  },
  async headers() {
    return [
      { source: "/:path*", headers: staticSecurityHeaders },
      { source: "/sw.js", headers: swHeaders },
    ];
  },
  async rewrites() {
    return adminRewrite;
  },
  basePath: "",
};

export default withNextIntl(nextConfig);
