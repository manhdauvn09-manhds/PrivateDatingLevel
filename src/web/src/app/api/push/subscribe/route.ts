// POST /api/push/subscribe — register a PushSubscription JSON with BE.
// BE deduplicates by endpoint URL (RFC 8292 §2).
import { NextResponse, type NextRequest } from "next/server";
import { z } from "zod";

import { BackendError, callBackend } from "@/lib/auth/backend";
import { COOKIE_SESSION } from "@/lib/auth/cookies";

export const runtime = "nodejs";

const ENABLE_BACKEND = process.env.BACKEND_PUSH_READY === "1";

const SubscriptionSchema = z.object({
  endpoint: z.string().url(),
  expirationTime: z.number().nullable().optional(),
  keys: z.object({
    p256dh: z.string().min(20).max(200),
    auth: z.string().min(16).max(64),
  }),
});

export async function POST(request: NextRequest) {
  const session = request.cookies.get(COOKIE_SESSION)?.value;
  if (!session) return NextResponse.json({ error: "no_session" }, { status: 401 });

  let body;
  try {
    body = SubscriptionSchema.parse(await request.json());
  } catch {
    return NextResponse.json({ error: "invalid_subscription" }, { status: 400 });
  }

  if (!ENABLE_BACKEND) {
    return NextResponse.json({ status: "ok" });
  }

  try {
    const data = await callBackend<{ status: "ok" }>({
      path: "/api/v1/push/subscribe",
      method: "POST",
      bearer: session,
      body,
    });
    return NextResponse.json(data);
  } catch (err) {
    if (err instanceof BackendError) {
      return NextResponse.json(
        { error: err.body?.error ?? "subscribe_failed" },
        { status: err.status },
      );
    }
    return NextResponse.json({ error: "subscribe_failed" }, { status: 500 });
  }
}
