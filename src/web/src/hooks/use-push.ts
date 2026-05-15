// PHASE-19a — Web Push subscription hook.
// User explicitly opts in from /settings/notifications; SW handles incoming pushes.
// BE provides VAPID public key + accepts the subscription JSON.
"use client";

import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import ky, { HTTPError } from "ky";
import { useEffect, useState } from "react";

export interface PushSubscriptionInfo {
  /** True if browser supports Push API + SW. */
  supported: boolean;
  /** Current Notification permission state. */
  permission: NotificationPermission | "unsupported";
  /** Whether a PushSubscription is registered on this device. */
  subscribed: boolean;
  /** Endpoint (server-side dedup key); undefined when not subscribed. */
  endpoint?: string;
}

export interface PushPublicKey {
  vapid_public_key: string;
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

/** Convert base64url VAPID key to Uint8Array as required by PushManager.subscribe. */
function urlBase64ToUint8Array(base64: string): Uint8Array {
  const padding = "=".repeat((4 - (base64.length % 4)) % 4);
  const b64 = (base64 + padding).replace(/-/g, "+").replace(/_/g, "/");
  const raw = atob(b64);
  const arr = new Uint8Array(raw.length);
  for (let i = 0; i < raw.length; ++i) arr[i] = raw.charCodeAt(i);
  return arr;
}

export function usePushInfo(): PushSubscriptionInfo & { refetch: () => Promise<void> } {
  const [info, setInfo] = useState<PushSubscriptionInfo>({
    supported: false,
    permission: "unsupported",
    subscribed: false,
  });

  const refresh = async () => {
    if (typeof window === "undefined") return;
    const supported =
      "serviceWorker" in navigator && "PushManager" in window && "Notification" in window;
    if (!supported) {
      setInfo({ supported: false, permission: "unsupported", subscribed: false });
      return;
    }
    const permission = Notification.permission;
    let subscribed = false;
    let endpoint: string | undefined;
    try {
      const reg = await navigator.serviceWorker.ready;
      const sub = await reg.pushManager.getSubscription();
      subscribed = Boolean(sub);
      endpoint = sub?.endpoint;
    } catch {
      // SW not registered yet — treat as not subscribed.
    }
    setInfo({ supported, permission, subscribed, endpoint });
  };

  useEffect(() => {
    void refresh();
  }, []);

  return { ...info, refetch: refresh };
}

export function useVapidPublicKey() {
  return useQuery({
    queryKey: ["push", "vapid"],
    queryFn: () => unwrap<PushPublicKey>(ky.get("/api/push/vapid").json()),
    staleTime: 24 * 60 * 60 * 1000,
  });
}

export function useSubscribePush() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: async (vapidPublicKey: string) => {
      if (!("serviceWorker" in navigator) || !("PushManager" in window)) {
        throw new Error("Trình duyệt không hỗ trợ Push API.");
      }
      const permission = await Notification.requestPermission();
      if (permission !== "granted") {
        throw new Error("Bạn chưa cho phép thông báo.");
      }
      const reg = await navigator.serviceWorker.ready;
      // PushManager.subscribe wants BufferSource; newer lib.dom.d.ts narrowed
      // the type so a plain Uint8Array<ArrayBuffer> doesn't satisfy. Pass the
      // underlying ArrayBuffer to avoid the variance issue.
      const keyBytes = urlBase64ToUint8Array(vapidPublicKey);
      const sub = await reg.pushManager.subscribe({
        userVisibleOnly: true,
        applicationServerKey: keyBytes.buffer as ArrayBuffer,
      });
      return unwrap<{ status: "ok" }>(
        ky.post("/api/push/subscribe", { json: sub.toJSON() }).json(),
      );
    },
    onSuccess: () => {
      void qc.invalidateQueries({ queryKey: ["push"] });
    },
  });
}

export function useUnsubscribePush() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: async () => {
      if (!("serviceWorker" in navigator)) {
        throw new Error("Trình duyệt không hỗ trợ.");
      }
      const reg = await navigator.serviceWorker.ready;
      const sub = await reg.pushManager.getSubscription();
      if (!sub) return { status: "ok" } as const;
      const endpoint = sub.endpoint;
      await sub.unsubscribe();
      return unwrap<{ status: "ok" }>(
        ky
          .post("/api/push/unsubscribe", { json: { endpoint } })
          .json(),
      );
    },
    onSuccess: () => {
      void qc.invalidateQueries({ queryKey: ["push"] });
    },
  });
}
