// GET/PUT /api/settings/notifications — per-type notification toggles (SCR-37).
// Maps to dating_zone.notification_preferences table.
import { NextResponse, type NextRequest } from "next/server";
import { z } from "zod";

import { BackendError, callBackend } from "@/lib/auth/backend";
import { COOKIE_SESSION } from "@/lib/auth/cookies";

import type { NotificationPrefs } from "@/hooks/use-account";

export const runtime = "nodejs";

const ENABLE_BACKEND = process.env.BACKEND_SETTINGS_READY === "1";

const PrefsSchema = z.object({
  messages_enabled: z.boolean(),
  requests_enabled: z.boolean(),
  votes_enabled: z.boolean(),
  system_enabled: z.boolean(),
  reverify_enabled: z.boolean(),
});

export async function GET(request: NextRequest) {
  const session = request.cookies.get(COOKIE_SESSION)?.value;
  if (!session) return NextResponse.json({ error: "no_session" }, { status: 401 });

  if (!ENABLE_BACKEND) {
    const mock: NotificationPrefs = {
      messages_enabled: true,
      requests_enabled: true,
      votes_enabled: true,
      system_enabled: true,
      reverify_enabled: true,
    };
    return NextResponse.json(mock);
  }

  try {
    const data = await callBackend<NotificationPrefs>({
      path: "/api/v1/settings/notifications",
      method: "GET",
      bearer: session,
    });
    return NextResponse.json(data);
  } catch (err) {
    if (err instanceof BackendError) {
      return NextResponse.json(
        { error: err.body?.error ?? "prefs_fetch_failed" },
        { status: err.status },
      );
    }
    return NextResponse.json({ error: "prefs_fetch_failed" }, { status: 500 });
  }
}

export async function PUT(request: NextRequest) {
  const session = request.cookies.get(COOKIE_SESSION)?.value;
  if (!session) return NextResponse.json({ error: "no_session" }, { status: 401 });

  let body;
  try {
    body = PrefsSchema.parse(await request.json());
  } catch {
    return NextResponse.json({ error: "invalid_body" }, { status: 400 });
  }

  if (!ENABLE_BACKEND) {
    return NextResponse.json(body);
  }

  try {
    const data = await callBackend<NotificationPrefs>({
      path: "/api/v1/settings/notifications",
      method: "PUT",
      bearer: session,
      body,
    });
    return NextResponse.json(data);
  } catch (err) {
    if (err instanceof BackendError) {
      return NextResponse.json(
        { error: err.body?.error ?? "prefs_update_failed" },
        { status: err.status },
      );
    }
    return NextResponse.json({ error: "prefs_update_failed" }, { status: 500 });
  }
}
