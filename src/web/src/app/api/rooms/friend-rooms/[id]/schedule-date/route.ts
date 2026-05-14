// POST /api/rooms/friend-rooms/[id]/schedule-date — propose an anonymous date.
// Anonymous: only venue type + time slot leak; identity remains masked until SCR-31 reveal.
import { NextResponse, type NextRequest } from "next/server";
import { z } from "zod";

import { BackendError, callBackend } from "@/lib/auth/backend";
import { COOKIE_SESSION } from "@/lib/auth/cookies";

import type { ScheduleDateResponse } from "@/hooks/use-partnership";

export const runtime = "nodejs";

const ROOM_ID_RE = /^[A-Za-z0-9_-]{6,64}$/;
const ENABLE_BACKEND = process.env.BACKEND_PARTNERSHIP_READY === "1";

// Reject obviously-PII text in notes (phone/email patterns).
// Server backend is the canonical PII gate — this is just defense-in-depth.
const PII_PHONE = /(?:\+?\d[\d\s.-]{7,}\d)/;
const PII_EMAIL = /[\w.+-]+@[\w-]+\.[\w.-]+/;

const ScheduleDateSchema = z.object({
  venue_type: z.enum(["cafe", "restaurant", "walk", "online_call"]),
  scheduled_at: z
    .string()
    .datetime({ message: "scheduled_at_must_be_iso" })
    .refine((iso) => new Date(iso).getTime() > Date.now() + 60 * 60 * 1000, {
      message: "scheduled_at_must_be_future",
    }),
  notes: z
    .string()
    .max(300, "notes_too_long")
    .refine((s) => !PII_PHONE.test(s) && !PII_EMAIL.test(s), {
      message: "notes_contain_pii",
    })
    .optional(),
});

export async function POST(
  request: NextRequest,
  { params }: { params: { id: string } },
) {
  const session = request.cookies.get(COOKIE_SESSION)?.value;
  if (!session) return NextResponse.json({ error: "no_session" }, { status: 401 });
  if (!ROOM_ID_RE.test(params.id)) {
    return NextResponse.json({ error: "invalid_room_id" }, { status: 400 });
  }

  let body;
  try {
    body = ScheduleDateSchema.parse(await request.json());
  } catch (err) {
    const message =
      err instanceof z.ZodError ? err.issues[0]?.message ?? "invalid_body" : "invalid_body";
    return NextResponse.json({ error: message }, { status: 400 });
  }

  if (!ENABLE_BACKEND) {
    const mock: ScheduleDateResponse = {
      status: "ok",
      proposal_id: `prop_${Date.now()}`,
      awaiting_partner: true,
    };
    return NextResponse.json(mock);
  }

  try {
    const data = await callBackend<ScheduleDateResponse>({
      path: `/api/v1/friend-rooms/${encodeURIComponent(params.id)}/schedule-date`,
      method: "POST",
      bearer: session,
      body,
    });
    return NextResponse.json(data);
  } catch (err) {
    if (err instanceof BackendError) {
      return NextResponse.json(
        { error: err.body?.error ?? "schedule_failed" },
        { status: err.status },
      );
    }
    return NextResponse.json({ error: "schedule_failed" }, { status: 500 });
  }
}
