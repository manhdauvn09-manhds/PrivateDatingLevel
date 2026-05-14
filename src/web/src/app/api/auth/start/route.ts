// GET /api/auth/start
// Generates PKCE verifier+challenge + state, persists them in short-lived
// httpOnly cookies, then 302-redirects the browser to the SSO authorize URL.
import { NextResponse, type NextRequest } from "next/server";

import {
  COOKIE_OIDC_STATE,
  COOKIE_PKCE,
  COOKIE_SECURE,
} from "@/lib/auth/cookies";
import {
  generateCodeChallenge,
  generateCodeVerifier,
  generateState,
} from "@/lib/auth/pkce";

export const runtime = "nodejs";

export async function GET(request: NextRequest) {
  const authorizeUrl = process.env.OIDC_AUTHORIZE_URL;
  const clientId = process.env.OIDC_CLIENT_ID;
  const redirectUri = process.env.OIDC_REDIRECT_URI;
  const scope = process.env.OIDC_SCOPE ?? "openid profile email";

  if (!authorizeUrl || !clientId || !redirectUri) {
    return NextResponse.json(
      { error: "oidc_not_configured" },
      { status: 503 },
    );
  }

  const verifier = generateCodeVerifier();
  const challenge = await generateCodeChallenge(verifier);
  const state = generateState();

  const url = new URL(authorizeUrl);
  url.searchParams.set("client_id", clientId);
  url.searchParams.set("redirect_uri", redirectUri);
  url.searchParams.set("response_type", "code");
  url.searchParams.set("scope", scope);
  url.searchParams.set("code_challenge", challenge);
  url.searchParams.set("code_challenge_method", "S256");
  url.searchParams.set("state", state);

  // PHASE-19-fe-sec: open-redirect hardening. Only accept same-origin paths.
  //  - reject "//evil.com" (protocol-relative)
  //  - reject "/\evil.com" / backslash trick (some browsers normalise)
  //  - reject anything that decodes to "://" after URL-decode
  const next = request.nextUrl.searchParams.get("next");
  if (
    next &&
    next.startsWith("/") &&
    !next.startsWith("//") &&
    !next.startsWith("/\\") &&
    !decodeURIComponent(next).includes("://")
  ) {
    // Stash post-login destination in the state cookie payload.
    url.searchParams.set("state", `${state}.${encodeURIComponent(next)}`);
  }

  const res = NextResponse.redirect(url);
  const fiveMinutes = 5 * 60;
  res.cookies.set({
    name: COOKIE_PKCE,
    value: verifier,
    httpOnly: true,
    secure: COOKIE_SECURE,
    sameSite: "lax",
    path: "/api/auth",
    maxAge: fiveMinutes,
  });
  res.cookies.set({
    name: COOKIE_OIDC_STATE,
    value: state,
    httpOnly: true,
    secure: COOKIE_SECURE,
    sameSite: "lax",
    path: "/api/auth",
    maxAge: fiveMinutes,
  });
  return res;
}
