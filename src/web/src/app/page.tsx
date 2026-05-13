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

    void (async () => {
      let target = "/sign-in";
      try {
        const res = await fetch("/api/auth/me", {
          credentials: "include",
          cache: "no-store",
          signal: AbortSignal.timeout(5000),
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
        if (!cancelled) router.replace(target);
      }, wait);
    })();

    return () => {
      cancelled = true;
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
        <p className="mt-1 text-sm text-muted-foreground">Verified internal community</p>
      </div>
      <Loader2 className="h-8 w-8 animate-spin text-brand" aria-hidden />
      <p className="text-sm text-muted-foreground">{statusText}</p>
    </main>
  );
}
