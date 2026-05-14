// PHASE-19-seo2 — Global error boundary. Brand-aware crash page, never renders
// `error.message` to the user (avoids PII leak per ImproveSecurityDocument A09).
"use client";

import { useEffect } from "react";

interface ErrorProps {
  error: Error & { digest?: string };
  reset: () => void;
}

export default function GlobalError({ error, reset }: ErrorProps) {
  useEffect(() => {
    // Hook for Sentry-style reporting (no-op for now).
    // eslint-disable-next-line no-console
    console.error("[app] uncaught", error.digest);
  }, [error]);

  return (
    <main className="mx-auto flex min-h-screen max-w-md flex-col items-center justify-center gap-3 p-6 text-center">
      <p className="text-3xl font-bold">😵</p>
      <h1 className="text-xl font-semibold">Đã có lỗi xảy ra</h1>
      <p className="text-sm text-muted-foreground">
        Hệ thống gặp sự cố. Thử lại hoặc về trang chính.
      </p>
      {error.digest ? (
        <p className="text-[10px] text-muted-foreground">
          Mã sự cố: {error.digest}
        </p>
      ) : null}
      <div className="flex gap-2">
        <button
          type="button"
          onClick={() => reset()}
          className="rounded-md border border-border px-3 py-1.5 text-sm hover:bg-accent"
        >
          Thử lại
        </button>
        <a
          href="/"
          className="rounded-md border border-border px-3 py-1.5 text-sm hover:bg-accent"
        >
          Về trang chính
        </a>
      </div>
    </main>
  );
}
