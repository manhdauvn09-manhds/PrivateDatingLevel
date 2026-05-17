// SCR-01 — Splash. Calls /api/auth/me, observes a minimum 1.5s display, then
// routes the browser based on the returned user status.
"use client";

import { Loader2 } from "lucide-react";
import { useRouter } from "next/navigation";
import { useTranslations } from "next-intl";
import { useEffect, useState } from "react";

interface MeResponse {
  authenticated: boolean;
  status?: "new" | "verified" | "pending" | "deactivated";
}

const MIN_DISPLAY_MS = 1500;

function nextRoute(me: MeResponse): string {
  if (!me.authenticated) return "/onboarding";
  switch (me.status) {
    case "verified":
      return "/home";
    case "new":
      return "/profile/setup/1";
    case "pending":
      return "/verification";
    case "deactivated":
      return "/account/deactivated";
    default:
      return "/sign-in";
  }
}

export default function SplashPage() {
  const router = useRouter();
  const t = useTranslations("common");
  const [statusText, setStatusText] = useState(t("loading"));

  useEffect(() => {
    const startedAt = Date.now();
    let cancelled = false;

    // Hard ceiling — no matter what (fetch hangs, router.replace silently
    // fails, SW intercepts, etc) the splash MUST exit within 4s. Previous
    // version could stick indefinitely on a "Đang tải…" screen if the
    // navigation router didn't actually navigate.
    const hardTimeout = setTimeout(() => {
      if (!cancelled) {
        cancelled = true;
        window.location.replace("/onboarding");
      }
    }, 4000);

    void (async () => {
      let target = "/onboarding";
      try {
        const res = await fetch("/api/auth/me", {
          credentials: "include",
          cache: "no-store",
          signal: AbortSignal.timeout(3000),
        });
        if (res.ok) {
          target = nextRoute((await res.json()) as MeResponse);
        }
      } catch {
        setStatusText(t("error"));
        target = "/sign-in";
      }

      const elapsed = Date.now() - startedAt;
      const wait = Math.max(0, MIN_DISPLAY_MS - elapsed);
      setTimeout(() => {
        if (cancelled) return;
        cancelled = true;
        clearTimeout(hardTimeout);
        // Use window.location.replace as a more reliable exit than
        // router.replace — if the SW or any middleware shim throws inside
        // the Next.js router pipeline, full-page navigation still works.
        window.location.replace(target);
      }, wait);
    })();

    return () => {
      cancelled = true;
      clearTimeout(hardTimeout);
    };
  }, [router, t]);

  return (
    <main
      className="flex min-h-screen flex-col items-center justify-center gap-6 bg-background px-6"
      role="status"
      aria-live="polite"
    >
      <div className="text-center">
        <h1 className="text-4xl font-bold tracking-tight">
          Private<span className="text-brand">LevelUp</span>
        </h1>
        <p className="mt-1 text-sm text-muted-foreground">Hẹn hò có chiều sâu</p>
      </div>
      <Loader2 className="h-8 w-8 animate-spin text-brand" aria-hidden />
      <p className="text-sm text-muted-foreground">{statusText}</p>
      {/* Defensive escape hatch — if the redirect somehow never fires (mid
         deploy + cached HTML + SW edge cases), give the user a manual way
         out instead of an indefinite loading spinner. */}
      <a href="/sign-in" className="text-xs text-muted-foreground underline">
        Trang chủ không tự chuyển? Bấm vào đây
      </a>
    </main>
  );
}
