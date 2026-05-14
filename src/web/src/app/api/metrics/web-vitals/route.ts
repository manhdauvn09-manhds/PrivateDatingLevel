// PHASE-19-seo3 — Web Vitals collector stub.
// POST shape: { n: name, v: value, r: rating?, id?: string }
// For now we just acknowledge — Sentry/Prometheus wiring is a PHASE-19 follow-up.
import { NextResponse, type NextRequest } from "next/server";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export async function POST(_request: NextRequest) {
  // Accept-only; no body logging (would leak metric payloads on shared logs).
  return new NextResponse(null, { status: 204 });
}
