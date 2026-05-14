// PHASE-19b — CSP builder smoke tests.
import { describe, expect, it } from "vitest";

import { buildCsp, generateNonce } from "./csp";

describe("buildCsp", () => {
  it("uses strict-dynamic + nonce in production", () => {
    const csp = buildCsp({
      nonce: "abc123",
      isDev: false,
      backendUrl: "https://api.example.com",
      wsUrl: "wss://api.example.com",
    });
    expect(csp).toContain("'nonce-abc123'");
    expect(csp).toContain("'strict-dynamic'");
    expect(csp).toContain("connect-src 'self' https://api.example.com wss://api.example.com");
    expect(csp).toContain("frame-ancestors 'none'");
    expect(csp).toContain("upgrade-insecure-requests");
  });

  it("relaxes in development for HMR", () => {
    const csp = buildCsp({ nonce: "abc", isDev: true });
    expect(csp).toContain("'unsafe-eval'");
    expect(csp).toContain("ws:");
    expect(csp).not.toContain("'strict-dynamic'");
  });

  it("omits empty backend/ws origins cleanly", () => {
    const csp = buildCsp({ nonce: "abc", isDev: false });
    // Should not have trailing spaces or empty list members.
    expect(csp).toMatch(/connect-src 'self'(;| )/);
  });
});

describe("generateNonce", () => {
  it("emits unique URL-safe base64 nonces", () => {
    const a = generateNonce();
    const b = generateNonce();
    expect(a).not.toEqual(b);
    expect(a).toMatch(/^[A-Za-z0-9_-]+$/);
    expect(a.length).toBeGreaterThanOrEqual(20);
  });
});
