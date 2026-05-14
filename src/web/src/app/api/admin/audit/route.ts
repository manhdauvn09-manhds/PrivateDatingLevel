// GET /api/admin/audit — append-only audit log read.
// BE table has NO update/delete grants; admins only read.
import { NextResponse, type NextRequest } from "next/server";

import { BackendError, callBackend } from "@/lib/auth/backend";
import { COOKIE_ADMIN, COOKIE_SESSION } from "@/lib/auth/cookies";

import type { AuditLogResponse } from "@/hooks/use-admin";

export const runtime = "nodejs";

const ENABLE_BACKEND = process.env.BACKEND_ADMIN_READY === "1";
const ALLOWED_ACTOR = new Set(["user", "admin", "system"]);

export async function GET(request: NextRequest) {
  const session = request.cookies.get(COOKIE_SESSION)?.value;
  if (!session) return NextResponse.json({ error: "no_session" }, { status: 401 });
  if (request.cookies.get(COOKIE_ADMIN)?.value !== "1") {
    return NextResponse.json({ error: "forbidden" }, { status: 403 });
  }

  const cursor = request.nextUrl.searchParams.get("cursor") ?? "";
  const actor = request.nextUrl.searchParams.get("actor_type") ?? "";
  if (actor && !ALLOWED_ACTOR.has(actor)) {
    return NextResponse.json({ error: "invalid_actor_type" }, { status: 400 });
  }

  if (!ENABLE_BACKEND) {
    const mock: AuditLogResponse = { logs: [] };
    return NextResponse.json(mock);
  }

  const qp = new URLSearchParams();
  if (cursor) qp.set("cursor", cursor);
  if (actor) qp.set("actor_type", actor);
  qp.set("limit", "100");
  const query = qp.toString() ? `?${qp.toString()}` : "";

  try {
    const data = await callBackend<AuditLogResponse>({
      path: `/api/v1/admin/audit${query}` as `/${string}`,
      method: "GET",
      bearer: session,
    });
    return NextResponse.json(data);
  } catch (err) {
    if (err instanceof BackendError) {
      return NextResponse.json(
        { error: err.body?.error ?? "audit_failed" },
        { status: err.status },
      );
    }
    return NextResponse.json({ error: "audit_failed" }, { status: 500 });
  }
}
