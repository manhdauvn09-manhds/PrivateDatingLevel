import { describe, expect, it } from "vitest";

import { formatDuration, VOICE_CALL_MAX_MS, VOICE_NOTE_MAX_MS } from "./index";

describe("voice/formatDuration", () => {
  it("formats zero", () => {
    expect(formatDuration(0)).toBe("00:00");
  });
  it("formats sub-minute", () => {
    expect(formatDuration(7_300)).toBe("00:07");
  });
  it("formats over a minute", () => {
    expect(formatDuration(83_000)).toBe("01:23");
  });
  it("clamps very large values", () => {
    expect(formatDuration(999_999_999)).toBe("99:59");
  });
  it("constants are sane", () => {
    expect(VOICE_NOTE_MAX_MS).toBe(60_000);
    expect(VOICE_CALL_MAX_MS).toBe(30 * 60_000);
  });
});
