// GET /api/admin/stats — admin dashboard KPI cards. Zero-knowledge: aggregate counts only.
import { NextResponse, type NextRequest } from "next/server";

import { BackendError, callBackend } from "@/lib/auth/backend";
import { COOKIE_ADMIN, COOKIE_SESSION } from "@/lib/auth/cookies";

import type { AdminStats } from "@/hooks/use-admin";

export const runtime = "nodejs";

const ENABLE_BACKEND = process.env.BACKEND_ADMIN_READY === "1";

function requireAdmin(request: NextRequest): NextResponse | string {
  const session = request.cookies.get(COOKIE_SESSION)?.value;
  if (!session) return NextResponse.json({ error: "no_session" }, { status: 401 });
  if (request.cookies.get(COOKIE_ADMIN)?.value !== "1") {
    return NextResponse.json({ error: "forbidden" }, { status: 403 });
  }
  return session;
}

export async function GET(request: NextRequest) {
  const sessionOrErr = requireAdmin(request);
  if (typeof sessionOrErr !== "string") return sessionOrErr;

  if (!ENABLE_BACKEND) {
    const mock: AdminStats = {
      active_users: 0,
      pending_reports: 0,
      partnerships_active: 0,
      reports_resolved_24h: 0,
    };
    return NextResponse.json(mock);
  }

  try {
    const data = await callBackend<AdminStats>({
      path: "/api/v1/admin/stats",
      method: "GET",
      bearer: sessionOrErr,
    });
    return NextResponse.json(data);
  } catch (err) {
    if (err instanceof BackendError) {
      return NextResponse.json(
        { error: err.body?.error ?? "stats_failed" },
        { status: err.status },
      );
    }
    return NextResponse.json({ error: "stats_failed" }, { status: 500 });
  }
}
