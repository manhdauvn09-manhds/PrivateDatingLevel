// POST /api/account/deactivate — soft-deactivate (users.status='deactivated', reversible 30 days).
import { NextResponse, type NextRequest } from "next/server";

import { BackendError, callBackend } from "@/lib/auth/backend";
import { clearAuthCookies, COOKIE_SESSION } from "@/lib/auth/cookies";

import type { DeactivateResponse } from "@/hooks/use-account";

export const runtime = "nodejs";

const ENABLE_BACKEND = process.env.BACKEND_SETTINGS_READY === "1";

export async function POST(request: NextRequest) {
  const session = request.cookies.get(COOKIE_SESSION)?.value;
  if (!session) return NextResponse.json({ error: "no_session" }, { status: 401 });

  let backendResp: DeactivateResponse;
  if (!ENABLE_BACKEND) {
    backendResp = {
      status: "ok",
      reactivate_until: new Date(Date.now() + 30 * 24 * 60 * 60 * 1000).toISOString(),
    };
  } else {
    try {
      backendResp = await callBackend<DeactivateResponse>({
        path: "/api/v1/account/deactivate",
        method: "POST",
        bearer: session,
      });
    } catch (err) {
      if (err instanceof BackendError) {
        return NextResponse.json(
          { error: err.body?.error ?? "deactivate_failed" },
          { status: err.status },
        );
      }
      return NextResponse.json({ error: "deactivate_failed" }, { status: 500 });
    }
  }

  // Wipe cookies so the next request lands in the auth-deactivated flow.
  const res = NextResponse.json(backendResp);
  clearAuthCookies(res);
  return res;
}
