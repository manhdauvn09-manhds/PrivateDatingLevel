// PUT /api/rooms/friend-requests/[id]/accept → creates a friend room (level 1).
import { NextResponse, type NextRequest } from "next/server";

import { BackendError, callBackend } from "@/lib/auth/backend";
import { COOKIE_SESSION } from "@/lib/auth/cookies";

export const runtime = "nodejs";

const ID_RE = /^[A-Za-z0-9_-]{6,64}$/;

export async function PUT(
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
      path: `/api/v1/friend-requests/${encodeURIComponent(params.id)}/accept`,
      method: "PUT",
      bearer: session,
    });
    return NextResponse.json(data);
  } catch (err) {
    if (err instanceof BackendError) {
      return NextResponse.json(
        { error: err.body?.error ?? "accept_failed", message: err.body?.message },
        { status: err.status },
      );
    }
    return NextResponse.json({ error: "accept_failed" }, { status: 500 });
  }
}
