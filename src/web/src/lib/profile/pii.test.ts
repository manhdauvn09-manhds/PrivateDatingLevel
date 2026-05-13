import { describe, expect, it } from "vitest";

import { containsPii, detectPii } from "./pii";

describe("detectPii", () => {
  it("flags emails", () => {
    expect(detectPii("hi user@example.com call me")).toBe("email");
  });
  it("flags phone numbers", () => {
    expect(detectPii("zalo 0901 234 567 nha")).toBe("phone");
    expect(detectPii("+84 90 123 4567")).toBe("phone");
  });
  it("flags URLs", () => {
    expect(detectPii("see https://t.me/me")).toBe("url");
    expect(detectPii("www.fb.com/me")).toBe("url");
  });
  it("returns null for clean text", () => {
    expect(detectPii("Hi I love coffee and books.")).toBeNull();
    expect(containsPii("ok")).toBe(false);
  });
});
