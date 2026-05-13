// GET /api/rooms/friend-requests/sent → list of pending outgoing requests.
import { NextResponse, type NextRequest } from "next/server";

import { BackendError, callBackend } from "@/lib/auth/backend";
import { COOKIE_SESSION } from "@/lib/auth/cookies";

import type { FriendRequestList } from "../incoming/route";

export const runtime = "nodejs";

export async function GET(request: NextRequest) {
  const session = request.cookies.get(COOKIE_SESSION)?.value;
  if (!session) return NextResponse.json({ error: "no_session" }, { status: 401 });
  try {
    const data = await callBackend<FriendRequestList>({
      path: "/api/v1/friend-requests/sent",
      method: "GET",
      bearer: session,
    });
    return NextResponse.json(data);
  } catch (err) {
    const status = err instanceof BackendError ? err.status : 500;
    return NextResponse.json({ error: "fetch_failed" }, { status });
  }
}
