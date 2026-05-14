"use client";

import { Moon, Sun } from "lucide-react";
import { useTranslations } from "next-intl";

import { useUIStore } from "@/stores/ui-store";

import { IncomingRequestsBadge } from "./incoming-requests-badge";
import { NotificationsBadge } from "./notifications-badge";

export function Topbar() {
  const t = useTranslations("nav");
  const tt = useTranslations("theme");
  const theme = useUIStore((s) => s.theme);
  const setTheme = useUIStore((s) => s.setTheme);
  const next = theme === "dark" ? "light" : "dark";

  return (
    <header className="sticky top-0 z-20 flex h-14 items-center justify-between border-b border-border bg-background/85 px-4 backdrop-blur md:px-8">
      <div className="flex items-center gap-2">
        <span aria-hidden className="inline-block h-6 w-6 rounded-md bg-primary" />
        <span className="text-sm font-semibold">PrivateLevelUp</span>
      </div>
      <div className="flex items-center gap-2 text-xs text-muted-foreground">
        <IncomingRequestsBadge />
        <NotificationsBadge />
        <button
          type="button"
          onClick={() => setTheme(next)}
          className="inline-flex items-center gap-1 rounded-md border border-border px-2 py-1 hover:bg-accent"
          aria-label={`${tt("label")} (${tt(next)})`}
          title={`${tt("label")} → ${tt(next)}`}
        >
          {theme === "dark" ? (
            <Sun className="h-3.5 w-3.5" aria-hidden />
          ) : (
            <Moon className="h-3.5 w-3.5" aria-hidden />
          )}
          <span>{tt(next)}</span>
        </button>
        <span className="hidden md:inline">{t("settings")}</span>
      </div>
    </header>
  );
}
