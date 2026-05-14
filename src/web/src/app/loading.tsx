// PHASE-19-seo3 — Root loading.tsx. Brand-aware skeleton served while server
// components stream in → reduces LCP perception + avoids flash-of-no-content.
// Lives at app root so it covers any route that doesn't define its own loading.tsx.
export default function RootLoading() {
  return (
    <main className="mx-auto flex min-h-screen max-w-md flex-col items-center justify-center gap-4 p-6">
      <div
        className="h-10 w-10 animate-pulse rounded-md bg-primary/30"
        aria-hidden
      />
      <div className="flex w-full flex-col gap-2">
        <div className="h-3 w-3/4 animate-pulse rounded bg-muted" aria-hidden />
        <div className="h-3 w-1/2 animate-pulse rounded bg-muted" aria-hidden />
      </div>
      <span className="sr-only">Đang tải…</span>
    </main>
  );
}
