// DELETE /api/rooms/friend-requests/[id] → cancel a sent request.
import { NextResponse, type NextRequest } from "next/server";

import { BackendError, callBackend } from "@/lib/auth/backend";
import { COOKIE_SESSION } from "@/lib/auth/cookies";

export const runtime = "nodejs";

const ID_RE = /^[A-Za-z0-9_-]{6,64}$/;

export async function DELETE(
  request: NextRequest,
  { params }: { params: { id: string } },
) {
  const session = request.cookies.get(COOKIE_SESSION)?.value;
  if (!session) return NextResponse.json({ error: "no_session" }, { status: 401 });
  if (!ID_RE.test(params.id)) {
    return NextResponse.json({ error: "invalid_id" }, { status: 400 });
  }
  try {
    const data = await callBackend<unknown>({
      path: `/api/v1/friend-requests/${encodeURIComponent(params.id)}`,
      method: "DELETE",
      bearer: session,
    });
    return NextResponse.json(data ?? { status: "cancelled" });
  } catch (err) {
    if (err instanceof BackendError) {
      return NextResponse.json(
        { error: err.body?.error ?? "cancel_failed" },
        { status: err.status },
      );
    }
    return NextResponse.json({ error: "cancel_failed" }, { status: 500 });
  }
}
