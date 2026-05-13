// POST /api/rooms/friend-requests
//   body: { receiver_id: string, intro_message?: string }
//   Forwards to room-svc POST /api/v1/friend-requests.
import { NextResponse, type NextRequest } from "next/server";

import { BackendError, callBackend } from "@/lib/auth/backend";
import { COOKIE_SESSION } from "@/lib/auth/cookies";

export const runtime = "nodejs";

const PSEUDO_ID_RE = /^[A-Za-z0-9_-]{6,64}$/;
const MAX_INTRO_LEN = 280;

export interface FriendRequestEntity {
  request_id: string;
  sender_id: string;
  receiver_id: string;
  intro_message?: string;
  status: string;
  created_at: string;
  expires_at: string;
  sender_nickname?: string;
  sender_avatar_url?: string;
  receiver_nickname?: string;
}

interface SendBody {
  receiver_id: string;
  intro_message?: string;
}

export async function POST(request: NextRequest) {
  const session = request.cookies.get(COOKIE_SESSION)?.value;
  if (!session) return NextResponse.json({ error: "no_session" }, { status: 401 });

  let body: SendBody;
  try {
    body = (await request.json()) as SendBody;
  } catch {
    return NextResponse.json({ error: "invalid_body" }, { status: 400 });
  }
  if (!body.receiver_id || !PSEUDO_ID_RE.test(body.receiver_id)) {
    return NextResponse.json({ error: "invalid_receiver_id" }, { status: 400 });
  }
  const intro = (body.intro_message ?? "").trim();
  if (intro.length > MAX_INTRO_LEN) {
    return NextResponse.json({ error: "intro_too_long" }, { status: 400 });
  }

  try {
    const data = await callBackend<FriendRequestEntity, SendBody>({
      path: "/api/v1/friend-requests",
      method: "POST",
      bearer: session,
      body: { receiver_id: body.receiver_id, intro_message: intro },
    });
    return NextResponse.json(data, { status: 201 });
  } catch (err) {
    if (err instanceof BackendError) {
      return NextResponse.json(
        { error: err.body?.error ?? "send_failed", message: err.body?.message },
        { status: err.status },
      );
    }
    return NextResponse.json({ error: "send_failed" }, { status: 500 });
  }
}
