import { describe, expect, it, beforeEach } from "vitest";

import { useUIStore } from "./ui-store";

describe("useUIStore", () => {
  beforeEach(() => {
    // Reset between tests so persisted state doesn't leak.
    window.localStorage.clear();
    useUIStore.setState({ theme: "dark", locale: "vi", sidebarCollapsed: false });
  });

  it("defaults to dark theme + Vietnamese locale", () => {
    const s = useUIStore.getState();
    expect(s.theme).toBe("dark");
    expect(s.locale).toBe("vi");
  });

  it("setTheme persists to localStorage", () => {
    useUIStore.getState().setTheme("light");
    expect(useUIStore.getState().theme).toBe("light");
    const raw = window.localStorage.getItem("pld_ui");
    expect(raw).toBeTruthy();
    expect(JSON.parse(raw!).state.theme).toBe("light");
  });

  it("toggleSidebar flips the boolean", () => {
    expect(useUIStore.getState().sidebarCollapsed).toBe(false);
    useUIStore.getState().toggleSidebar();
    expect(useUIStore.getState().sidebarCollapsed).toBe(true);
    useUIStore.getState().toggleSidebar();
    expect(useUIStore.getState().sidebarCollapsed).toBe(false);
  });
});
