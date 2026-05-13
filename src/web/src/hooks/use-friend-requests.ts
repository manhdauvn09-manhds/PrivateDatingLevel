// React Query hooks for friend requests (PHASE-11).
// Query keys follow §5 doc: ["rooms", "friend-requests", "incoming"|"sent"].
"use client";

import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";

import type { FriendRequestList } from "@/app/api/rooms/friend-requests/incoming/route";
import type {
  FriendRequestEntity,
} from "@/app/api/rooms/friend-requests/route";

const KEY = ["rooms", "friend-requests"] as const;
const KEY_IN = [...KEY, "incoming"] as const;
const KEY_SENT = [...KEY, "sent"] as const;

async function getJSON<T>(url: string): Promise<T> {
  const res = await fetch(url, { credentials: "include", cache: "no-store" });
  if (!res.ok) throw new Error(`fetch_${res.status}`);
  return (await res.json()) as T;
}

async function send<T>(url: string, init: RequestInit): Promise<T> {
  const res = await fetch(url, {
    credentials: "include",
    headers: { "Content-Type": "application/json" },
    ...init,
  });
  if (!res.ok) {
    let msg = `request_${res.status}`;
    try {
      const body = (await res.json()) as { error?: string; message?: string };
      msg = body.message ?? body.error ?? msg;
    } catch {
      /* keep default */
    }
    throw new Error(msg);
  }
  return (await res.json()) as T;
}

export function useIncomingRequests() {
  return useQuery({
    queryKey: KEY_IN,
    queryFn: () => getJSON<FriendRequestList>("/api/rooms/friend-requests/incoming"),
    staleTime: 30_000,
    retry: 0,
  });
}

export function useSentRequests() {
  return useQuery({
    queryKey: KEY_SENT,
    queryFn: () => getJSON<FriendRequestList>("/api/rooms/friend-requests/sent"),
    staleTime: 30_000,
    retry: 0,
  });
}

/** Lightweight badge count (uses incoming query if already loaded). */
export function useIncomingCount(): number {
  const { data } = useIncomingRequests();
  return data?.total ?? 0;
}

interface SendVars {
  receiver_id: string;
  intro_message: string;
}

export function useSendRequest() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (vars: SendVars) =>
      send<FriendRequestEntity>("/api/rooms/friend-requests", {
        method: "POST",
        body: JSON.stringify(vars),
      }),
    onSuccess: () => {
      void qc.invalidateQueries({ queryKey: KEY_SENT });
    },
  });
}

interface RequestIdVars {
  request_id: string;
}

export function useAcceptRequest() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: ({ request_id }: RequestIdVars) =>
      send<unknown>(`/api/rooms/friend-requests/${encodeURIComponent(request_id)}/accept`, {
        method: "PUT",
      }),
    onMutate: async ({ request_id }) => {
      await qc.cancelQueries({ queryKey: KEY_IN });
      const prev = qc.getQueryData<FriendRequestList>(KEY_IN);
      if (prev) {
        qc.setQueryData<FriendRequestList>(KEY_IN, {
          requests: prev.requests.filter((r) => r.request_id !== request_id),
          total: Math.max(0, prev.total - 1),
        });
      }
      return { prev };
    },
    onError: (_e, _v, ctx) => {
      if (ctx?.prev) qc.setQueryData(KEY_IN, ctx.prev);
    },
    onSettled: () => {
      void qc.invalidateQueries({ queryKey: KEY_IN });
      void qc.invalidateQueries({ queryKey: ["rooms", "friend-rooms"] });
    },
  });
}

export function useDeclineRequest() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: ({ request_id }: RequestIdVars) =>
      send<unknown>(`/api/rooms/friend-requests/${encodeURIComponent(request_id)}/decline`, {
        method: "PUT",
      }),
    onMutate: async ({ request_id }) => {
      await qc.cancelQueries({ queryKey: KEY_IN });
      const prev = qc.getQueryData<FriendRequestList>(KEY_IN);
      if (prev) {
        qc.setQueryData<FriendRequestList>(KEY_IN, {
          requests: prev.requests.filter((r) => r.request_id !== request_id),
          total: Math.max(0, prev.total - 1),
        });
      }
      return { prev };
    },
    onError: (_e, _v, ctx) => {
      if (ctx?.prev) qc.setQueryData(KEY_IN, ctx.prev);
    },
    onSettled: () => {
      void qc.invalidateQueries({ queryKey: KEY_IN });
    },
  });
}

export function useCancelRequest() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: ({ request_id }: RequestIdVars) =>
      send<unknown>(`/api/rooms/friend-requests/${encodeURIComponent(request_id)}`, {
        method: "DELETE",
      }),
    onMutate: async ({ request_id }) => {
      await qc.cancelQueries({ queryKey: KEY_SENT });
      const prev = qc.getQueryData<FriendRequestList>(KEY_SENT);
      if (prev) {
        qc.setQueryData<FriendRequestList>(KEY_SENT, {
          requests: prev.requests.filter((r) => r.request_id !== request_id),
          total: Math.max(0, prev.total - 1),
        });
      }
      return { prev };
    },
    onError: (_e, _v, ctx) => {
      if (ctx?.prev) qc.setQueryData(KEY_SENT, ctx.prev);
    },
    onSettled: () => {
      void qc.invalidateQueries({ queryKey: KEY_SENT });
    },
  });
}
