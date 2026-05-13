// POST /api/matching/suggestions/refresh — invalidate Redis cache + recompute scores.
import { NextResponse, type NextRequest } from "next/server";

import { BackendError, callBackend } from "@/lib/auth/backend";
import { COOKIE_SESSION } from "@/lib/auth/cookies";

export const runtime = "nodejs";

export async function POST(request: NextRequest) {
  const session = request.cookies.get(COOKIE_SESSION)?.value;
  if (!session) return NextResponse.json({ error: "no_session" }, { status: 401 });

  try {
    const data = await callBackend<unknown>({
      path: "/api/v1/suggestions/refresh",
      method: "POST",
      bearer: session,
    });
    return NextResponse.json(data ?? { ok: true });
  } catch (err) {
    const status = err instanceof BackendError ? err.status : 500;
    return NextResponse.json({ error: "refresh_failed" }, { status });
  }
}
