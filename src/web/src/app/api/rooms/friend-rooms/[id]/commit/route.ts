// POST /api/rooms/friend-rooms/[id]/commit — request mutual commit at Level 5.
// When both parties POST, backend creates partnership and auto-closes other friend_rooms.
// Server is the source of truth for "both committed" — FE never decides locally.
import { NextResponse, type NextRequest } from "next/server";

import { BackendError, callBackend } from "@/lib/auth/backend";
import { COOKIE_SESSION } from "@/lib/auth/cookies";

import type { CommitResponse } from "@/hooks/use-partnership";

export const runtime = "nodejs";

const ROOM_ID_RE = /^[A-Za-z0-9_-]{6,64}$/;
const ENABLE_BACKEND = process.env.BACKEND_PARTNERSHIP_READY === "1";

export async function POST(
  request: NextRequest,
  { params }: { params: { id: string } },
) {
  const session = request.cookies.get(COOKIE_SESSION)?.value;
  if (!session) return NextResponse.json({ error: "no_session" }, { status: 401 });
  if (!ROOM_ID_RE.test(params.id)) {
    return NextResponse.json({ error: "invalid_room_id" }, { status: 400 });
  }

  if (!ENABLE_BACKEND) {
    // FE-only mock: partnership not yet created (awaiting partner).
    const mock: CommitResponse = {
      status: "ok",
      partnership_created: false,
    };
    return NextResponse.json(mock);
  }

  try {
    const data = await callBackend<CommitResponse>({
      path: `/api/v1/friend-rooms/${encodeURIComponent(params.id)}/commit`,
      method: "POST",
      bearer: session,
    });
    return NextResponse.json(data);
  } catch (err) {
    if (err instanceof BackendError) {
      return NextResponse.json(
        { error: err.body?.error ?? "commit_failed" },
        { status: err.status },
      );
    }
    return NextResponse.json({ error: "commit_failed" }, { status: 500 });
  }
}
