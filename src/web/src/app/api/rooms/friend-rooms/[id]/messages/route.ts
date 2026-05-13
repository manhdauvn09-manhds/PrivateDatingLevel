// /api/rooms/friend-rooms/[id]/messages
//   GET  → list messages (limit ≤ 100, offset ≥ 0)
//   POST → send message ({ content, content_type?, reply_to_id? })
import { NextResponse, type NextRequest } from "next/server";

import { BackendError, callBackend } from "@/lib/auth/backend";
import { COOKIE_SESSION } from "@/lib/auth/cookies";

export const runtime = "nodejs";

const ROOM_ID_RE = /^[A-Za-z0-9_-]{6,64}$/;
const MAX_MESSAGE_LEN = 2_000;
const ALLOWED_CONTENT_TYPES = new Set(["text", "image", "voice", "voice_note", "system", "icebreaker_answer", "sticker"]);

export interface MessageEntity {
  message_id: string;
  room_id: string;
  sender_id: string;
  content: string;
  content_type: string;
  is_pii_flagged: boolean;
  reply_to_id?: string;
  is_deleted: boolean;
  created_at: string;
}

export interface MessageList {
  messages: MessageEntity[];
  total: number;
}

interface SendBody {
  content: string;
  content_type?: string;
  reply_to_id?: string;
}

export async function GET(
  request: NextRequest,
  { params }: { params: { id: string } },
) {
  const session = request.cookies.get(COOKIE_SESSION)?.value;
  if (!session) return NextResponse.json({ error: "no_session" }, { status: 401 });
  if (!ROOM_ID_RE.test(params.id)) {
    return NextResponse.json({ error: "invalid_room_id" }, { status: 400 });
  }
  const url = new URL(request.url);
  const limit = Math.min(100, Math.max(1, Number(url.searchParams.get("limit") ?? 50) || 50));
  const offset = Math.max(0, Number(url.searchParams.get("offset") ?? 0) || 0);
  try {
    const data = await callBackend<MessageList>({
      path: `/api/v1/friend-rooms/${encodeURIComponent(params.id)}/messages?limit=${limit}&offset=${offset}`,
      method: "GET",
      bearer: session,
    });
    return NextResponse.json(data);
  } catch (err) {
    const status = err instanceof BackendError ? err.status : 500;
    return NextResponse.json({ error: "messages_fetch_failed" }, { status });
  }
}

export async function POST(
  request: NextRequest,
  { params }: { params: { id: string } },
) {
  const session = request.cookies.get(COOKIE_SESSION)?.value;
  if (!session) return NextResponse.json({ error: "no_session" }, { status: 401 });
  if (!ROOM_ID_RE.test(params.id)) {
    return NextResponse.json({ error: "invalid_room_id" }, { status: 400 });
  }
  let body: SendBody;
  try {
    body = (await request.json()) as SendBody;
  } catch {
    return NextResponse.json({ error: "invalid_body" }, { status: 400 });
  }
  const content = (body.content ?? "").trim();
  if (!content) return NextResponse.json({ error: "empty_content" }, { status: 400 });
  if (content.length > MAX_MESSAGE_LEN) {
    return NextResponse.json({ error: "message_too_long" }, { status: 400 });
  }
  const content_type =
    body.content_type && ALLOWED_CONTENT_TYPES.has(body.content_type)
      ? body.content_type
      : "text";

  try {
    const data = await callBackend<MessageEntity, SendBody>({
      path: `/api/v1/friend-rooms/${encodeURIComponent(params.id)}/messages`,
      method: "POST",
      bearer: session,
      body: { content, content_type, reply_to_id: body.reply_to_id },
    });
    return NextResponse.json(data, { status: 201 });
  } catch (err) {
    if (err instanceof BackendError) {
      return NextResponse.json(
        { error: err.body?.error ?? "send_failed", message: err.body?.message },
        { status: err.status },
      );
    }
    return NextResponse.json({ error: "send_failed" }, { status: 500 });
  }
}
