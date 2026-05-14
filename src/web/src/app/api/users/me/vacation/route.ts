// GET/PUT /api/users/me/vacation — vacation mode toggle (SCR-39).
// Backend column: users.vacation_mode (TINYINT) + users.vacation_started_at.
import { NextResponse, type NextRequest } from "next/server";
import { z } from "zod";

import { BackendError, callBackend } from "@/lib/auth/backend";
import { COOKIE_SESSION } from "@/lib/auth/cookies";

import type { VacationStatus } from "@/hooks/use-account";

export const runtime = "nodejs";

const ENABLE_BACKEND = process.env.BACKEND_SETTINGS_READY === "1";
const VacationSchema = z.object({ vacation_mode: z.boolean() });

export async function GET(request: NextRequest) {
  const session = request.cookies.get(COOKIE_SESSION)?.value;
  if (!session) return NextResponse.json({ error: "no_session" }, { status: 401 });

  if (!ENABLE_BACKEND) {
    const mock: VacationStatus = { vacation_mode: false };
    return NextResponse.json(mock);
  }

  try {
    const data = await callBackend<VacationStatus>({
      path: "/api/v1/users/me/vacation",
      method: "GET",
      bearer: session,
    });
    return NextResponse.json(data);
  } catch (err) {
    if (err instanceof BackendError) {
      return NextResponse.json(
        { error: err.body?.error ?? "vacation_fetch_failed" },
        { status: err.status },
      );
    }
    return NextResponse.json({ error: "vacation_fetch_failed" }, { status: 500 });
  }
}

export async function PUT(request: NextRequest) {
  const session = request.cookies.get(COOKIE_SESSION)?.value;
  if (!session) return NextResponse.json({ error: "no_session" }, { status: 401 });

  let body;
  try {
    body = VacationSchema.parse(await request.json());
  } catch {
    return NextResponse.json({ error: "invalid_body" }, { status: 400 });
  }

  if (!ENABLE_BACKEND) {
    const mock: VacationStatus = {
      vacation_mode: body.vacation_mode,
      vacation_started_at: body.vacation_mode ? new Date().toISOString() : undefined,
    };
    return NextResponse.json(mock);
  }

  try {
    const data = await callBackend<VacationStatus>({
      path: "/api/v1/users/me/vacation",
      method: "PUT",
      bearer: session,
      body,
    });
    return NextResponse.json(data);
  } catch (err) {
    if (err instanceof BackendError) {
      return NextResponse.json(
        { error: err.body?.error ?? "vacation_update_failed" },
        { status: err.status },
      );
    }
    return NextResponse.json({ error: "vacation_update_failed" }, { status: 500 });
  }
}
