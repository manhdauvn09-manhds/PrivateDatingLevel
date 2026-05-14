// GET /api/sse/notifications — SSE proxy to room-svc.
// Streams notification events to the browser via the same-origin BFF so cookies work.
// Backend endpoint defined in PHASE-03 (room-svc Fiber SSE handler).
import { type NextRequest } from "next/server";

import { COOKIE_SESSION } from "@/lib/auth/cookies";

// Edge runtime not supported for upstream fetch streaming with Authorization headers
// in our setup; nodejs runtime keeps request/response symmetric.
export const runtime = "nodejs";
export const dynamic = "force-dynamic";

const BACKEND_API_URL =
  process.env.BACKEND_BASE_URL ?? process.env.BACKEND_API_URL ?? "http://localhost:8080";

export async function GET(request: NextRequest) {
  const session = request.cookies.get(COOKIE_SESSION)?.value;
  if (!session) {
    return new Response("Unauthorized", { status: 401 });
  }

  const upstreamUrl = `${BACKEND_API_URL}/api/v1/sse/notifications`;
  const upstream = await fetch(upstreamUrl, {
    headers: {
      Accept: "text/event-stream",
      Authorization: `Bearer ${session}`,
    },
    // Pass through abort so client disconnects propagate to backend.
    signal: request.signal,
    cache: "no-store",
  });

  if (!upstream.ok || !upstream.body) {
    return new Response(`Upstream ${upstream.status}`, { status: upstream.status || 502 });
  }

  // Forward the stream verbatim — SSE framing preserved.
  return new Response(upstream.body, {
    status: 200,
    headers: {
      "Content-Type": "text/event-stream; charset=utf-8",
      "Cache-Control": "no-cache, no-transform",
      Connection: "keep-alive",
      "X-Accel-Buffering": "no", // Nginx: disable buffering for SSE
    },
  });
}
