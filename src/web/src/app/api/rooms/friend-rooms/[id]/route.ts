// GET /api/rooms/friend-rooms/[id] — single room detail.
import { NextResponse, type NextRequest } from "next/server";

import { BackendError, callBackend } from "@/lib/auth/backend";
import { COOKIE_SESSION } from "@/lib/auth/cookies";

import type { FriendRoomEntity } from "../route";

export const runtime = "nodejs";

const ROOM_ID_RE = /^[A-Za-z0-9_-]{6,64}$/;

export async function GET(
  request: NextRequest,
  { params }: { params: { id: string } },
) {
  const session = request.cookies.get(COOKIE_SESSION)?.value;
  if (!session) return NextResponse.json({ error: "no_session" }, { status: 401 });
  if (!ROOM_ID_RE.test(params.id)) {
    return NextResponse.json({ error: "invalid_room_id" }, { status: 400 });
  }
  try {
    const data = await callBackend<FriendRoomEntity>({
      path: `/api/v1/friend-rooms/${encodeURIComponent(params.id)}`,
      method: "GET",
      bearer: session,
    });
    return NextResponse.json(data);
  } catch (err) {
    if (err instanceof BackendError) {
      return NextResponse.json(
        { error: err.body?.error ?? "room_fetch_failed" },
        { status: err.status },
      );
    }
    return NextResponse.json({ error: "room_fetch_failed" }, { status: 500 });
  }
}

// DELETE /api/rooms/friend-rooms/[id] — close room (vote-stop / leave).
export async function DELETE(
  request: NextRequest,
  { params }: { params: { id: string } },
) {
  const session = request.cookies.get(COOKIE_SESSION)?.value;
  if (!session) return NextResponse.json({ error: "no_session" }, { status: 401 });
  if (!ROOM_ID_RE.test(params.id)) {
    return NextResponse.json({ error: "invalid_room_id" }, { status: 400 });
  }
  try {
    const data = await callBackend<{ status: string }>({
      path: `/api/v1/friend-rooms/${encodeURIComponent(params.id)}`,
      method: "DELETE",
      bearer: session,
    });
    return NextResponse.json(data);
  } catch (err) {
    if (err instanceof BackendError) {
      return NextResponse.json(
        { error: err.body?.error ?? "room_close_failed", message: err.body?.message },
        { status: err.status },
      );
    }
    return NextResponse.json({ error: "room_close_failed" }, { status: 500 });
  }
}
