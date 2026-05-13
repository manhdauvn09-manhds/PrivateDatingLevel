import { describe, expect, it } from "vitest";

import { generateCodeChallenge, generateCodeVerifier, generateState } from "./pkce";

describe("PKCE helpers", () => {
  it("generates URL-safe verifiers of the expected length", () => {
    const v = generateCodeVerifier();
    expect(v).toMatch(/^[A-Za-z0-9_-]+$/);
    // 32 random bytes → 43 base64url chars.
    expect(v.length).toBeGreaterThanOrEqual(43);
  });

  it("derives a deterministic SHA-256 challenge per RFC 7636", async () => {
    const verifier = "dBjftJeZ4CVP-mB92K27uhbUJU1p1r_wW1gFWFOEjXk";
    const challenge = await generateCodeChallenge(verifier);
    expect(challenge).toBe("E9Melhoa2OwvFrEMTJguCHaoeK1t8URWbuGJSstw-cM");
  });

  it("emits state tokens that are URL-safe", () => {
    expect(generateState()).toMatch(/^[A-Za-z0-9_-]+$/);
  });
});
