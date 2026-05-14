// PHASE-17a → PHASE-19c — Block list hooks (typed).
"use client";

import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import ky, { HTTPError } from "ky";

export interface BlockedUser {
  id: string; // pseudo_id
  nickname: string;
  /** Optional pre-signed avatar URL. */
  avatar_url?: string;
  /** ISO timestamp when the block was created. */
  blocked_at: string;
}

export interface BlockListResponse {
  data: BlockedUser[];
  total: number;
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

export function useBlockList() {
  return useQuery({
    queryKey: ["block-list"],
    queryFn: () =>
      unwrap<BlockListResponse>(ky.get("/api/profile/block-list").json()),
    staleTime: 60_000,
  });
}

export function useBlockUser() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: (userId: string) =>
      unwrap<{ status: "ok" }>(
        ky.post("/api/profile/block-list", { json: { userId } }).json(),
      ),
    onSuccess: () => {
      void queryClient.invalidateQueries({ queryKey: ["block-list"] });
    },
  });
}

export function useUnblockUser() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: (userId: string) =>
      unwrap<{ status: "ok" }>(
        ky.delete("/api/profile/block-list", { json: { userId } }).json(),
      ),
    onSuccess: () => {
      void queryClient.invalidateQueries({ queryKey: ["block-list"] });
    },
  });
}

export function useClearAllBlocks() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: () =>
      unwrap<{ status: "ok"; cleared: number }>(
        ky.delete("/api/profile/block-list", { json: { all: true } }).json(),
      ),
    onSuccess: () => {
      void queryClient.invalidateQueries({ queryKey: ["block-list"] });
    },
  });
}
