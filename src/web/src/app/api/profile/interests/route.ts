// /api/profile/interests
//   GET → catalog of interests
//   PUT → set the user's selected interest_ids (3..10)
import { NextResponse, type NextRequest } from "next/server";

import { BackendError, callBackend } from "@/lib/auth/backend";
import { COOKIE_SESSION } from "@/lib/auth/cookies";

export const runtime = "nodejs";

export interface InterestCatalogItem {
  interest_id: number;
  name: string;
  name_vi?: string;
  category: string;
  icon?: string;
}

interface InterestCatalogResponse {
  interests: InterestCatalogItem[];
}

export async function GET(request: NextRequest) {
  const session = request.cookies.get(COOKIE_SESSION)?.value;
  if (!session) return NextResponse.json({ error: "no_session" }, { status: 401 });
  try {
    const data = await callBackend<InterestCatalogResponse>({
      path: "/api/v1/profile/interests",
      method: "GET",
      bearer: session,
    });
    return NextResponse.json(data.interests ?? []);
  } catch (err) {
    const status = err instanceof BackendError ? err.status : 500;
    return NextResponse.json({ error: "interests_fetch_failed" }, { status });
  }
}

interface SetInterestsBody {
  interest_ids: number[];
}

export async function PUT(request: NextRequest) {
  const session = request.cookies.get(COOKIE_SESSION)?.value;
  if (!session) return NextResponse.json({ error: "no_session" }, { status: 401 });

  let body: SetInterestsBody;
  try {
    body = (await request.json()) as SetInterestsBody;
  } catch {
    return NextResponse.json({ error: "invalid_body" }, { status: 400 });
  }

  try {
    const data = await callBackend<unknown, SetInterestsBody>({
      path: "/api/v1/profile/interests",
      method: "PUT",
      body,
      bearer: session,
    });
    return NextResponse.json(data ?? { ok: true });
  } catch (err) {
    const status = err instanceof BackendError ? err.status : 500;
    return NextResponse.json({ error: "interests_save_failed" }, { status });
  }
}
