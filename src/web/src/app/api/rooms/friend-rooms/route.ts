// GET /api/rooms/friend-rooms — list active friend rooms.
import { NextResponse, type NextRequest } from "next/server";

import { BackendError, callBackend } from "@/lib/auth/backend";
import { COOKIE_SESSION } from "@/lib/auth/cookies";

export const runtime = "nodejs";

export interface FriendRoomEntity {
  room_id: string;
  user_a_id: string;
  user_b_id: string;
  current_level: number;
  status: string;
  level_started_at: string;
  level_eligible_at: string;
  created_at: string;
  closed_at?: string | null;
  close_reason?: string | null;
  partner_id?: string;
  partner_nickname?: string;
  partner_avatar_url?: string;
  unread_count?: number;
}

export interface FriendRoomList {
  rooms: FriendRoomEntity[];
  total: number;
}

export async function GET(request: NextRequest) {
  const session = request.cookies.get(COOKIE_SESSION)?.value;
  if (!session) return NextResponse.json({ error: "no_session" }, { status: 401 });
  try {
    const data = await callBackend<FriendRoomList>({
      path: "/api/v1/friend-rooms",
      method: "GET",
      bearer: session,
    });
    return NextResponse.json(data);
  } catch (err) {
    const status = err instanceof BackendError ? err.status : 500;
    return NextResponse.json({ error: "rooms_fetch_failed" }, { status });
  }
}
