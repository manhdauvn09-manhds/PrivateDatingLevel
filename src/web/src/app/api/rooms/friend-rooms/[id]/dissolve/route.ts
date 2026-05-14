// POST /api/rooms/friend-rooms/[id]/dissolve — dissolve a Level-5 partnership.
// Irreversible action; backend enforces the actual partnership state machine.
import { NextResponse, type NextRequest } from "next/server";

import { BackendError, callBackend } from "@/lib/auth/backend";
import { COOKIE_SESSION } from "@/lib/auth/cookies";

import type { DissolveResponse } from "@/hooks/use-partnership";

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
    const mock: DissolveResponse = {
      status: "ok",
      dissolved_at: new Date().toISOString(),
    };
    return NextResponse.json(mock);
  }

  try {
    const data = await callBackend<DissolveResponse>({
      path: `/api/v1/friend-rooms/${encodeURIComponent(params.id)}/dissolve`,
      method: "POST",
      bearer: session,
    });
    return NextResponse.json(data);
  } catch (err) {
    if (err instanceof BackendError) {
      return NextResponse.json(
        { error: err.body?.error ?? "dissolve_failed" },
        { status: err.status },
      );
    }
    return NextResponse.json({ error: "dissolve_failed" }, { status: 500 });
  }
}
