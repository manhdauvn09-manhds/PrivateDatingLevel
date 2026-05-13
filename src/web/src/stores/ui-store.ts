// Zustand store for UI-only state (theme, sidebar collapsed, locale).
// Persisted to localStorage so the user's preferences survive reloads.
"use client";

import { create } from "zustand";
import { persist } from "zustand/middleware";

import { defaultLocale, type Locale } from "@/i18n/request";

export type Theme = "light" | "dark" | "system";

interface UIState {
  theme: Theme;
  locale: Locale;
  sidebarCollapsed: boolean;
  setTheme: (theme: Theme) => void;
  setLocale: (locale: Locale) => void;
  toggleSidebar: () => void;
}

export const useUIStore = create<UIState>()(
  persist(
    (set) => ({
      theme: "dark", // dark default per WEB_FRONTEND_DESIGN.md §3
      locale: defaultLocale,
      sidebarCollapsed: false,
      setTheme: (theme) => set({ theme }),
      setLocale: (locale) => set({ locale }),
      toggleSidebar: () => set((s) => ({ sidebarCollapsed: !s.sidebarCollapsed })),
    }),
    {
      name: "pld_ui",
      version: 1,
    },
  ),
);
