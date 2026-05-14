// POST /api/admin/reports/[id]/resolve — resolve or dismiss a report.
// BE writes audit_logs entry server-side; FE cannot bypass.
import { NextResponse, type NextRequest } from "next/server";
import { z } from "zod";

import { BackendError, callBackend } from "@/lib/auth/backend";
import { COOKIE_ADMIN, COOKIE_SESSION } from "@/lib/auth/cookies";

export const runtime = "nodejs";

const ENABLE_BACKEND = process.env.BACKEND_ADMIN_READY === "1";
const REPORT_ID_RE = /^[A-Za-z0-9_-]{6,64}$/;

const ResolveSchema = z.object({
  action: z.enum(["resolve", "dismiss"]),
  notes: z.string().max(1000).optional(),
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
  if (!REPORT_ID_RE.test(params.id)) {
    return NextResponse.json({ error: "invalid_report_id" }, { status: 400 });
  }

  let body;
  try {
    body = ResolveSchema.parse(await request.json());
  } catch {
    return NextResponse.json({ error: "invalid_body" }, { status: 400 });
  }

  if (!ENABLE_BACKEND) {
    return NextResponse.json({ status: "ok" });
  }

  try {
    const data = await callBackend<{ status: "ok" }>({
      path: `/api/v1/admin/reports/${encodeURIComponent(params.id)}/resolve`,
      method: "POST",
      bearer: session,
      body,
    });
    return NextResponse.json(data);
  } catch (err) {
    if (err instanceof BackendError) {
      return NextResponse.json(
        { error: err.body?.error ?? "resolve_failed" },
        { status: err.status },
      );
    }
    return NextResponse.json({ error: "resolve_failed" }, { status: 500 });
  }
}
