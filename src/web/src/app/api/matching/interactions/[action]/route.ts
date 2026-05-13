// POST /api/matching/interactions/[action]
// action ∈ {like, skip, dismiss}. We map action → matching-svc endpoint and
// proxy the JSON body unchanged.
import { NextResponse, type NextRequest } from "next/server";

import { BackendError, callBackend } from "@/lib/auth/backend";
import { COOKIE_SESSION } from "@/lib/auth/cookies";

export const runtime = "nodejs";

const ACTIONS = new Set(["like", "skip", "dismiss"]);

interface InteractionBody {
  to_user_id: string;
}

export async function POST(
  request: NextRequest,
  { params }: { params: { action: string } },
) {
  const session = request.cookies.get(COOKIE_SESSION)?.value;
  if (!session) return NextResponse.json({ error: "no_session" }, { status: 401 });

  if (!ACTIONS.has(params.action)) {
    return NextResponse.json({ error: "invalid_action" }, { status: 400 });
  }

  let body: InteractionBody;
  try {
    body = (await request.json()) as InteractionBody;
  } catch {
    return NextResponse.json({ error: "invalid_body" }, { status: 400 });
  }
  if (!body.to_user_id || typeof body.to_user_id !== "string") {
    return NextResponse.json({ error: "missing_to_user_id" }, { status: 400 });
  }

  try {
    const data = await callBackend<unknown, InteractionBody>({
      path: `/api/v1/interactions/${params.action}`,
      method: "POST",
      bearer: session,
      body,
    });
    return NextResponse.json(data ?? { ok: true });
  } catch (err) {
    const status = err instanceof BackendError ? err.status : 500;
    return NextResponse.json({ error: "interaction_failed" }, { status });
  }
}
