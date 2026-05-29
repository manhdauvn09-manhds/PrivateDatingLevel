import { describe, expect, it } from "vitest";

import { decideRedirect, isPublicPrefix } from "./decide-redirect";

describe("decideRedirect", () => {
  it("ignores BFF + Next internals via isPublicPrefix", () => {
    expect(isPublicPrefix("/api/auth/start")).toBe(true);
    expect(isPublicPrefix("/_next/static/chunks/x.js")).toBe(true);
    expect(isPublicPrefix("/home")).toBe(false);
  });

  it("redirects unauthenticated users away from protected routes", () => {
    expect(
      decideRedirect({ pathname: "/home", hasSession: false, status: null }),
    ).toBe("/sign-in");
  });

  it("lets unauthenticated users see public pages", () => {
    expect(
      decideRedirect({ pathname: "/", hasSession: false, status: null }),
    ).toBeNull();
    expect(
      decideRedirect({ pathname: "/sign-in", hasSession: false, status: null }),
    ).toBeNull();
    expect(
      decideRedirect({ pathname: "/onboarding", hasSession: false, status: null }),
    ).toBeNull();
  });

  it("forces deactivated users to /account/deactivated", () => {
    expect(
      decideRedirect({ pathname: "/home", hasSession: true, status: "deactivated" }),
    ).toBe("/account/deactivated");
  });

  // PHASE-21: Gmail-only signup removed the HR-approval gate, so `pending` no
  // longer forces a redirect to /verification — the user navigates freely.
  it("does not force pending users to /verification (PHASE-21)", () => {
    expect(
      decideRedirect({ pathname: "/home", hasSession: true, status: "pending" }),
    ).toBeNull();
  });

  it("sends verified users away from /sign-in to /home", () => {
    expect(
      decideRedirect({ pathname: "/sign-in", hasSession: true, status: "verified" }),
    ).toBe("/home");
  });

  it("sends new users to profile setup", () => {
    expect(
      decideRedirect({ pathname: "/sign-in", hasSession: true, status: "new" }),
    ).toBe("/profile/setup/1");
  });

  it("returns null when authenticated and on the right page", () => {
    expect(
      decideRedirect({ pathname: "/home", hasSession: true, status: "verified" }),
    ).toBeNull();
  });

  it("lets pending users open /verification/reverify (state-neutral)", () => {
    expect(
      decideRedirect({ pathname: "/verification/reverify", hasSession: true, status: "pending" }),
    ).toBeNull();
  });

  it("lets verified users open /verification freely", () => {
    expect(
      decideRedirect({ pathname: "/verification", hasSession: true, status: "verified" }),
    ).toBeNull();
  });

  it("locks `new` users into the profile setup wizard", () => {
    expect(
      decideRedirect({ pathname: "/home", hasSession: true, status: "new" }),
    ).toBe("/profile/setup/1");
    expect(
      decideRedirect({ pathname: "/profile/setup/2", hasSession: true, status: "new" }),
    ).toBeNull();
  });

  // PHASE-17c admin gate
  it("/admin/sign-in is reachable to non-admins (so they can authenticate)", () => {
    expect(
      decideRedirect({
        pathname: "/admin/sign-in",
        hasSession: false,
        status: null,
      }),
    ).toBe("/sign-in");
    expect(
      decideRedirect({
        pathname: "/admin/sign-in",
        hasSession: true,
        status: "verified",
        isAdmin: false,
      }),
    ).toBeNull();
  });

  it("non-admin authenticated users get bounced from /admin pages to /home", () => {
    expect(
      decideRedirect({
        pathname: "/admin/reports",
        hasSession: true,
        status: "verified",
        isAdmin: false,
      }),
    ).toBe("/home");
  });

  it("admin user can open /admin/* freely", () => {
    expect(
      decideRedirect({
        pathname: "/admin/reports",
        hasSession: true,
        status: "verified",
        isAdmin: true,
      }),
    ).toBeNull();
  });

  it("admin pages redirect to /admin/sign-in when no session", () => {
    expect(
      decideRedirect({
        pathname: "/admin/reports",
        hasSession: false,
        status: null,
      }),
    ).toBe("/admin/sign-in");
  });
});
