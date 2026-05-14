// PUT /api/notifications/[id]/read — mark single notification as read.
import { NextResponse, type NextRequest } from "next/server";

import { BackendError, callBackend } from "@/lib/auth/backend";
import { COOKIE_SESSION } from "@/lib/auth/cookies";

export const runtime = "nodejs";

const ENABLE_BACKEND = process.env.BACKEND_NOTIFICATIONS_READY === "1";
const NOTIF_ID_RE = /^[A-Za-z0-9_-]{6,64}$/;

export async function PUT(
  request: NextRequest,
  { params }: { params: { id: string } },
) {
  const session = request.cookies.get(COOKIE_SESSION)?.value;
  if (!session) return NextResponse.json({ error: "no_session" }, { status: 401 });
  if (!NOTIF_ID_RE.test(params.id)) {
    return NextResponse.json({ error: "invalid_notification_id" }, { status: 400 });
  }

  if (!ENABLE_BACKEND) {
    return NextResponse.json({ status: "ok" });
  }

  try {
    const data = await callBackend<{ status: "ok" }>({
      path: `/api/v1/notifications/${encodeURIComponent(params.id)}/read`,
      method: "PUT",
      bearer: session,
    });
    return NextResponse.json(data);
  } catch (err) {
    if (err instanceof BackendError) {
      return NextResponse.json(
        { error: err.body?.error ?? "mark_read_failed" },
        { status: err.status },
      );
    }
    return NextResponse.json({ error: "mark_read_failed" }, { status: 500 });
  }
}
