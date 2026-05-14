// Middleware: auth gating (PHASE-06/17) + per-request CSP nonce (PHASE-19b).
// Runs in Edge runtime; keep imports tree-shakeable.
import { NextResponse, type NextRequest } from "next/server";

import {
  COOKIE_ADMIN,
  COOKIE_SESSION,
  COOKIE_STATUS,
  type UserStatusValue,
} from "@/lib/auth/cookies";
import { decideRedirect, type UserStatus } from "@/lib/auth/decide-redirect";
import { buildCsp, generateNonce } from "@/lib/security/csp";

const isDev = process.env.NODE_ENV !== "production";
const BACKEND = process.env.BACKEND_BASE_URL;
const WS = process.env.WS_BASE_URL;

export function middleware(request: NextRequest) {
  const { pathname, search } = request.nextUrl;

  const session = request.cookies.get(COOKIE_SESSION)?.value;
  const statusRaw = request.cookies.get(COOKIE_STATUS)?.value as
    | UserStatusValue
    | undefined;
  const adminFlag = request.cookies.get(COOKIE_ADMIN)?.value === "1";

  const status: UserStatus | null = statusRaw ?? null;
  const target = decideRedirect({
    pathname,
    hasSession: Boolean(session),
    status,
    isAdmin: adminFlag,
  });

  if (target && target !== pathname) {
    const url = request.nextUrl.clone();
    url.pathname = target;
    url.search = "";
    if (target === "/sign-in" && pathname !== "/sign-in") {
      url.searchParams.set("next", pathname + search);
    }
    return NextResponse.redirect(url);
  }

  // PHASE-19b: per-request nonce passed to RootLayout via a request header.
  // Next.js auto-applies the nonce to its own runtime scripts since 14.1.
  const nonce = generateNonce();
  const csp = buildCsp({ nonce, isDev, backendUrl: BACKEND, wsUrl: WS });

  const requestHeaders = new Headers(request.headers);
  requestHeaders.set("x-nonce", nonce);
  // Pass CSP to downstream so RootLayout can echo it back via meta if needed.
  requestHeaders.set("content-security-policy", csp);

  const res = NextResponse.next({ request: { headers: requestHeaders } });
  res.headers.set("Content-Security-Policy", csp);
  return res;
}

export const config = {
  // Skip Next.js internals + static assets + SW + manifest.
  matcher: [
    "/((?!_next/static|_next/image|favicon.ico|sw.js|manifest.json|icons/|fonts/).*)",
  ],
};
