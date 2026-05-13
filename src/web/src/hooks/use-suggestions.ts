// React Query hooks for the discovery deck.
// Query keys follow §5 doc: ["matching", "suggestions", filterParams].
"use client";

import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";

import { toQueryParams, type DiscoveryFilter } from "@/stores/discovery-filter-store";

import type { SuggestionsResponse } from "@/app/api/matching/suggestions/route";

async function fetchSuggestions(filter: DiscoveryFilter): Promise<SuggestionsResponse> {
  const qs = new URLSearchParams(toQueryParams(filter)).toString();
  const url = `/api/matching/suggestions${qs ? `?${qs}` : ""}`;
  const res = await fetch(url, { credentials: "include", cache: "no-store" });
  if (!res.ok) throw new Error(`suggestions_${res.status}`);
  return (await res.json()) as SuggestionsResponse;
}

export function useSuggestions(filter: DiscoveryFilter) {
  return useQuery({
    queryKey: ["matching", "suggestions", toQueryParams(filter)],
    queryFn: () => fetchSuggestions(filter),
    staleTime: 5 * 60_000, // matches backend Redis TTL
    retry: 0,
  });
}

type Action = "like" | "skip" | "dismiss";

export function useInteract() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: async ({ action, toUserId }: { action: Action; toUserId: string }) => {
      const res = await fetch(`/api/matching/interactions/${action}`, {
        method: "POST",
        credentials: "include",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ to_user_id: toUserId }),
      });
      if (!res.ok) throw new Error(`interaction_${res.status}`);
      return res.json();
    },
    // Optimistic remove from cached deck.
    onMutate: async ({ toUserId }) => {
      await qc.cancelQueries({ queryKey: ["matching", "suggestions"] });
      const prev = qc.getQueriesData<SuggestionsResponse>({ queryKey: ["matching", "suggestions"] });
      prev.forEach(([key, data]) => {
        if (!data) return;
        qc.setQueryData(key, {
          ...data,
          suggestions: data.suggestions.filter((s) => s.pseudo_id !== toUserId),
        });
      });
      return { prev };
    },
    onError: (_err, _vars, ctx) => {
      ctx?.prev.forEach(([key, data]) => qc.setQueryData(key, data));
    },
    onSettled: () => {
      void qc.invalidateQueries({ queryKey: ["matching", "suggestions"] });
    },
  });
}

export function useRefreshSuggestions() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: async () => {
      const res = await fetch("/api/matching/suggestions/refresh", {
        method: "POST",
        credentials: "include",
      });
      if (!res.ok) throw new Error(`refresh_${res.status}`);
      return res.json();
    },
    onSuccess: () => {
      void qc.invalidateQueries({ queryKey: ["matching", "suggestions"] });
    },
  });
}
