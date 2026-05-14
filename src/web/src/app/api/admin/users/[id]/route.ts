// GET /api/admin/users/[id] — user detail (zero PII).
// BE STRIPS email/real name/phone before returning; FE never decodes anything sensitive.
import { NextResponse, type NextRequest } from "next/server";

import { BackendError, callBackend } from "@/lib/auth/backend";
import { COOKIE_ADMIN, COOKIE_SESSION } from "@/lib/auth/cookies";

import type { AdminUserDetail } from "@/hooks/use-admin";

export const runtime = "nodejs";

const ENABLE_BACKEND = process.env.BACKEND_ADMIN_READY === "1";
const USER_ID_RE = /^[A-Za-z0-9_-]{6,64}$/;

export async function GET(
  request: NextRequest,
  { params }: { params: { id: string } },
) {
  const session = request.cookies.get(COOKIE_SESSION)?.value;
  if (!session) return NextResponse.json({ error: "no_session" }, { status: 401 });
  if (request.cookies.get(COOKIE_ADMIN)?.value !== "1") {
    return NextResponse.json({ error: "forbidden" }, { status: 403 });
  }
  if (!USER_ID_RE.test(params.id)) {
    return NextResponse.json({ error: "invalid_user_id" }, { status: 400 });
  }

  if (!ENABLE_BACKEND) {
    const mock: AdminUserDetail = {
      user_id: params.id,
      nickname: "anonymous",
      status: "active",
      active_strikes: 0,
      created_at: new Date().toISOString(),
      timeline: [],
    };
    return NextResponse.json(mock);
  }

  try {
    const data = await callBackend<AdminUserDetail>({
      path: `/api/v1/admin/users/${encodeURIComponent(params.id)}`,
      method: "GET",
      bearer: session,
    });
    return NextResponse.json(data);
  } catch (err) {
    if (err instanceof BackendError) {
      return NextResponse.json(
        { error: err.body?.error ?? "user_fetch_failed" },
        { status: err.status },
      );
    }
    return NextResponse.json({ error: "user_fetch_failed" }, { status: 500 });
  }
}
