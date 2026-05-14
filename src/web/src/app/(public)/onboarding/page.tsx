// SCR-02 — Onboarding walkthrough (3 pages, no API calls).
"use client";

import { useRouter } from "next/navigation";
import { useTranslations } from "next-intl";
import { useEffect, useState } from "react";

import { Button } from "@/components/ui/button";
import { cn } from "@/lib/utils";

// PHASE-19-fe-sec: version key so future onboarding revisions force re-show.
const ONBOARDING_DONE_KEY = "pld_onboarding_done_v2";
const PAGE_COUNT = 3;

export default function OnboardingPage() {
  const router = useRouter();
  const t = useTranslations("onboarding");
  const tCommon = useTranslations("common");
  const [page, setPage] = useState(0);

  useEffect(() => {
    if (typeof window !== "undefined" && window.localStorage.getItem(ONBOARDING_DONE_KEY) === "true") {
      router.replace("/sign-in");
    }
  }, [router]);

  function complete() {
    try {
      window.localStorage.setItem(ONBOARDING_DONE_KEY, "true");
    } catch {
      /* ignore quota / disabled storage */
    }
    router.replace("/sign-in");
  }

  const titleKey = (`page${page + 1}Title`) as `page${1 | 2 | 3}Title`;
  const descKey = (`page${page + 1}Description`) as `page${1 | 2 | 3}Description`;
  const isLast = page === PAGE_COUNT - 1;

  return (
    <section className="flex flex-col gap-8 text-center">
      <div className="space-y-3">
        <h1 className="text-2xl font-semibold tracking-tight">{t(titleKey)}</h1>
        <p className="text-sm text-muted-foreground">{t(descKey)}</p>
      </div>

      <div className="flex justify-center gap-2" aria-label={`Page ${page + 1} of ${PAGE_COUNT}`}>
        {Array.from({ length: PAGE_COUNT }).map((_, i) => (
          <span
            key={i}
            className={cn(
              "h-2 w-2 rounded-full transition-colors",
              i === page ? "bg-brand" : "bg-muted",
            )}
            aria-current={i === page ? "step" : undefined}
          />
        ))}
      </div>

      <div className="flex items-center justify-between gap-3">
        {page > 0 ? (
          <Button variant="ghost" onClick={() => setPage((p) => Math.max(0, p - 1))}>
            {tCommon("back")}
          </Button>
        ) : (
          <Button variant="ghost" onClick={complete}>
            {t("skip")}
          </Button>
        )}

        {isLast ? (
          <Button onClick={complete}>{t("getStarted")}</Button>
        ) : (
          <Button onClick={() => setPage((p) => Math.min(PAGE_COUNT - 1, p + 1))}>
            {t("next")}
          </Button>
        )}
      </div>
    </section>
  );
}
