// /api/matching/suggestions
//   GET  → fetch suggestion deck (cached server-side, 5-min TTL)
//   Query forwarded as-is to matching-svc (`gender`, `age_min`, `age_max`,
//   `limit`, `offset`).
import { NextResponse, type NextRequest } from "next/server";

import { BackendError, callBackend } from "@/lib/auth/backend";
import { COOKIE_SESSION } from "@/lib/auth/cookies";

export const runtime = "nodejs";

export interface SuggestionInterest {
  interest_id: number;
  interest_name: string;
}

export interface SuggestionCard {
  pseudo_id: string;
  nickname: string;
  compatibility_score: number;
  shared_interests: SuggestionInterest[];
  avatar_url?: string;
  age_bucket: string;
  goal: string;
}

export interface SuggestionsResponse {
  suggestions: SuggestionCard[];
  total_count: number;
}

const ALLOWED_QUERY = new Set(["gender", "age_min", "age_max", "limit", "offset"]);

export async function GET(request: NextRequest) {
  const session = request.cookies.get(COOKIE_SESSION)?.value;
  if (!session) return NextResponse.json({ error: "no_session" }, { status: 401 });

  const incoming = new URL(request.url).searchParams;
  const params = new URLSearchParams();
  // Whitelist to avoid forwarding unexpected query keys.
  incoming.forEach((value, key) => {
    if (ALLOWED_QUERY.has(key) && value.length <= 64) params.set(key, value);
  });
  const qs = params.toString();
  const path: `/${string}` = qs ? `/api/v1/suggestions?${qs}` : "/api/v1/suggestions";

  try {
    const data = await callBackend<SuggestionsResponse>({
      path,
      method: "GET",
      bearer: session,
    });
    return NextResponse.json(data);
  } catch (err) {
    const status = err instanceof BackendError ? err.status : 500;
    return NextResponse.json({ error: "suggestions_fetch_failed" }, { status });
  }
}
