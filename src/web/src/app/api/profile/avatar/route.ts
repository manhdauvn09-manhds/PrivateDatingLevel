// POST /api/profile/avatar — multipart passthrough → profile-svc.
// We forward the raw request body & content-type so backend handles the
// multipart parsing + magic-byte validation (kept as the security gate of
// last resort — see profile-svc/internal/handler/profile_handler.go).
import { NextResponse, type NextRequest } from "next/server";

import { COOKIE_SESSION } from "@/lib/auth/cookies";

export const runtime = "nodejs";
// Avatar upload is large enough to skip Edge body limits.
export const dynamic = "force-dynamic";

const BACKEND_URL = process.env.BACKEND_BASE_URL ?? process.env.BACKEND_API_URL ?? "http://localhost:8080";
const MAX_BYTES = 5 * 1024 * 1024; // 5 MB — match backend cap

export async function POST(request: NextRequest) {
  const session = request.cookies.get(COOKIE_SESSION)?.value;
  if (!session) return NextResponse.json({ error: "no_session" }, { status: 401 });

  const contentType = request.headers.get("content-type") ?? "";
  if (!contentType.startsWith("multipart/form-data")) {
    return NextResponse.json({ error: "invalid_content_type" }, { status: 400 });
  }

  // Buffer body so we can enforce size up-front (Next.js exposes a single read).
  const bytes = await request.arrayBuffer();
  if (bytes.byteLength > MAX_BYTES) {
    return NextResponse.json({ error: "file_too_large" }, { status: 413 });
  }

  const upstream = await fetch(`${BACKEND_URL}/api/v1/profile/avatar`, {
    method: "POST",
    headers: {
      "content-type": contentType,
      authorization: `Bearer ${session}`,
    },
    body: bytes,
  });

  const text = await upstream.text();
  return new NextResponse(text, {
    status: upstream.status,
    headers: { "content-type": upstream.headers.get("content-type") ?? "application/json" },
  });
}
