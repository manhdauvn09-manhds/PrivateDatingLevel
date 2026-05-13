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

// FE: PrivateDatingLevelUp.allin1site.com
// Admin: admin.privatedatinglevelup.allin1site.com/Mabimat-2e7f1c8b7a4d4e3f9c1b6a2e5d8f7c3a/
const nextConfig = {
  reactStrictMode: true,
  productionBrowserSourceMaps: false,
  poweredByHeader: false,
  async headers() {
    return [{ source: "/:path*", headers: securityHeaders }];
  },
  async rewrites() {
    return [
      {
        source: "/Mabimat-2e7f1c8b7a4d4e3f9c1b6a2e5d8f7c3a/:path*",
        destination: "/admin/:path*",
      },
    ];
  },
  basePath: '',
};

export default withNextIntl(nextConfig);
