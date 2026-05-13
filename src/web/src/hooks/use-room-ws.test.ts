import { describe, expect, it } from "vitest";

import { buildWsUrl } from "./use-room-ws";

describe("buildWsUrl", () => {
  it("uses NEXT_PUBLIC_BACKEND_WS_URL when provided (trailing slash trimmed)", () => {
    const original = process.env.NEXT_PUBLIC_BACKEND_WS_URL;
    process.env.NEXT_PUBLIC_BACKEND_WS_URL = "ws://localhost:8083/";
    expect(buildWsUrl()).toBe("ws://localhost:8083/ws");
    process.env.NEXT_PUBLIC_BACKEND_WS_URL = original;
  });

  it("derives ws/wss from window.location when env not set", () => {
    const original = process.env.NEXT_PUBLIC_BACKEND_WS_URL;
    delete process.env.NEXT_PUBLIC_BACKEND_WS_URL;
    Object.defineProperty(window, "location", {
      writable: true,
      value: { protocol: "https:", host: "app.example.com" } as Location,
    });
    expect(buildWsUrl()).toBe("wss://app.example.com/ws");
    process.env.NEXT_PUBLIC_BACKEND_WS_URL = original;
  });
});
