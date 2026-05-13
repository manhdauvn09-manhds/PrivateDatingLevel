// WebSocket hook for the room-svc realtime channel.
// Reconnects with exponential backoff (1s → 30s, capped). Same-origin connection
// uses the `pld_session` cookie automatically; for cross-origin dev set
// NEXT_PUBLIC_BACKEND_WS_URL=ws://localhost:8083 (matches reverse proxy).
"use client";

import { useEffect, useMemo, useRef, useState } from "react";

export type WsReadyState = 0 | 1 | 2 | 3; // CONNECTING | OPEN | CLOSING | CLOSED

export interface WsMessage<T = unknown> {
  type: string;
  payload: T;
}

interface UseRoomWsOptions {
  enabled?: boolean;
  onMessage?: (msg: WsMessage) => void;
}

const BACKOFF_MS = [1_000, 2_000, 5_000, 10_000, 30_000];

export function buildWsUrl(): string {
  const env = process.env.NEXT_PUBLIC_BACKEND_WS_URL;
  if (env) return env.replace(/\/$/, "") + "/ws";
  if (typeof window === "undefined") return "";
  const proto = window.location.protocol === "https:" ? "wss:" : "ws:";
  return `${proto}//${window.location.host}/ws`;
}

export function useRoomWebSocket(opts: UseRoomWsOptions = {}) {
  const { enabled = true, onMessage } = opts;
  const url = useMemo(buildWsUrl, []);
  const [readyState, setReadyState] = useState<WsReadyState>(3);
  const [lastMessage, setLastMessage] = useState<WsMessage | null>(null);
  const handlerRef = useRef(onMessage);
  handlerRef.current = onMessage;

  useEffect(() => {
    if (!enabled || !url) return;
    let attempt = 0;
    let socket: WebSocket | null = null;
    let reconnectTimer: ReturnType<typeof setTimeout> | null = null;
    let cancelled = false;

    const connect = () => {
      if (cancelled) return;
      try {
        socket = new WebSocket(url);
      } catch {
        scheduleReconnect();
        return;
      }
      setReadyState(0);

      socket.addEventListener("open", () => {
        attempt = 0;
        setReadyState(1);
      });
      socket.addEventListener("close", () => {
        setReadyState(3);
        scheduleReconnect();
      });
      socket.addEventListener("error", () => {
        // Let `close` handle reconnection.
      });
      socket.addEventListener("message", (e) => {
        try {
          const data = JSON.parse(typeof e.data === "string" ? e.data : "") as WsMessage;
          setLastMessage(data);
          handlerRef.current?.(data);
        } catch {
          /* ignore non-JSON frames */
        }
      });
    };

    const scheduleReconnect = () => {
      if (cancelled) return;
      const delay = BACKOFF_MS[Math.min(attempt, BACKOFF_MS.length - 1)];
      attempt += 1;
      reconnectTimer = setTimeout(connect, delay);
    };

    connect();

    return () => {
      cancelled = true;
      if (reconnectTimer) clearTimeout(reconnectTimer);
      socket?.close();
    };
  }, [url, enabled]);

  return { readyState, lastMessage };
}
