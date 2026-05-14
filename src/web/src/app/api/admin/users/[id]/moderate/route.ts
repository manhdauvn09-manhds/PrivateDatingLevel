// POST /api/admin/users/[id]/moderate — issue a moderation action against a user.
// BE writes user_strikes + audit_logs server-side. Reason is logged but never PII-checked client-side.
import { NextResponse, type NextRequest } from "next/server";
import { z } from "zod";

import { BackendError, callBackend } from "@/lib/auth/backend";
import { COOKIE_ADMIN, COOKIE_SESSION } from "@/lib/auth/cookies";

export const runtime = "nodejs";

const ENABLE_BACKEND = process.env.BACKEND_ADMIN_READY === "1";
const USER_ID_RE = /^[A-Za-z0-9_-]{6,64}$/;

const ModerateSchema = z.object({
  action: z.enum([
    "warning",
    "strike_1",
    "strike_2",
    "temp_ban",
    "permanent_ban",
    "unsuspend",
  ]),
  reason: z.string().min(3).max(500),
});

export async function POST(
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

  let body;
  try {
    body = ModerateSchema.parse(await request.json());
  } catch {
    return NextResponse.json({ error: "invalid_body" }, { status: 400 });
  }

  if (!ENABLE_BACKEND) {
    return NextResponse.json({ status: "ok" });
  }

  try {
    const data = await callBackend<{ status: "ok" }>({
      path: `/api/v1/admin/users/${encodeURIComponent(params.id)}/moderate`,
      method: "POST",
      bearer: session,
      body,
    });
    return NextResponse.json(data);
  } catch (err) {
    if (err instanceof BackendError) {
      return NextResponse.json(
        { error: err.body?.error ?? "moderate_failed" },
        { status: err.status },
      );
    }
    return NextResponse.json({ error: "moderate_failed" }, { status: 500 });
  }
}
