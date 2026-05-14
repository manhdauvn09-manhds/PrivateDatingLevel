import { NextResponse, type NextRequest } from "next/server";

import { COOKIE_ADMIN, COOKIE_SESSION, COOKIE_STATUS, type UserStatusValue } from "@/lib/auth/cookies";
import { decideRedirect, type UserStatus } from "@/lib/auth/decide-redirect";

export function middleware(request: NextRequest) {
  const { pathname, search } = request.nextUrl;

  const session = request.cookies.get(COOKIE_SESSION)?.value;
  const statusRaw = request.cookies.get(COOKIE_STATUS)?.value as UserStatusValue | undefined;
  const adminFlag = request.cookies.get(COOKIE_ADMIN)?.value === "1";

  const status: UserStatus | null = statusRaw ?? null;
  const target = decideRedirect({
    pathname,
    hasSession: Boolean(session),
    status,
    isAdmin: adminFlag,
  });

  if (!target || target === pathname) return NextResponse.next();

  const url = request.nextUrl.clone();
  url.pathname = target;
  url.search = "";
  // When forcing /sign-in, remember where the user wanted to go so we can
  // bring them back after a successful login.
  if (target === "/sign-in" && pathname !== "/sign-in") {
    url.searchParams.set("next", pathname + search);
  }
  return NextResponse.redirect(url);
}

export const config = {
  // Skip Next.js internals + static assets so the middleware bundle stays small.
  matcher: ["/((?!_next/static|_next/image|favicon.ico).*)"],
};
