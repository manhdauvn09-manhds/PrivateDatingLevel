// GET /api/rooms/friend-rooms/[id]/partnership — partnership status for a room.
// Auth-gated via httpOnly session cookie. Backend room-svc endpoint not yet wired —
// when it ships, the mock branch will be removed; flow + shape are stable contracts.
import { NextResponse, type NextRequest } from "next/server";

import { BackendError, callBackend } from "@/lib/auth/backend";
import { COOKIE_SESSION } from "@/lib/auth/cookies";

import type { PartnershipEnvelope } from "@/hooks/use-partnership";

export const runtime = "nodejs";

const ROOM_ID_RE = /^[A-Za-z0-9_-]{6,64}$/;
const ENABLE_BACKEND = process.env.BACKEND_PARTNERSHIP_READY === "1";

export async function GET(
  request: NextRequest,
  { params }: { params: { id: string } },
) {
  const session = request.cookies.get(COOKIE_SESSION)?.value;
  if (!session) return NextResponse.json({ error: "no_session" }, { status: 401 });
  if (!ROOM_ID_RE.test(params.id)) {
    return NextResponse.json({ error: "invalid_room_id" }, { status: 400 });
  }

  // Backend gap: room-svc /partnership not implemented yet. Until it ships,
  // return a stable mock envelope so FE can develop against the contract.
  if (!ENABLE_BACKEND) {
    const mock: PartnershipEnvelope = {
      status: "ok",
      data: {
        partnered: false,
        status: "none",
      },
    };
    return NextResponse.json(mock);
  }

  try {
    const data = await callBackend<PartnershipEnvelope>({
      path: `/api/v1/friend-rooms/${encodeURIComponent(params.id)}/partnership`,
      method: "GET",
      bearer: session,
    });
    return NextResponse.json(data);
  } catch (err) {
    if (err instanceof BackendError) {
      return NextResponse.json(
        { error: err.body?.error ?? "partnership_fetch_failed" },
        { status: err.status },
      );
    }
    return NextResponse.json({ error: "partnership_fetch_failed" }, { status: 500 });
  }
}
