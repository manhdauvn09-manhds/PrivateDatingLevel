// PUT /api/profile/preferences — Step 3 of the wizard.
import { NextResponse, type NextRequest } from "next/server";

import { BackendError, callBackend } from "@/lib/auth/backend";
import { COOKIE_SESSION } from "@/lib/auth/cookies";

export const runtime = "nodejs";

interface PreferencesBody {
  looking_for_gender: string;
  looking_for_age_min?: string;
  looking_for_age_max?: string;
  values: string[];
  deal_breakers: string[];
}

export async function PUT(request: NextRequest) {
  const session = request.cookies.get(COOKIE_SESSION)?.value;
  if (!session) return NextResponse.json({ error: "no_session" }, { status: 401 });

  let body: PreferencesBody;
  try {
    body = (await request.json()) as PreferencesBody;
  } catch {
    return NextResponse.json({ error: "invalid_body" }, { status: 400 });
  }

  try {
    const data = await callBackend<unknown, PreferencesBody>({
      path: "/api/v1/profile/preferences",
      method: "PUT",
      body,
      bearer: session,
    });
    return NextResponse.json(data ?? { ok: true });
  } catch (err) {
    const status = err instanceof BackendError ? err.status : 500;
    return NextResponse.json({ error: "preferences_save_failed" }, { status });
  }
}
