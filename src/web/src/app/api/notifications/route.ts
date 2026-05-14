// GET /api/notifications — notification list (cursor-paginated).
import { NextResponse, type NextRequest } from "next/server";

import { BackendError, callBackend } from "@/lib/auth/backend";
import { COOKIE_SESSION } from "@/lib/auth/cookies";

import type { NotificationsResponse } from "@/hooks/use-notifications";

export const runtime = "nodejs";

const ENABLE_BACKEND = process.env.BACKEND_NOTIFICATIONS_READY === "1";

export async function GET(request: NextRequest) {
  const session = request.cookies.get(COOKIE_SESSION)?.value;
  if (!session) return NextResponse.json({ error: "no_session" }, { status: 401 });

  const cursor = request.nextUrl.searchParams.get("cursor") ?? undefined;

  if (!ENABLE_BACKEND) {
    const mock: NotificationsResponse = {
      notifications: [],
      unread_count: 0,
    };
    return NextResponse.json(mock);
  }

  const query = cursor ? `?cursor=${encodeURIComponent(cursor)}&limit=50` : "?limit=50";
  try {
    const data = await callBackend<NotificationsResponse>({
      path: `/api/v1/notifications${query}` as `/${string}`,
      method: "GET",
      bearer: session,
    });
    return NextResponse.json(data);
  } catch (err) {
    if (err instanceof BackendError) {
      return NextResponse.json(
        { error: err.body?.error ?? "notifications_fetch_failed" },
        { status: err.status },
      );
    }
    return NextResponse.json({ error: "notifications_fetch_failed" }, { status: 500 });
  }
}
