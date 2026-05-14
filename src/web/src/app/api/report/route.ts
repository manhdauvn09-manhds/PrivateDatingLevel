// POST /api/report — proxy user reports to admin-svc.
// Accepts JSON (no evidence) or multipart/form-data (evidence files).
// PHASE-19c: typed + auth-gated + env-flag swap.
import { NextResponse, type NextRequest } from "next/server";
import { z } from "zod";

import { BackendError, callBackend } from "@/lib/auth/backend";
import { COOKIE_SESSION } from "@/lib/auth/cookies";

import type { ReportResponse } from "@/hooks/use-report";

export const runtime = "nodejs";

const ENABLE_BACKEND = process.env.BACKEND_REPORT_READY === "1";
const BACKEND_API_URL =
  process.env.BACKEND_BASE_URL ?? process.env.BACKEND_API_URL ?? "http://localhost:8080";

const ReasonEnum = z.enum([
  "harassment",
  "spam",
  "pii_exposure_attempt",
  "identity_reveal_attempt",
  "inappropriate_content",
  "fake_profile",
  "other",
]);

const PSEUDO_RE = /^[A-Za-z0-9_-]{6,64}$/;

const JsonReportSchema = z.object({
  reportedUser: z.string().refine((s) => PSEUDO_RE.test(s), {
    message: "invalid_user_id",
  }),
  reason: ReasonEnum,
  description: z.string().min(3).max(1000),
  roomId: z.string().refine((s) => PSEUDO_RE.test(s)).optional(),
  messageId: z.string().refine((s) => PSEUDO_RE.test(s)).optional(),
});

const MAX_EVIDENCE_FILES = 5;
const MAX_EVIDENCE_BYTES = 5 * 1024 * 1024;
const ALLOWED_MIME = new Set(["image/jpeg", "image/png", "image/webp"]);

export async function POST(request: NextRequest) {
  const session = request.cookies.get(COOKIE_SESSION)?.value;
  if (!session) return NextResponse.json({ error: "no_session" }, { status: 401 });

  const ct = request.headers.get("content-type") ?? "";
  const isMultipart = ct.includes("multipart/form-data");

  // ---------- Multipart branch (with evidence) ----------
  if (isMultipart) {
    const form = await request.formData();
    const reportedUser = String(form.get("reportedUser") ?? "");
    const reason = String(form.get("reason") ?? "");
    const description = String(form.get("description") ?? "");
    const roomId = form.get("roomId");
    const messageId = form.get("messageId");

    try {
      JsonReportSchema.parse({
        reportedUser,
        reason,
        description,
        roomId: typeof roomId === "string" ? roomId : undefined,
        messageId: typeof messageId === "string" ? messageId : undefined,
      });
    } catch {
      return NextResponse.json({ error: "invalid_body" }, { status: 400 });
    }

    const evidenceEntries = form.getAll("evidence");
    if (evidenceEntries.length > MAX_EVIDENCE_FILES) {
      return NextResponse.json({ error: "too_many_files" }, { status: 400 });
    }
    for (const e of evidenceEntries) {
      if (!(e instanceof File)) {
        return NextResponse.json({ error: "invalid_evidence" }, { status: 400 });
      }
      if (e.size > MAX_EVIDENCE_BYTES) {
        return NextResponse.json({ error: "file_too_large" }, { status: 400 });
      }
      if (!ALLOWED_MIME.has(e.type)) {
        return NextResponse.json({ error: "invalid_mime" }, { status: 400 });
      }
    }

    if (!ENABLE_BACKEND) {
      const mock: ReportResponse = { status: "ok", report_id: `rep_${Date.now()}` };
      return NextResponse.json(mock);
    }

    // Forward the multipart body as-is. fetch() needs the body re-read; the
    // simplest pattern: rebuild FormData (Files preserved by reference).
    const out = new FormData();
    out.append("reportedUser", reportedUser);
    out.append("reason", reason);
    out.append("description", description);
    if (typeof roomId === "string") out.append("roomId", roomId);
    if (typeof messageId === "string") out.append("messageId", messageId);
    for (const e of evidenceEntries) {
      if (e instanceof File) out.append("evidence", e, e.name);
    }
    const upstream = await fetch(`${BACKEND_API_URL}/api/v1/reports`, {
      method: "POST",
      headers: { Authorization: `Bearer ${session}` },
      body: out,
      cache: "no-store",
    });
    if (!upstream.ok) {
      const body = await upstream.json().catch(() => ({}));
      return NextResponse.json(
        { error: body?.error ?? "report_failed" },
        { status: upstream.status },
      );
    }
    return NextResponse.json(await upstream.json());
  }

  // ---------- JSON branch (no evidence) ----------
  let body;
  try {
    body = JsonReportSchema.parse(await request.json());
  } catch {
    return NextResponse.json({ error: "invalid_body" }, { status: 400 });
  }

  if (!ENABLE_BACKEND) {
    const mock: ReportResponse = { status: "ok", report_id: `rep_${Date.now()}` };
    return NextResponse.json(mock);
  }

  try {
    const data = await callBackend<ReportResponse>({
      path: "/api/v1/reports",
      method: "POST",
      bearer: session,
      body,
    });
    return NextResponse.json(data);
  } catch (err) {
    if (err instanceof BackendError) {
      return NextResponse.json(
        { error: err.body?.error ?? "report_failed" },
        { status: err.status },
      );
    }
    return NextResponse.json({ error: "report_failed" }, { status: 500 });
  }
}
