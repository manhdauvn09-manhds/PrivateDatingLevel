// GET /api/rooms/friend-requests/incoming → list of pending incoming requests.
import { NextResponse, type NextRequest } from "next/server";

import { BackendError, callBackend } from "@/lib/auth/backend";
import { COOKIE_SESSION } from "@/lib/auth/cookies";

import type { FriendRequestEntity } from "../route";

export const runtime = "nodejs";

export interface FriendRequestList {
  requests: FriendRequestEntity[];
  total: number;
}

export async function GET(request: NextRequest) {
  const session = request.cookies.get(COOKIE_SESSION)?.value;
  if (!session) return NextResponse.json({ error: "no_session" }, { status: 401 });
  try {
    const data = await callBackend<FriendRequestList>({
      path: "/api/v1/friend-requests/incoming",
      method: "GET",
      bearer: session,
    });
    return NextResponse.json(data);
  } catch (err) {
    const status = err instanceof BackendError ? err.status : 500;
    return NextResponse.json({ error: "fetch_failed" }, { status });
  }
}
