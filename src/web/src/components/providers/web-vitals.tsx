// PHASE-19-seo3 — Core Web Vitals reporter. Logs LCP/FID/CLS/INP/FCP/TTFB to
// the Web Vitals API hook. In prod, point `report` at /api/metrics or Sentry.
"use client";

import { useReportWebVitals } from "next/web-vitals";

interface Metric {
  id: string;
  name: string;
  value: number;
  rating?: "good" | "needs-improvement" | "poor";
  label?: string;
}

export function WebVitals() {
  useReportWebVitals((metric: Metric) => {
    if (process.env.NODE_ENV !== "production") {
      // eslint-disable-next-line no-console
      console.log(`[wv] ${metric.name}=${Math.round(metric.value)}ms (${metric.rating ?? "n/a"})`);
      return;
    }
    // Prod: best-effort POST; failure is non-fatal (we don't await).
    try {
      const body = JSON.stringify({
        n: metric.name,
        v: metric.value,
        r: metric.rating,
        id: metric.id,
      });
      if ("sendBeacon" in navigator) {
        navigator.sendBeacon("/api/metrics/web-vitals", body);
      } else {
        void fetch("/api/metrics/web-vitals", {
          method: "POST",
          body,
          headers: { "Content-Type": "application/json" },
          keepalive: true,
        });
      }
    } catch {
      /* swallow */
    }
  });

  return null;
}
