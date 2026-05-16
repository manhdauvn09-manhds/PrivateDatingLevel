// Pure decision helper used by the Edge middleware. Kept side-effect free so it
// can be unit tested without spinning up a Next.js runtime.

export type UserStatus = "new" | "verified" | "pending" | "deactivated";

export interface RedirectInput {
  pathname: string;
  hasSession: boolean;
  status: UserStatus | null;
  /** PHASE-17c: gate /admin/* — true when `pld_admin === "1"`. */
  isAdmin?: boolean;
}

/** Public routes that never require an authenticated session. */
export const PUBLIC_PATHS = new Set<string>([
  "/", // splash
  "/sign-in",
  "/onboarding",
]);

/** Path prefixes (BFF + Next internals + static) that the middleware ignores. */
export const PUBLIC_PREFIXES = ["/api/auth", "/_next", "/favicon", "/fonts", "/images"];

/** Routes a user is allowed to reach while their account is in a special state. */
const STATE_ROUTES = {
  pending: "/verification",
  deactivated: "/account/deactivated",
} as const;

/**
 * State pages that an authenticated user can navigate to regardless of their
 * status (so e.g. a verified user can still review their verification screen
 * or trigger a manual reverify).
 */
const STATE_NEUTRAL_PATHS = new Set<string>([
  "/verification",
  "/verification/reverify",
  "/account/deactivated",
]);

export function isPublicPrefix(pathname: string): boolean {
  return PUBLIC_PREFIXES.some((p) => pathname.startsWith(p));
}

/**
 * Returns the absolute path to redirect to, or `null` when the request is fine.
 * The caller (`middleware.ts`) is responsible for converting that to a `NextResponse`.
 */
export function decideRedirect(input: RedirectInput): string | null {
  const { pathname, hasSession, status, isAdmin = false } = input;

  if (isPublicPrefix(pathname)) return null;

  // PHASE-17c: admin gate. /admin/sign-in is reachable to non-admins so they can
  // authenticate. Other /admin/* paths require pld_admin=1, else redirect home
  // (deliberately not 404 — middleware can't render arbitrary status without a
  // page; redirect keeps it consistent with the rest of the app).
  if (pathname.startsWith("/admin") && pathname !== "/admin/sign-in") {
    if (!hasSession) return "/admin/sign-in";
    if (!isAdmin) return "/home";
  }

  // Unauthenticated user → only the splash/sign-in/onboarding pages are reachable.
  if (!hasSession) {
    return PUBLIC_PATHS.has(pathname) ? null : "/sign-in";
  }

  // Authenticated but in a special state → force them to the matching screen.
  if (status === "deactivated" && pathname !== STATE_ROUTES.deactivated) {
    return STATE_ROUTES.deactivated;
  }
  // PHASE-21: Gmail-only sign-up — no HR-approval gate. The `pending` status
  // is left in the type union so reverification flows can still surface it
  // contextually (e.g. an info banner), but it no longer forces a redirect
  // to /verification. Users with any non-deactivated status are free to
  // navigate the app once their profile setup is done.

  // Already-signed-in users hitting public auth routes go to /home.
  if (status === "verified" && (pathname === "/sign-in" || pathname === "/onboarding" || pathname === "/")) {
    return "/home";
  }
  if (status === "new" && (pathname === "/sign-in" || pathname === "/")) {
    return "/profile/setup/1";
  }
  // PHASE-08: incomplete profile — keep `new` users locked into the wizard.
  if (
    status === "new" &&
    !pathname.startsWith("/profile/setup") &&
    !STATE_NEUTRAL_PATHS.has(pathname) &&
    !PUBLIC_PATHS.has(pathname)
  ) {
    return "/profile/setup/1";
  }

  return null;
}
