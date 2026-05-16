// GET /api/auth/callback?code=...&state=...
// Browser hits this after the SSO redirect. We exchange the code via the
// backend then materialise the session cookies.
import { NextResponse, type NextRequest } from "next/server";

import { BackendError, callBackend } from "@/lib/auth/backend";
import {
  clearAuthCookies,
  COOKIE_OIDC_STATE,
  COOKIE_PKCE,
  setSessionCookies,
  type UserStatusValue,
} from "@/lib/auth/cookies";

export const runtime = "nodejs";

/**
 * Resolve the absolute base URL for redirect Locations.
 *
 * Next.js's `publicBase(request)` is built from the bound listener address when no
 * trusted proxy header is honored — under our nginx-in-Docker layout that
 * yields `http://0.0.0.0:3000/...` which is unusable in the browser. We
 * prefer `NEXT_PUBLIC_BACKEND_ORIGIN` (set in .env.prod to the canonical
 * public URL) and only fall back to publicBase(request) for local dev where the
 * env var may be absent.
 */
function publicBase(request: NextRequest): string {
  return process.env.NEXT_PUBLIC_BACKEND_ORIGIN ?? request.url;
}

interface ExchangeResponse {
  access_token: string;
  refresh_token: string;
  expires_at: string;
  user_id: string;
  user_status: UserStatusValue;
  next_screen?: string;
}

function safeNext(state: string | null): string {
  if (!state) return "/home";
  const dotIdx = state.indexOf(".");
  if (dotIdx === -1) return "/home";
  try {
    const candidate = decodeURIComponent(state.slice(dotIdx + 1));
    return candidate.startsWith("/") && !candidate.startsWith("//") ? candidate : "/home";
  } catch {
    return "/home";
  }
}

export async function GET(request: NextRequest) {
  const code = request.nextUrl.searchParams.get("code");
  const state = request.nextUrl.searchParams.get("state");
  const verifier = request.cookies.get(COOKIE_PKCE)?.value;
  const expectedState = request.cookies.get(COOKIE_OIDC_STATE)?.value;

  if (!code || !verifier) {
    return NextResponse.redirect(new URL("/sign-in?error=missing_code", publicBase(request)));
  }
  // State mismatch ⇒ likely CSRF; refuse.
  const stateBase = state?.split(".")[0];
  if (!expectedState || stateBase !== expectedState) {
    return NextResponse.redirect(new URL("/sign-in?error=state_mismatch", publicBase(request)));
  }

  try {
    const data = await callBackend<ExchangeResponse>({
      path: "/api/v1/auth/oidc/exchange",
      method: "POST",
      body: {
        auth_code: code,
        code_verifier: verifier,
        redirect_uri: process.env.OIDC_REDIRECT_URI,
      },
    });

    const next = data.next_screen ?? safeNext(state);
    const res = NextResponse.redirect(new URL(next, publicBase(request)));
    setSessionCookies(res, {
      accessToken: data.access_token,
      refreshToken: data.refresh_token,
      expiresAt: data.expires_at,
      status: data.user_status,
    });
    // PKCE cookies have served their purpose.
    res.cookies.delete(COOKIE_PKCE);
    res.cookies.delete(COOKIE_OIDC_STATE);
    return res;
  } catch (err) {
    const status = err instanceof BackendError ? err.status : 500;
    const reason = status === 401 ? "invalid_code" : "exchange_failed";
    const res = NextResponse.redirect(new URL(`/sign-in?error=${reason}`, publicBase(request)));
    clearAuthCookies(res);
    return res;
  }
}
