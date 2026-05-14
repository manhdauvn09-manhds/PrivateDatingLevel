// GET /api/auth/me
// Tiny BFF passthrough so the browser can ask "am I logged in?" without
// needing the access token (which is httpOnly).
import { NextResponse, type NextRequest } from "next/server";

import { BackendError, callBackend } from "@/lib/auth/backend";
import {
  COOKIE_ADMIN,
  COOKIE_SECURE,
  COOKIE_SESSION,
  type UserStatusValue,
} from "@/lib/auth/cookies";

export const runtime = "nodejs";

interface MeResponse {
  user_id: string;
  status: UserStatusValue;
  is_admin?: boolean;
}

export async function GET(request: NextRequest) {
  const session = request.cookies.get(COOKIE_SESSION)?.value;
  if (!session) {
    return NextResponse.json({ authenticated: false }, { status: 200 });
  }

  try {
    const data = await callBackend<MeResponse>({
      path: "/api/v1/auth/me",
      method: "GET",
      bearer: session,
    });
    const res = NextResponse.json({
      authenticated: true,
      user_id: data.user_id,
      status: data.status,
      is_admin: Boolean(data.is_admin),
    });
    // Sync pld_admin cookie so middleware can fast-check /admin/* without
    // re-asking BE on every navigation. Not httpOnly so middleware reads it.
    res.cookies.set({
      name: COOKIE_ADMIN,
      value: data.is_admin ? "1" : "0",
      httpOnly: false,
      secure: COOKIE_SECURE,
      sameSite: "lax",
      path: "/",
      maxAge: 30 * 24 * 60 * 60,
    });
    return res;
  } catch (err) {
    const status = err instanceof BackendError ? err.status : 500;
    if (status === 401) {
      return NextResponse.json({ authenticated: false }, { status: 200 });
    }
    return NextResponse.json({ error: "me_failed" }, { status });
  }
}
