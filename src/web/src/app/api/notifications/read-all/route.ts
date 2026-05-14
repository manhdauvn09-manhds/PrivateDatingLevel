// PUT /api/notifications/read-all — mark all unread as read in one shot.
import { NextResponse, type NextRequest } from "next/server";

import { BackendError, callBackend } from "@/lib/auth/backend";
import { COOKIE_SESSION } from "@/lib/auth/cookies";

export const runtime = "nodejs";

const ENABLE_BACKEND = process.env.BACKEND_NOTIFICATIONS_READY === "1";

export async function PUT(request: NextRequest) {
  const session = request.cookies.get(COOKIE_SESSION)?.value;
  if (!session) return NextResponse.json({ error: "no_session" }, { status: 401 });

  if (!ENABLE_BACKEND) {
    return NextResponse.json({ status: "ok", marked: 0 });
  }

  try {
    const data = await callBackend<{ status: "ok"; marked: number }>({
      path: "/api/v1/notifications/read-all",
      method: "PUT",
      bearer: session,
    });
    return NextResponse.json(data);
  } catch (err) {
    if (err instanceof BackendError) {
      return NextResponse.json(
        { error: err.body?.error ?? "mark_all_failed" },
        { status: err.status },
      );
    }
    return NextResponse.json({ error: "mark_all_failed" }, { status: 500 });
  }
}
