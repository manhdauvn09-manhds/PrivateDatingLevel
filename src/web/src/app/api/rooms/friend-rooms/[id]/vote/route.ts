// POST /api/rooms/friend-rooms/[id]/vote — submit a level-up vote (continue/stop).
// Body schema mirrors backend `LevelVoteBody`.
import { NextResponse, type NextRequest } from "next/server";
import { z } from "zod";

import { BackendError, callBackend } from "@/lib/auth/backend";
import { COOKIE_SESSION } from "@/lib/auth/cookies";

export const runtime = "nodejs";

const ROOM_ID_RE = /^[A-Za-z0-9_-]{6,64}$/;

const VoteSchema = z.object({
  vote: z.enum(["continue", "stop"]),
  compatibility_rating: z.number().int().min(1).max(5).optional(),
  private_notes: z.string().max(500).optional(),
  chk_respectful: z.boolean().optional(),
  chk_communication: z.boolean().optional(),
  chk_compatible: z.boolean().optional(),
  chk_shared_values: z.boolean().optional(),
  chk_trust_building: z.boolean().optional(),
});

export type VoteRequest = z.infer<typeof VoteSchema>;

export async function POST(
  request: NextRequest,
  { params }: { params: { id: string } },
) {
  const session = request.cookies.get(COOKIE_SESSION)?.value;
  if (!session) return NextResponse.json({ error: "no_session" }, { status: 401 });
  if (!ROOM_ID_RE.test(params.id)) {
    return NextResponse.json({ error: "invalid_room_id" }, { status: 400 });
  }

  let body: VoteRequest;
  try {
    body = VoteSchema.parse(await request.json());
  } catch {
    return NextResponse.json({ error: "invalid_body" }, { status: 400 });
  }

  try {
    const data = await callBackend<{ status: string }>({
      path: `/api/v1/friend-rooms/${encodeURIComponent(params.id)}/vote`,
      method: "POST",
      bearer: session,
      body,
    });
    return NextResponse.json(data);
  } catch (err) {
    if (err instanceof BackendError) {
      return NextResponse.json(
        { error: err.body?.error ?? "vote_failed", message: err.body?.message },
        { status: err.status },
      );
    }
    return NextResponse.json({ error: "vote_failed" }, { status: 500 });
  }
}
