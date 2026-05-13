// POST /api/auth/refresh
// Rotates the refresh token via the backend. Called by the `ky` afterResponse
// hook on first 401 of any request.
import { NextResponse, type NextRequest } from "next/server";

import { BackendError, callBackend } from "@/lib/auth/backend";
import {
  clearAuthCookies,
  COOKIE_REFRESH,
  COOKIE_STATUS,
  setSessionCookies,
  type UserStatusValue,
} from "@/lib/auth/cookies";

export const runtime = "nodejs";

interface RefreshResponse {
  access_token: string;
  refresh_token: string;
  expires_at: string;
}

export async function POST(request: NextRequest) {
  const refreshToken = request.cookies.get(COOKIE_REFRESH)?.value;
  if (!refreshToken) {
    return NextResponse.json({ error: "no_refresh" }, { status: 401 });
  }

  try {
    const data = await callBackend<RefreshResponse>({
      path: "/api/v1/auth/refresh",
      method: "POST",
      body: { refresh_token: refreshToken },
    });

    // Status cookie is non-sensitive; preserve previous value.
    const status = (request.cookies.get(COOKIE_STATUS)?.value as UserStatusValue) ?? "verified";

    const res = NextResponse.json({ ok: true });
    setSessionCookies(res, {
      accessToken: data.access_token,
      refreshToken: data.refresh_token,
      expiresAt: data.expires_at,
      status,
    });
    return res;
  } catch (err) {
    const status = err instanceof BackendError ? err.status : 500;
    // 401 ⇒ refresh family revoked / reuse detected ⇒ wipe and force re-login.
    const res = NextResponse.json({ error: "refresh_failed" }, { status });
    clearAuthCookies(res);
    return res;
  }
}
