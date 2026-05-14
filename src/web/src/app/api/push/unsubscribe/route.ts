// POST /api/push/unsubscribe — remove a registered PushSubscription by endpoint.
import { NextResponse, type NextRequest } from "next/server";
import { z } from "zod";

import { BackendError, callBackend } from "@/lib/auth/backend";
import { COOKIE_SESSION } from "@/lib/auth/cookies";

export const runtime = "nodejs";

const ENABLE_BACKEND = process.env.BACKEND_PUSH_READY === "1";

const UnsubSchema = z.object({ endpoint: z.string().url() });

export async function POST(request: NextRequest) {
  const session = request.cookies.get(COOKIE_SESSION)?.value;
  if (!session) return NextResponse.json({ error: "no_session" }, { status: 401 });

  let body;
  try {
    body = UnsubSchema.parse(await request.json());
  } catch {
    return NextResponse.json({ error: "invalid_endpoint" }, { status: 400 });
  }

  if (!ENABLE_BACKEND) {
    return NextResponse.json({ status: "ok" });
  }

  try {
    const data = await callBackend<{ status: "ok" }>({
      path: "/api/v1/push/unsubscribe",
      method: "POST",
      bearer: session,
      body,
    });
    return NextResponse.json(data);
  } catch (err) {
    if (err instanceof BackendError) {
      return NextResponse.json(
        { error: err.body?.error ?? "unsubscribe_failed" },
        { status: err.status },
      );
    }
    return NextResponse.json({ error: "unsubscribe_failed" }, { status: 500 });
  }
}
