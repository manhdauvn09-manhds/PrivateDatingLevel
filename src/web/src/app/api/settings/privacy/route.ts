// GET/PUT /api/settings/privacy — profile visibility, online status, DM open (SCR-34 privacy).
import { NextResponse, type NextRequest } from "next/server";
import { z } from "zod";

import { BackendError, callBackend } from "@/lib/auth/backend";
import { COOKIE_SESSION } from "@/lib/auth/cookies";

import type { PrivacySettings } from "@/hooks/use-account";

export const runtime = "nodejs";

const ENABLE_BACKEND = process.env.BACKEND_SETTINGS_READY === "1";

const PrivacySchema = z.object({
  profile_visible: z.boolean(),
  show_online_status: z.boolean(),
  dm_requests_open: z.boolean(),
});

export async function GET(request: NextRequest) {
  const session = request.cookies.get(COOKIE_SESSION)?.value;
  if (!session) return NextResponse.json({ error: "no_session" }, { status: 401 });

  if (!ENABLE_BACKEND) {
    const mock: PrivacySettings = {
      profile_visible: true,
      show_online_status: true,
      dm_requests_open: true,
    };
    return NextResponse.json(mock);
  }

  try {
    const data = await callBackend<PrivacySettings>({
      path: "/api/v1/settings/privacy",
      method: "GET",
      bearer: session,
    });
    return NextResponse.json(data);
  } catch (err) {
    if (err instanceof BackendError) {
      return NextResponse.json(
        { error: err.body?.error ?? "privacy_fetch_failed" },
        { status: err.status },
      );
    }
    return NextResponse.json({ error: "privacy_fetch_failed" }, { status: 500 });
  }
}

export async function PUT(request: NextRequest) {
  const session = request.cookies.get(COOKIE_SESSION)?.value;
  if (!session) return NextResponse.json({ error: "no_session" }, { status: 401 });

  let body;
  try {
    body = PrivacySchema.parse(await request.json());
  } catch {
    return NextResponse.json({ error: "invalid_body" }, { status: 400 });
  }

  if (!ENABLE_BACKEND) {
    return NextResponse.json(body);
  }

  try {
    const data = await callBackend<PrivacySettings>({
      path: "/api/v1/settings/privacy",
      method: "PUT",
      bearer: session,
      body,
    });
    return NextResponse.json(data);
  } catch (err) {
    if (err instanceof BackendError) {
      return NextResponse.json(
        { error: err.body?.error ?? "privacy_update_failed" },
        { status: err.status },
      );
    }
    return NextResponse.json({ error: "privacy_update_failed" }, { status: 500 });
  }
}
