// GET /api/partnership/me — current user's active partnership across all rooms.
// Used by SCR-34 (`/partnership` page). One user can have at most one active partnership.
import { NextResponse, type NextRequest } from "next/server";

import { BackendError, callBackend } from "@/lib/auth/backend";
import { COOKIE_SESSION } from "@/lib/auth/cookies";

import type { PartnershipEnvelope } from "@/hooks/use-partnership";

export const runtime = "nodejs";

const ENABLE_BACKEND = process.env.BACKEND_PARTNERSHIP_READY === "1";

export async function GET(request: NextRequest) {
  const session = request.cookies.get(COOKIE_SESSION)?.value;
  if (!session) return NextResponse.json({ error: "no_session" }, { status: 401 });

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
      path: `/api/v1/partnership/me`,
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
