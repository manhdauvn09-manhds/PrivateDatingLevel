// POST /api/auth/dev-login
// Strictly disabled outside development. Returns 404 in production so the
// route surface looks identical to a missing handler.
import { NextResponse, type NextRequest } from "next/server";

import { BackendError, callBackend } from "@/lib/auth/backend";
import { setSessionCookies, type UserStatusValue } from "@/lib/auth/cookies";

export const runtime = "nodejs";

interface DevLoginResponse {
  access_token: string;
  refresh_token: string;
  expires_at: string;
  user_id: string;
  user_status: UserStatusValue;
  next_screen?: string;
}

function isEnabled(): boolean {
  return process.env.APP_ENV !== "production" && process.env.ENABLE_DEV_LOGIN === "true";
}

export async function POST(request: NextRequest) {
  if (!isEnabled()) {
    return NextResponse.json({ error: "not_found" }, { status: 404 });
  }

  let payload: { email?: string; user_status?: UserStatusValue };
  try {
    payload = (await request.json()) as typeof payload;
  } catch {
    return NextResponse.json({ error: "invalid_body" }, { status: 400 });
  }
  if (!payload.email) {
    return NextResponse.json({ error: "email_required" }, { status: 400 });
  }

  try {
    const data = await callBackend<DevLoginResponse>({
      path: "/api/v1/auth/dev-login",
      method: "POST",
      body: { email: payload.email, user_status: payload.user_status ?? "verified" },
    });

    const res = NextResponse.json({ ok: true, next: data.next_screen ?? "/home" });
    setSessionCookies(res, {
      accessToken: data.access_token,
      refreshToken: data.refresh_token,
      expiresAt: data.expires_at,
      status: data.user_status,
    });
    return res;
  } catch (err) {
    const status = err instanceof BackendError ? err.status : 500;
    return NextResponse.json({ error: "dev_login_failed" }, { status });
  }
}
