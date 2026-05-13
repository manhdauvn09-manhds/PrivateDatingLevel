// React hook around EventSource for the SSE notifications stream.
// Skeleton only — PHASE-12 attaches real handlers + invalidates query cache.
"use client";

import { useEffect, useRef, useState } from "react";

export interface UseSseOptions<T> {
  url: string;
  enabled?: boolean;
  /** Optional named SSE event; defaults to the `notification` event. */
  eventName?: string;
  onMessage?: (data: T) => void;
  onError?: (event: Event) => void;
}

export interface UseSseResult<T> {
  lastEvent: T | null;
  readyState: number; // matches EventSource.{CONNECTING,OPEN,CLOSED}
}

export function useSse<T = unknown>(opts: UseSseOptions<T>): UseSseResult<T> {
  const { url, enabled = true, eventName = "notification", onMessage, onError } = opts;
  const [lastEvent, setLastEvent] = useState<T | null>(null);
  const [readyState, setReadyState] = useState<number>(EventSource.CLOSED);
  const handlerRef = useRef(onMessage);
  const errorRef = useRef(onError);
  handlerRef.current = onMessage;
  errorRef.current = onError;

  useEffect(() => {
    if (!enabled) return;
    const es = new EventSource(url, { withCredentials: true });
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
    es.addEventListener("open", () => setReadyState(EventSource.OPEN));
    es.addEventListener("error", (event) => {
      setReadyState(es.readyState);
      errorRef.current?.(event);
    });

    return () => {
      es.removeEventListener(eventName, handler as EventListener);
      es.close();
      setReadyState(EventSource.CLOSED);
    };
  }, [url, enabled, eventName]);

  return { lastEvent, readyState };
}
