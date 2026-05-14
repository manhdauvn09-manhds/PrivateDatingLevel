// React hook around EventSource for SSE streams with auto-reconnect + backoff.
// Reconnect strategy: exponential backoff 1s → 30s; resets on successful open.
"use client";

import { useEffect, useRef, useState } from "react";

export interface UseSseOptions<T> {
  url: string;
  enabled?: boolean;
  /** Optional named SSE event; defaults to the `notification` event. */
  eventName?: string;
  onMessage?: (data: T) => void;
  onError?: (event: Event) => void;
  /** Maximum reconnect delay in ms (default 30s). */
  maxBackoffMs?: number;
}

export interface UseSseResult<T> {
  lastEvent: T | null;
  readyState: number; // matches EventSource.{CONNECTING,OPEN,CLOSED}
}

export function useSse<T = unknown>(opts: UseSseOptions<T>): UseSseResult<T> {
  const {
    url,
    enabled = true,
    eventName = "notification",
    onMessage,
    onError,
    maxBackoffMs = 30_000,
  } = opts;
  const [lastEvent, setLastEvent] = useState<T | null>(null);
  const [readyState, setReadyState] = useState<number>(
    typeof EventSource === "undefined" ? 2 : EventSource.CLOSED,
  );
  const handlerRef = useRef(onMessage);
  const errorRef = useRef(onError);
  handlerRef.current = onMessage;
  errorRef.current = onError;

  useEffect(() => {
    if (!enabled || typeof EventSource === "undefined") return;

    let cancelled = false;
    let backoffMs = 1_000;
    let timer: number | undefined;
    let es: EventSource | null = null;

    const connect = () => {
      if (cancelled) return;
      es = new EventSource(url, { withCredentials: true });
      setReadyState(es.readyState);

      const handler = (e: MessageEvent) => {
        let data: T;
        try {
          data = JSON.parse(e.data) as T;
        } catch {
          data = e.data as T;
        }
        setLastEvent(data);
        handlerRef.current?.(data);
      };

      es.addEventListener(eventName, handler as EventListener);
      es.addEventListener("open", () => {
        backoffMs = 1_000; // reset after a clean open
        setReadyState(EventSource.OPEN);
      });
      es.addEventListener("error", (event) => {
        setReadyState(es?.readyState ?? EventSource.CLOSED);
        errorRef.current?.(event);
        // Server-sent connections drop on network hiccup; reconnect with backoff.
        es?.close();
        es = null;
        if (cancelled) return;
        timer = window.setTimeout(connect, backoffMs);
        backoffMs = Math.min(backoffMs * 2, maxBackoffMs);
      });
    };

    connect();
    return () => {
      cancelled = true;
      if (timer) window.clearTimeout(timer);
      es?.close();
      setReadyState(typeof EventSource === "undefined" ? 2 : EventSource.CLOSED);
    };
  }, [url, enabled, eventName, maxBackoffMs]);

  return { lastEvent, readyState };
}
