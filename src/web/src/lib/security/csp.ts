// PHASE-19b — CSP builder for runtime (middleware) with per-request nonce.
// Replaces the static CSP from next.config.mjs headers in PRODUCTION so we can
// drop `'unsafe-inline'` for script-src and use strict-dynamic + nonce instead.
//
// Dev keeps `'unsafe-eval'` + `'unsafe-inline'` so HMR works.

export interface CspOptions {
  nonce: string;
  isDev: boolean;
  backendUrl?: string;
  wsUrl?: string;
}

export function buildCsp({ nonce, isDev, backendUrl, wsUrl }: CspOptions): string {
  const connectExtras = [backendUrl, wsUrl].filter(Boolean).join(" ");

  // strict-dynamic: scripts loaded by the nonce'd inline bootstrap inherit trust
  // → we don't need to list every chunk hash. Browsers that don't support
  // strict-dynamic fall back to the explicit list, hence we keep `'self'` too.
  const scriptSrc = isDev
    ? `'self' 'unsafe-eval' 'unsafe-inline'`
    : `'self' 'nonce-${nonce}' 'strict-dynamic' 'unsafe-inline'`;
  // Note: `'unsafe-inline'` is IGNORED by browsers when `'strict-dynamic'` is
  // present (per CSP3 spec), but kept for legacy fallback browsers.

  const styleSrc = `'self' 'nonce-${nonce}' 'unsafe-inline'`;
  // Same logic for styles — Tailwind/shadcn still inject some inline styles.

  const directives = [
    "default-src 'self'",
    `script-src ${scriptSrc}`,
    `style-src ${styleSrc}`,
    "img-src 'self' data: blob: https:",
    "font-src 'self' data:",
    isDev
      ? "connect-src 'self' ws: wss: http://localhost:* https:"
      : `connect-src 'self' ${connectExtras}`.trim(),
    "media-src 'self' blob:",
    "object-src 'none'",
    "base-uri 'self'",
    "form-action 'self'",
    "frame-ancestors 'none'",
    "upgrade-insecure-requests",
  ];

  return directives.join("; ");
}

/** Generate a 128-bit base64 nonce using Web Crypto (works in Edge runtime). */
export function generateNonce(): string {
  const buf = new Uint8Array(16);
  crypto.getRandomValues(buf);
  // btoa is available in Edge runtime.
  let s = "";
  for (const b of buf) s += String.fromCharCode(b);
  return btoa(s).replace(/\+/g, "-").replace(/\//g, "_").replace(/=+$/, "");
}
