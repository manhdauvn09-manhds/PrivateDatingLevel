// POST /api/identity/verify — BFF passthrough to identity-svc reverify.
import { NextResponse, type NextRequest } from "next/server";

import { BackendError, callBackend } from "@/lib/auth/backend";
import { COOKIE_SESSION } from "@/lib/auth/cookies";

export const runtime = "nodejs";

interface VerifyBody {
  age_bucket?: string;
  gender?: string;
  marital_status?: string;
}

export async function POST(request: NextRequest) {
  const session = request.cookies.get(COOKIE_SESSION)?.value;
  if (!session) return NextResponse.json({ error: "no_session" }, { status: 401 });

  let body: VerifyBody;
  try {
    body = (await request.json()) as VerifyBody;
  } catch {
    body = {};
  }

  try {
    const data = await callBackend<unknown, VerifyBody>({
      path: "/api/v1/identity/verify",
      method: "POST",
      body,
      bearer: session,
    });
    return NextResponse.json(data, { status: 202 });
  } catch (err) {
    const status = err instanceof BackendError ? err.status : 500;
    const message =
      err instanceof BackendError ? (err.body?.error ?? "verify_failed") : "verify_failed";
    return NextResponse.json({ error: message }, { status });
  }
}
