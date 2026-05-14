// PUT /api/account/nickname — change nickname (BE enforces 30-day cooldown + uniqueness).
import { NextResponse, type NextRequest } from "next/server";
import { z } from "zod";

import { BackendError, callBackend } from "@/lib/auth/backend";
import { COOKIE_SESSION } from "@/lib/auth/cookies";

import type { NicknameChangeResponse } from "@/hooks/use-account";

export const runtime = "nodejs";

const ENABLE_BACKEND = process.env.BACKEND_SETTINGS_READY === "1";

// Mirror backend constraint: 3..32 chars, alphanum + underscore + dot.
// Client-side PII regex blocks email/phone in nickname.
const NICKNAME_RE = /^[\p{L}\p{N}._-]{3,32}$/u;
const PII_PHONE = /(?:\+?\d[\d\s.-]{7,}\d)/;
const PII_EMAIL = /[\w.+-]+@[\w-]+\.[\w.-]+/;

const NicknameSchema = z.object({
  nickname: z
    .string()
    .refine((s) => NICKNAME_RE.test(s), { message: "nickname_invalid_format" })
    .refine((s) => !PII_PHONE.test(s) && !PII_EMAIL.test(s), {
      message: "nickname_contains_pii",
    }),
});

export async function PUT(request: NextRequest) {
  const session = request.cookies.get(COOKIE_SESSION)?.value;
  if (!session) return NextResponse.json({ error: "no_session" }, { status: 401 });

  let body;
  try {
    body = NicknameSchema.parse(await request.json());
  } catch (err) {
    const message =
      err instanceof z.ZodError ? err.issues[0]?.message ?? "invalid_body" : "invalid_body";
    return NextResponse.json({ error: message }, { status: 400 });
  }

  if (!ENABLE_BACKEND) {
    const mock: NicknameChangeResponse = {
      status: "ok",
      next_change_allowed_at: new Date(Date.now() + 30 * 24 * 60 * 60 * 1000).toISOString(),
    };
    return NextResponse.json(mock);
  }

  try {
    const data = await callBackend<NicknameChangeResponse>({
      path: "/api/v1/account/nickname",
      method: "PUT",
      bearer: session,
      body,
    });
    return NextResponse.json(data);
  } catch (err) {
    if (err instanceof BackendError) {
      return NextResponse.json(
        { error: err.body?.error ?? "nickname_change_failed" },
        { status: err.status },
      );
    }
    return NextResponse.json({ error: "nickname_change_failed" }, { status: 500 });
  }
}
