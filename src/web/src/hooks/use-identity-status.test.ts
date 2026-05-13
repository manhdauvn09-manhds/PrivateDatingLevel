import { describe, expect, it } from "vitest";

import { isReverificationDue } from "./use-identity-status";

describe("isReverificationDue", () => {
  it("returns false when there is no data", () => {
    expect(isReverificationDue(undefined)).toBe(false);
  });

  it("returns false when the due date is in the future", () => {
    const future = new Date(Date.now() + 60_000).toISOString();
    expect(
      isReverificationDue({
        status: "verified",
        last_verified_at: new Date().toISOString(),
        next_verification_due_at: future,
        message: "ok",
      }),
    ).toBe(false);
  });

  it("returns true when the due date has passed", () => {
    const past = new Date(Date.now() - 60_000).toISOString();
    expect(
      isReverificationDue({
        status: "verified",
        last_verified_at: new Date(Date.now() - 200 * 86400_000).toISOString(),
        next_verification_due_at: past,
        message: "ok",
      }),
    ).toBe(true);
  });
});
