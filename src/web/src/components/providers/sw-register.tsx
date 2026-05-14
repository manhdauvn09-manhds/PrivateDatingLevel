// PHASE-18a — Service Worker registration. Only registers in production +
// when served over HTTPS (or localhost). Silent failure: SW is non-essential.
"use client";

import { useEffect } from "react";

export function ServiceWorkerRegister() {
  useEffect(() => {
    if (typeof window === "undefined") return;
    if (process.env.NODE_ENV !== "production") return;
    if (!("serviceWorker" in navigator)) return;

    const supportsServiceWorker =
      window.isSecureContext ||
      window.location.hostname === "localhost" ||
      window.location.hostname === "127.0.0.1";
    if (!supportsServiceWorker) return;

    // PHASE-19-fe-sec: silent fallback in prod — SW failure is non-essential and
    // logging the error pollutes the browser console for end users + leaks SW init trace.
    const register = () => {
      void navigator.serviceWorker
        .register("/sw.js", { scope: "/" })
        .catch(() => {
          /* swallow — SW is best-effort, not critical to app function */
        });
    };
    if ("requestIdleCallback" in window) {
      (window as Window & typeof globalThis).requestIdleCallback(register, { timeout: 5_000 });
    } else {
      setTimeout(register, 2_000);
    }
  }, []);

  return null;
}
