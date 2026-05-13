// GET /api/auth/me
// Tiny BFF passthrough so the browser can ask "am I logged in?" without
// needing the access token (which is httpOnly).
import { NextResponse, type NextRequest } from "next/server";

import { BackendError, callBackend } from "@/lib/auth/backend";
import { COOKIE_SESSION, type UserStatusValue } from "@/lib/auth/cookies";

export const runtime = "nodejs";

interface MeResponse {
  user_id: string;
  status: UserStatusValue;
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
    return NextResponse.json({
      authenticated: true,
      user_id: data.user_id,
      status: data.status,
    });
  } catch (err) {
    const status = err instanceof BackendError ? err.status : 500;
    if (status === 401) {
      return NextResponse.json({ authenticated: false }, { status: 200 });
    }
    return NextResponse.json({ error: "me_failed" }, { status });
  }
}
