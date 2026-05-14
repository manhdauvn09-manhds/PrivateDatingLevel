// GET /api/admin/reports — paginated reports queue. Filter by status.
import { NextResponse, type NextRequest } from "next/server";

import { BackendError, callBackend } from "@/lib/auth/backend";
import { COOKIE_ADMIN, COOKIE_SESSION } from "@/lib/auth/cookies";

import type { ReportsListResponse } from "@/hooks/use-admin";

export const runtime = "nodejs";

const ENABLE_BACKEND = process.env.BACKEND_ADMIN_READY === "1";
const ALLOWED_STATUS = new Set(["pending", "under_review", "resolved", "dismissed"]);

export async function GET(request: NextRequest) {
  const session = request.cookies.get(COOKIE_SESSION)?.value;
  if (!session) return NextResponse.json({ error: "no_session" }, { status: 401 });
  if (request.cookies.get(COOKIE_ADMIN)?.value !== "1") {
    return NextResponse.json({ error: "forbidden" }, { status: 403 });
  }

  const status = request.nextUrl.searchParams.get("status") ?? "";
  const cursor = request.nextUrl.searchParams.get("cursor") ?? "";
  // Reject unknown status values so we never pass attacker-controlled query through.
  if (status && !ALLOWED_STATUS.has(status)) {
    return NextResponse.json({ error: "invalid_status" }, { status: 400 });
  }

  if (!ENABLE_BACKEND) {
    const mock: ReportsListResponse = { reports: [], total: 0 };
    return NextResponse.json(mock);
  }

  const qp = new URLSearchParams();
  if (status) qp.set("status", status);
  if (cursor) qp.set("cursor", cursor);
  qp.set("limit", "50");
  const query = qp.toString() ? `?${qp.toString()}` : "";

  try {
    const data = await callBackend<ReportsListResponse>({
      path: `/api/v1/admin/reports${query}` as `/${string}`,
      method: "GET",
      bearer: session,
    });
    return NextResponse.json(data);
  } catch (err) {
    if (err instanceof BackendError) {
      return NextResponse.json(
        { error: err.body?.error ?? "reports_failed" },
        { status: err.status },
      );
    }
    return NextResponse.json({ error: "reports_failed" }, { status: 500 });
  }
}
