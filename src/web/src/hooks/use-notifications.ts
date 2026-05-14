// PHASE-17b — Notifications hooks (SCR-36).
// Source of truth for the notification list, badge count, and SSE-driven realtime updates.
"use client";

import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import ky, { HTTPError } from "ky";
import { useEffect, useMemo } from "react";

import { useSse } from "@/hooks/use-sse";

// Mirror dating_zone.notifications.type ENUM (schema 01_schema.sql).
export type NotificationType =
  | "friend_request_received"
  | "friend_request_accepted"
  | "friend_request_declined"
  | "level_vote_ready"
  | "level_progressed"
  | "level_stopped"
  | "room_closed"
  | "new_message"
  | "voice_call_incoming"
  | "commit_request"
  | "commit_accepted"
  | "reveal_request"
  | "reveal_accepted"
  | "partner_unavailable"
  | "schedule_date_request"
  | "re_verify_due"
  | "account_warning"
  | "account_suspended"
  | "system";

export interface NotificationEntity {
  notification_id: string;
  user_id: string;
  type: NotificationType;
  title: string;
  body: string;
  data_json?: Record<string, unknown>;
  is_read: boolean;
  created_at: string;
  read_at?: string;
}

export interface NotificationsResponse {
  notifications: NotificationEntity[];
  cursor?: string;
  unread_count: number;
}

async function unwrap<T>(p: Promise<unknown>): Promise<T> {
  try {
    return (await p) as T;
  } catch (err) {
    if (err instanceof HTTPError) {
      const body = await err.response
        .json()
        .catch(() => ({}) as { error?: string; message?: string });
      throw new Error(body?.message ?? body?.error ?? `HTTP ${err.response.status}`);
    }
    throw err;
  }
}

// ---------- List ----------

export function useNotifications(cursor?: string) {
  return useQuery({
    queryKey: ["notifications", "list", cursor ?? "head"],
    queryFn: () =>
      unwrap<NotificationsResponse>(
        ky
          .get("/api/notifications", {
            searchParams: cursor ? { cursor } : undefined,
          })
          .json(),
      ),
    staleTime: 30_000,
  });
}

// ---------- Unread count badge ----------

export function useUnreadCount(): number {
  const { data } = useQuery({
    queryKey: ["notifications", "list", "head"],
    queryFn: () =>
      unwrap<NotificationsResponse>(ky.get("/api/notifications").json()),
    staleTime: 30_000,
  });
  return data?.unread_count ?? 0;
}

// ---------- Mutations ----------

export function useMarkRead() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (notificationId: string) =>
      unwrap<{ status: "ok" }>(
        ky
          .put(`/api/notifications/${encodeURIComponent(notificationId)}/read`)
          .json(),
      ),
    onSuccess: () => {
      void qc.invalidateQueries({ queryKey: ["notifications"] });
    },
  });
}

export function useMarkAllRead() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: () =>
      unwrap<{ status: "ok"; marked: number }>(
        ky.put("/api/notifications/read-all").json(),
      ),
    onSuccess: () => {
      void qc.invalidateQueries({ queryKey: ["notifications"] });
    },
  });
}

// ---------- Realtime via SSE ----------

interface SseNotifEvent {
  type: "notification";
  payload: NotificationEntity;
}

// BroadcastChannel duplicate-event de-duper across tabs.
// Each tab opens its own SSE; without de-dup we'd toast N times for N tabs.
function getBroadcaster(): BroadcastChannel | null {
  if (typeof BroadcastChannel === "undefined") return null;
  return new BroadcastChannel("pld-notifications");
}

export function useRealtimeNotifications(opts?: {
  onIncoming?: (n: NotificationEntity) => void;
}) {
  const qc = useQueryClient();
  const bc = useMemo(getBroadcaster, []);

  useSse<SseNotifEvent>({
    url: "/api/sse/notifications",
    eventName: "notification",
    onMessage: (event) => {
      if (event?.type !== "notification" || !event.payload) return;
      // Cross-tab dedup: write event id; other tabs ignore if seen.
      bc?.postMessage({ id: event.payload.notification_id });
      void qc.invalidateQueries({ queryKey: ["notifications"] });
      opts?.onIncoming?.(event.payload);
    },
  });

  // Other tabs: listen to broadcasts so badge updates without an extra SSE socket.
  useEffect(() => {
    if (!bc) return;
    const handler = (e: MessageEvent) => {
      if (!e.data?.id) return;
      void qc.invalidateQueries({ queryKey: ["notifications"] });
    };
    bc.addEventListener("message", handler);
    return () => {
      bc.removeEventListener("message", handler);
      bc.close();
    };
  }, [bc, qc]);
}
