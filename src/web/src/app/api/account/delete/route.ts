// POST /api/account/delete — irreversible-after-grace delete (30-day grace per BE policy).
// Requires explicit phrase confirmation; FE is only a guard, BE is canonical.
import { NextResponse, type NextRequest } from "next/server";
import { z } from "zod";

import { BackendError, callBackend } from "@/lib/auth/backend";
import { clearAuthCookies, COOKIE_SESSION } from "@/lib/auth/cookies";

import type { DeleteResponse } from "@/hooks/use-account";

export const runtime = "nodejs";

const ENABLE_BACKEND = process.env.BACKEND_SETTINGS_READY === "1";
const DELETE_PHRASE = "XOÁ TÀI KHOẢN";

const DeleteSchema = z.object({
  confirmation: z.string().refine((s) => s === DELETE_PHRASE, {
    message: "confirmation_mismatch",
  }),
});

export async function POST(request: NextRequest) {
  const session = request.cookies.get(COOKIE_SESSION)?.value;
  if (!session) return NextResponse.json({ error: "no_session" }, { status: 401 });

  try {
    DeleteSchema.parse(await request.json());
  } catch (err) {
    const message =
      err instanceof z.ZodError ? err.issues[0]?.message ?? "invalid_body" : "invalid_body";
    return NextResponse.json({ error: message }, { status: 400 });
  }

  let backendResp: DeleteResponse;
  if (!ENABLE_BACKEND) {
    backendResp = {
      status: "ok",
      scheduled_deletion_at: new Date(Date.now() + 30 * 24 * 60 * 60 * 1000).toISOString(),
    };
  } else {
    try {
      backendResp = await callBackend<DeleteResponse>({
        path: "/api/v1/account/delete",
        method: "POST",
        bearer: session,
      });
    } catch (err) {
      if (err instanceof BackendError) {
        return NextResponse.json(
          { error: err.body?.error ?? "delete_failed" },
          { status: err.status },
        );
      }
      return NextResponse.json({ error: "delete_failed" }, { status: 500 });
    }
  }

  const res = NextResponse.json(backendResp);
  clearAuthCookies(res);
  return res;
}
