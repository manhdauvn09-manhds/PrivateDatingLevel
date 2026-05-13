// POST /api/auth/logout
// Best-effort backend revoke + always clears local cookies.
import { NextResponse, type NextRequest } from "next/server";

import { callBackend } from "@/lib/auth/backend";
import { clearAuthCookies, COOKIE_REFRESH } from "@/lib/auth/cookies";

export const runtime = "nodejs";

export async function POST(request: NextRequest) {
  const refreshToken = request.cookies.get(COOKIE_REFRESH)?.value;

  if (refreshToken) {
    try {
      await callBackend<unknown>({
        path: "/api/v1/auth/logout",
        method: "POST",
        body: { refresh_token: refreshToken },
      });
    } catch {
      // Network/backend errors must not block the client from logging out.
    }
  }

  const res = NextResponse.json({ ok: true });
  clearAuthCookies(res);
  return res;
}
