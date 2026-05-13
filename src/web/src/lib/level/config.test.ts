import { describe, expect, it } from "vitest";

import { computeLevelProgress, getLevelInfo, LEVEL_CONFIG } from "./config";

describe("level/config", () => {
  it("getLevelInfo falls back to L1 for unknown level", () => {
    expect(getLevelInfo(99).level).toBe(1);
    expect(getLevelInfo(2).name).toBe(LEVEL_CONFIG[2]!.name);
  });

  it("computeLevelProgress at midpoint reports ~50%", () => {
    const start = "2026-04-01T00:00:00Z";
    const eligible = "2026-04-15T00:00:00Z"; // 14 days later
    const now = new Date("2026-04-08T00:00:00Z").getTime(); // 7 days in
    const p = computeLevelProgress(2, start, eligible, now);
    expect(p.percent).toBe(50);
    expect(p.daysElapsed).toBe(7);
    expect(p.daysRequired).toBe(14);
    expect(p.isEligible).toBe(false);
  });

  it("computeLevelProgress past eligible flags isEligible + caps percent", () => {
    const start = "2026-04-01T00:00:00Z";
    const eligible = "2026-04-08T00:00:00Z";
    const now = new Date("2026-05-01T00:00:00Z").getTime();
    const p = computeLevelProgress(1, start, eligible, now);
    expect(p.percent).toBe(100);
    expect(p.isEligible).toBe(true);
  });
});
