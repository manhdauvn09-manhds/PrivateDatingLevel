// /api/profile/me — GET fetches the current profile, PUT updates step-1 fields.
import { NextResponse, type NextRequest } from "next/server";

import { BackendError, callBackend } from "@/lib/auth/backend";
import { COOKIE_SESSION } from "@/lib/auth/cookies";

export const runtime = "nodejs";

export interface ProfileResponse {
  user: {
    user_id: string;
    nickname: string;
    bio?: string;
    goal: string;
    gender_identity: string;
    gender_locked: boolean;
    age_bucket: string;
    looking_for_gender: string;
    looking_for_age_min?: string;
    looking_for_age_max?: string;
    avatar_type: string;
    avatar_url?: string;
    profile_completeness: number;
    status: string;
  };
  interests: { interest_id: number; name: string; name_vi?: string; category: string }[];
  values: string[];
  deal_breakers: string[];
}

export async function GET(request: NextRequest) {
  const session = request.cookies.get(COOKIE_SESSION)?.value;
  if (!session) return NextResponse.json({ error: "no_session" }, { status: 401 });
  try {
    const data = await callBackend<ProfileResponse>({
      path: "/api/v1/profile/me",
      method: "GET",
      bearer: session,
    });
    return NextResponse.json(data);
  } catch (err) {
    const status = err instanceof BackendError ? err.status : 500;
    return NextResponse.json({ error: "profile_fetch_failed" }, { status });
  }
}

interface UpdateProfileBody {
  nickname?: string;
  bio?: string;
  goal?: string;
  gender_identity?: string;
  // PHASE-21 fix (it-test 2026-05-17): align with BE UpdateProfileRequest.
  // TypeScript cast wouldn't strip it at runtime, but if a contributor
  // looks at this interface as the contract they'd assume age_bucket is
  // not a valid field. Keep declared shape in sync with the actual wire.
  age_bucket?: string;
  looking_for_gender?: string;
  looking_for_age_min?: string;
  looking_for_age_max?: string;
  avatar_type?: string;
  avatar_key?: string;
}

export async function PUT(request: NextRequest) {
  const session = request.cookies.get(COOKIE_SESSION)?.value;
  if (!session) return NextResponse.json({ error: "no_session" }, { status: 401 });

  let body: UpdateProfileBody;
  try {
    body = (await request.json()) as UpdateProfileBody;
  } catch {
    return NextResponse.json({ error: "invalid_body" }, { status: 400 });
  }

  try {
    const data = await callBackend<ProfileResponse, UpdateProfileBody>({
      path: "/api/v1/profile/me",
      method: "PUT",
      body,
      bearer: session,
    });
    return NextResponse.json(data);
  } catch (err) {
    const status = err instanceof BackendError ? err.status : 500;
    const message =
      err instanceof BackendError ? (err.body?.error ?? "profile_update_failed") : "profile_update_failed";
    return NextResponse.json({ error: message }, { status });
  }
}
