// React Query hooks for friend rooms + messages (PHASE-12).
"use client";

import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";

import type {
  MessageEntity,
  MessageList,
} from "@/app/api/rooms/friend-rooms/[id]/messages/route";
import type {
  FriendRoomEntity,
  FriendRoomList,
} from "@/app/api/rooms/friend-rooms/route";

const KEY_ROOMS = ["rooms", "friend-rooms"] as const;
const roomKey = (id: string) => [...KEY_ROOMS, id] as const;
const messagesKey = (id: string) => [...roomKey(id), "messages"] as const;

async function getJSON<T>(url: string): Promise<T> {
  const res = await fetch(url, { credentials: "include", cache: "no-store" });
  if (!res.ok) throw new Error(`fetch_${res.status}`);
  return (await res.json()) as T;
}

export function useFriendRooms() {
  return useQuery({
    queryKey: KEY_ROOMS,
    queryFn: () => getJSON<FriendRoomList>("/api/rooms/friend-rooms"),
    staleTime: 30_000,
    retry: 0,
  });
}

export function useFriendRoom(roomId: string) {
  return useQuery({
    queryKey: roomKey(roomId),
    queryFn: () => getJSON<FriendRoomEntity>(`/api/rooms/friend-rooms/${encodeURIComponent(roomId)}`),
    enabled: Boolean(roomId),
    staleTime: 30_000,
    retry: 0,
  });
}

export function useRoomMessages(roomId: string) {
  return useQuery({
    queryKey: messagesKey(roomId),
    queryFn: () =>
      getJSON<MessageList>(
        `/api/rooms/friend-rooms/${encodeURIComponent(roomId)}/messages?limit=100&offset=0`,
      ),
    enabled: Boolean(roomId),
    staleTime: 5_000,
    retry: 0,
  });
}

interface SendVars {
  content: string;
  content_type?: string;
}

export function useSendMessage(roomId: string) {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: async ({ content, content_type }: SendVars) => {
      const res = await fetch(
        `/api/rooms/friend-rooms/${encodeURIComponent(roomId)}/messages`,
        {
          method: "POST",
          credentials: "include",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ content, content_type: content_type ?? "text" }),
        },
      );
      if (!res.ok) {
        let msg = `send_${res.status}`;
        try {
          const body = (await res.json()) as { message?: string; error?: string };
          msg = body.message ?? body.error ?? msg;
        } catch {
          /* keep default */
        }
        throw new Error(msg);
      }
      return (await res.json()) as MessageEntity;
    },
    onMutate: async ({ content, content_type }) => {
      await qc.cancelQueries({ queryKey: messagesKey(roomId) });
      const prev = qc.getQueryData<MessageList>(messagesKey(roomId));
      const tempId = `tmp_${Date.now()}`;
      const optimistic: MessageEntity = {
        message_id: tempId,
        room_id: roomId,
        sender_id: "me",
        content,
        content_type: content_type ?? "text",
        is_pii_flagged: false,
        is_deleted: false,
        created_at: new Date().toISOString(),
      };
      qc.setQueryData<MessageList>(messagesKey(roomId), (old) => {
        if (!old) return { messages: [optimistic], total: 1 };
        return { messages: [...old.messages, optimistic], total: old.total + 1 };
      });
      return { prev, tempId };
    },
    onError: (_e, _v, ctx) => {
      if (ctx?.prev) qc.setQueryData(messagesKey(roomId), ctx.prev);
    },
    onSettled: () => {
      void qc.invalidateQueries({ queryKey: messagesKey(roomId) });
      void qc.invalidateQueries({ queryKey: KEY_ROOMS });
    },
  });
}

export interface VotePayload {
  vote: "continue" | "stop";
  compatibility_rating?: number;
  private_notes?: string;
  chk_respectful?: boolean;
  chk_communication?: boolean;
  chk_compatible?: boolean;
  chk_shared_values?: boolean;
  chk_trust_building?: boolean;
}

/** Submit level-up vote (continue/stop). Server processes both votes atomically. */
export function useSubmitVote(roomId: string) {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: async (payload: VotePayload) => {
      const res = await fetch(
        `/api/rooms/friend-rooms/${encodeURIComponent(roomId)}/vote`,
        {
          method: "POST",
          credentials: "include",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify(payload),
        },
      );
      if (!res.ok) {
        let msg = `vote_${res.status}`;
        try {
          const body = (await res.json()) as { message?: string; error?: string };
          msg = body.message ?? body.error ?? msg;
        } catch {
          /* keep */
        }
        throw new Error(msg);
      }
      return (await res.json()) as { status: string };
    },
    onSuccess: () => {
      void qc.invalidateQueries({ queryKey: roomKey(roomId) });
      void qc.invalidateQueries({ queryKey: KEY_ROOMS });
    },
  });
}

/** Close room (DELETE). Used after stop-confirm or "leave room". */
export function useCloseRoom(roomId: string) {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: async () => {
      const res = await fetch(
        `/api/rooms/friend-rooms/${encodeURIComponent(roomId)}`,
        { method: "DELETE", credentials: "include" },
      );
      if (!res.ok) throw new Error(`close_${res.status}`);
      return (await res.json()) as { status: string };
    },
    onSuccess: () => {
      void qc.invalidateQueries({ queryKey: roomKey(roomId) });
      void qc.invalidateQueries({ queryKey: KEY_ROOMS });
    },
  });
}

/** Helper used by WS handler to push a new incoming message into cache. */
export function appendIncomingMessage(
  qc: ReturnType<typeof useQueryClient>,
  roomId: string,
  msg: MessageEntity,
) {
  qc.setQueryData<MessageList>(messagesKey(roomId), (old) => {
    if (!old) return { messages: [msg], total: 1 };
    if (old.messages.some((m) => m.message_id === msg.message_id)) return old;
    return { messages: [...old.messages, msg], total: old.total + 1 };
  });
  void qc.invalidateQueries({ queryKey: KEY_ROOMS });
}
