// GET /api/profile/[userID] — public profile passthrough.
// Backend (`profile-svc`) decides what fields are safe to expose.
import { NextResponse, type NextRequest } from "next/server";

import { BackendError, callBackend } from "@/lib/auth/backend";
import { COOKIE_SESSION } from "@/lib/auth/cookies";

export const runtime = "nodejs";

export interface PublicProfile {
  user_id: string;
  nickname: string;
  avatar_url?: string;
  bio?: string;
  goal: string;
  age_bucket: string;
  gender_identity: string;
  interests: { interest_id: number; name: string; name_vi?: string; category: string }[];
  profile_completeness: number;
}

// UUID/ULID-ish guard so we don't proxy arbitrary path segments.
const ID_RE = /^[A-Za-z0-9_-]{6,64}$/;

export async function GET(
  request: NextRequest,
  { params }: { params: { userID: string } },
) {
  const session = request.cookies.get(COOKIE_SESSION)?.value;
  if (!session) return NextResponse.json({ error: "no_session" }, { status: 401 });

  if (!ID_RE.test(params.userID)) {
    return NextResponse.json({ error: "invalid_user_id" }, { status: 400 });
  }

  try {
    const data = await callBackend<PublicProfile>({
      path: `/api/v1/profile/${encodeURIComponent(params.userID)}`,
      method: "GET",
      bearer: session,
    });
    return NextResponse.json(data);
  } catch (err) {
    const status = err instanceof BackendError ? err.status : 500;
    return NextResponse.json({ error: "profile_fetch_failed" }, { status });
  }
}
