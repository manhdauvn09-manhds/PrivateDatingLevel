// Centralised cookie names + helpers used by every BFF auth route.
// All session/refresh cookies are httpOnly and never readable by JS.
// `pld_status` is intentionally JS-readable so middleware (Edge runtime)
// and client UI can branch on user status without decoding the JWT.
import type { ResponseCookies } from "next/dist/compiled/@edge-runtime/cookies";
import type { NextResponse } from "next/server";

export const COOKIE_SESSION = "pld_session";
export const COOKIE_REFRESH = "pld_refresh";
export const COOKIE_STATUS = "pld_status";
export const COOKIE_PKCE = "pld_pkce";
export const COOKIE_OIDC_STATE = "pld_oidc_state";
/** JS-readable flag synced from BE on /api/auth/me so middleware can gate /admin/* in Edge runtime. */
export const COOKIE_ADMIN = "pld_admin";

const isProd = process.env.APP_ENV === "production";
export const COOKIE_SECURE = process.env.COOKIE_SECURE === "true" || isProd;

export type UserStatusValue = "new" | "verified" | "pending" | "deactivated";

interface SetSessionInput {
  accessToken: string;
  refreshToken: string;
  expiresAt: string;
  status: UserStatusValue;
}

/** Apply the standard auth cookie set after a successful login/refresh. */
export function setSessionCookies(res: NextResponse, input: SetSessionInput): void {
  const cookies = res.cookies as unknown as ResponseCookies;
  const expires = new Date(input.expiresAt);
  // Refresh cookie outlives access by design (rotation handled by backend).
  const refreshExpires = new Date(Date.now() + 30 * 24 * 60 * 60 * 1000);

  cookies.set({
    name: COOKIE_SESSION,
    value: input.accessToken,
    httpOnly: true,
    secure: COOKIE_SECURE,
    sameSite: "lax",
    path: "/",
    expires,
  });
  cookies.set({
    name: COOKIE_REFRESH,
    value: input.refreshToken,
    httpOnly: true,
    secure: COOKIE_SECURE,
    // PHASE-19-sec4: Strict — refresh token never rides cross-site requests.
    // BFF refresh is same-origin only, so Strict has no UX cost.
    sameSite: "strict",
    // Scope the refresh token to BFF auth routes only — it never needs to
    // travel anywhere else.
    path: "/api/auth",
    expires: refreshExpires,
  });
  cookies.set({
    name: COOKIE_STATUS,
    value: input.status,
    httpOnly: false,
    secure: COOKIE_SECURE,
    sameSite: "lax",
    path: "/",
    expires: refreshExpires,
  });
}

/** Wipe every auth cookie (logout / 401 fallback). */
export function clearAuthCookies(res: NextResponse): void {
  const cookies = res.cookies as unknown as ResponseCookies;
  for (const name of [COOKIE_SESSION, COOKIE_REFRESH, COOKIE_STATUS, COOKIE_PKCE, COOKIE_OIDC_STATE, COOKIE_ADMIN]) {
    cookies.set({
      name,
      value: "",
      httpOnly: name !== COOKIE_STATUS,
      secure: COOKIE_SECURE,
      sameSite: "lax",
      path: name === COOKIE_REFRESH || name === COOKIE_PKCE || name === COOKIE_OIDC_STATE ? "/api/auth" : "/",
      maxAge: 0,
    });
  }
}
