"use client";

import * as React from "react";

import { cn } from "@/lib/utils";

interface InfiniteScrollProps {
  /** Called when the sentinel becomes visible — typically `fetchNextPage`. */
  onLoadMore: () => void;
  /** Set to false once there is nothing more to fetch (the sentinel will hide). */
  hasMore: boolean;
  /** Suppress the trigger while a fetch is in flight. */
  isLoading?: boolean;
  /** Sentinel content shown above the spinner; defaults to null. */
  children?: React.ReactNode;
  className?: string;
  /** Pixel margin so we trigger before the sentinel is fully visible. */
  rootMargin?: string;
}

/**
 * Sentinel-based infinite scroll using IntersectionObserver. Headless: pair
 * with TanStack Query's `useInfiniteQuery` to fetch the next page.
 */
export function InfiniteScroll({
  onLoadMore,
  hasMore,
  isLoading,
  children,
  className,
  rootMargin = "200px",
}: InfiniteScrollProps) {
  const sentinelRef = React.useRef<HTMLDivElement | null>(null);
  const cbRef = React.useRef(onLoadMore);
  cbRef.current = onLoadMore;

  React.useEffect(() => {
    const node = sentinelRef.current;
    if (!node || !hasMore) return;
    const observer = new IntersectionObserver(
      (entries) => {
        const target = entries[0];
        if (target?.isIntersecting && !isLoading) cbRef.current();
      },
      { rootMargin },
    );
    observer.observe(node);
    return () => observer.disconnect();
  }, [hasMore, isLoading, rootMargin]);

  if (!hasMore) return null;
  return (
    <div ref={sentinelRef} className={cn("py-4 text-center text-xs text-muted-foreground", className)}>
      {children}
    </div>
  );
}
