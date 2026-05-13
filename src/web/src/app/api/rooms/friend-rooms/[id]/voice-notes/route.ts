// BFF stub for voice-note upload. Backend MinIO endpoint chưa có (PHASE-15
// plan §S1); endpoint này trả 501 để FE biết không gửi được. Khi BE bổ sung
// `/api/v1/voice-notes` (multipart upload + sign URL) thì swap thân hàm bằng
// `callBackend()` proxy.
import { NextResponse, type NextRequest } from "next/server";

import { COOKIE_SESSION } from "@/lib/auth/cookies";

export const runtime = "nodejs";

const ROOM_ID_RE = /^[A-Za-z0-9_-]{6,64}$/;

export async function POST(
  request: NextRequest,
  { params }: { params: { id: string } },
) {
  const session = request.cookies.get(COOKIE_SESSION)?.value;
  if (!session) return NextResponse.json({ error: "no_session" }, { status: 401 });
  if (!ROOM_ID_RE.test(params.id)) {
    return NextResponse.json({ error: "invalid_room_id" }, { status: 400 });
  }
  return NextResponse.json(
    {
      error: "not_implemented",
      message:
        "Voice note upload sẽ khả dụng khi backend MinIO + voice-svc hoàn tất.",
    },
    { status: 501 },
  );
}
