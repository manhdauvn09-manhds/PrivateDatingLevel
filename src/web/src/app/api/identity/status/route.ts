// GET /api/identity/status — BFF passthrough to identity-svc.
// Used by SCR-04/05 to render verification state without exposing the JWT.
import { NextResponse, type NextRequest } from "next/server";

import { BackendError, callBackend } from "@/lib/auth/backend";
import { COOKIE_SESSION } from "@/lib/auth/cookies";

export const runtime = "nodejs";

export interface IdentityStatusResponse {
  status: "pending" | "verified" | "failed" | "deactivated" | "suspended";
  last_verified_at: string;
  next_verification_due_at: string;
  message: string;
}

export async function GET(request: NextRequest) {
  const session = request.cookies.get(COOKIE_SESSION)?.value;
  if (!session) return NextResponse.json({ error: "no_session" }, { status: 401 });

  try {
    const data = await callBackend<IdentityStatusResponse>({
      path: "/api/v1/identity/status",
      method: "GET",
      bearer: session,
    });
    return NextResponse.json(data);
  } catch (err) {
    const status = err instanceof BackendError ? err.status : 500;
    return NextResponse.json({ error: "identity_status_failed" }, { status });
  }
}
