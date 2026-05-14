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

    // Defer registration to idle so it never blocks first paint.
    const register = () => {
      void navigator.serviceWorker
        .register("/sw.js", { scope: "/" })
        .catch((err) => {
          // eslint-disable-next-line no-console
          console.warn("[sw] registration failed", err);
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
