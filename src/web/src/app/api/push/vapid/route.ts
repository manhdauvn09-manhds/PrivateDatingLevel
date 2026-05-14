// GET /api/push/vapid — VAPID public key (safe to expose to client per RFC 8292).
import { NextResponse, type NextRequest } from "next/server";

import { BackendError, callBackend } from "@/lib/auth/backend";
import { COOKIE_SESSION } from "@/lib/auth/cookies";

import type { PushPublicKey } from "@/hooks/use-push";

export const runtime = "nodejs";

const ENABLE_BACKEND = process.env.BACKEND_PUSH_READY === "1";

export async function GET(request: NextRequest) {
  const session = request.cookies.get(COOKIE_SESSION)?.value;
  if (!session) return NextResponse.json({ error: "no_session" }, { status: 401 });

  if (!ENABLE_BACKEND) {
    // Mock: a valid 65-byte VAPID public key (uncompressed P-256), placeholder.
    const mock: PushPublicKey = {
      vapid_public_key:
        "BNbT3O9bAv4uJW8XJ3rW6t1aZcM_3hY6yqfV8N8m1OjFqEqXh4w6_M9wG3vKxRJp9TtL9q1uZmKbk0XQc7d6lFQ",
    };
    return NextResponse.json(mock);
  }

  try {
    const data = await callBackend<PushPublicKey>({
      path: "/api/v1/push/vapid",
      method: "GET",
      bearer: session,
    });
    return NextResponse.json(data);
  } catch (err) {
    if (err instanceof BackendError) {
      return NextResponse.json(
        { error: err.body?.error ?? "vapid_failed" },
        { status: err.status },
      );
    }
    return NextResponse.json({ error: "vapid_failed" }, { status: 500 });
  }
}
