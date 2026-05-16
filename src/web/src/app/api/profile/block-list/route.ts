// PHASE-21 — BFF passthrough for the Block API.
//
// Replaces the original placeholder mock with real calls to profile-svc.
// The BFF only translates between the browser-facing shape (cookie auth +
// `userId` JSON) and the backend shape (bearer JWT + `userId`); the
// underlying contract is otherwise 1:1.
//
//   GET    /api/profile/block-list                → BlockListResponse
//   POST   /api/profile/block-list  { userId }    → { status: 'ok' }
//   DELETE /api/profile/block-list  { userId }    → { status: 'ok' }
//   DELETE /api/profile/block-list  { all: true } → { status: 'ok', cleared: N }
import { NextResponse, type NextRequest } from "next/server";

import { BackendError, callBackend } from "@/lib/auth/backend";
import { COOKIE_SESSION } from "@/lib/auth/cookies";

export const runtime = "nodejs";

interface BlockedUserBackend {
  id: string;
  nickname: string;
  avatar_type: string;
  avatar_key: string; // pre-signed URL when avatar_type === 'upload'
  blocked_at: string;
}

interface BlockListBackendResponse {
  data: BlockedUserBackend[];
  total: number;
}

// Map backend row to the shape the FE expects. The FE type
// (BlockedUser in use-block-list.ts) wants `avatar_url`, so we surface
// avatar_key under that name only when it's an upload (already pre-signed
// by profile-svc). Preset avatars are rendered by nickname on the FE.
function mapRow(r: BlockedUserBackend) {
  return {
    id: r.id,
    nickname: r.nickname,
    avatar_url: r.avatar_type === "upload" ? r.avatar_key : undefined,
    blocked_at: r.blocked_at,
  };
}

function readSession(req: NextRequest): string | null {
  return req.cookies.get(COOKIE_SESSION)?.value ?? null;
}

export async function GET(req: NextRequest) {
  const session = readSession(req);
  if (!session) return NextResponse.json({ error: "no_session" }, { status: 401 });
  try {
    const data = await callBackend<BlockListBackendResponse>({
      path: "/api/v1/profile/blocks",
      method: "GET",
      bearer: session,
    });
    return NextResponse.json({
      data: data.data.map(mapRow),
      total: data.total,
    });
  } catch (err) {
    const status = err instanceof BackendError ? err.status : 500;
    return NextResponse.json({ error: "block_list_failed" }, { status });
  }
}

export async function POST(req: NextRequest) {
  const session = readSession(req);
  if (!session) return NextResponse.json({ error: "no_session" }, { status: 401 });

  const body = (await req.json().catch(() => ({}))) as {
    userId?: string;
    source?: "manual" | "post_report";
  };
  if (!body.userId) {
    return NextResponse.json({ error: "missing_user_id" }, { status: 400 });
  }
  try {
    await callBackend<{ status: "ok" }>({
      path: "/api/v1/profile/blocks",
      method: "POST",
      bearer: session,
      body: { userId: body.userId, source: body.source ?? "manual" },
    });
    return NextResponse.json({ status: "ok" });
  } catch (err) {
    const status = err instanceof BackendError ? err.status : 500;
    return NextResponse.json({ error: "block_failed" }, { status });
  }
}

export async function DELETE(req: NextRequest) {
  const session = readSession(req);
  if (!session) return NextResponse.json({ error: "no_session" }, { status: 401 });

  const body = (await req.json().catch(() => ({}))) as { userId?: string; all?: boolean };
  if (!body.all && !body.userId) {
    return NextResponse.json({ error: "missing_user_id" }, { status: 400 });
  }
  try {
    const data = await callBackend<{ status: "ok"; cleared?: number }>({
      path: "/api/v1/profile/blocks",
      method: "DELETE",
      bearer: session,
      body,
    });
    return NextResponse.json(data);
  } catch (err) {
    const status = err instanceof BackendError ? err.status : 500;
    return NextResponse.json({ error: "unblock_failed" }, { status });
  }
}
