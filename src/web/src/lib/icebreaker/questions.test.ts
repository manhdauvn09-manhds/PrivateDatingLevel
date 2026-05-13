import { describe, expect, it } from "vitest";

import { ICEBREAKERS, pickIcebreakers } from "./questions";

describe("icebreaker/questions", () => {
  it("pickIcebreakers respects level filter (L1 only)", () => {
    const picked = pickIcebreakers(1, 50);
    expect(picked.length).toBe(ICEBREAKERS.filter((q) => q.levelMin === 1).length);
    expect(picked.every((q) => q.levelMin <= 1)).toBe(true);
  });

  it("pickIcebreakers L2 includes both L1 and L2 questions", () => {
    const picked = pickIcebreakers(2, 50);
    expect(picked.length).toBe(ICEBREAKERS.length);
  });
});
