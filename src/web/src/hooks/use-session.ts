// React Query hook fetching the BFF `/api/auth/me` endpoint.
// Mirrors the result into the Zustand `authStore` so client code can read
// the session synchronously without re-subscribing to the query.
"use client";

import { useQuery } from "@tanstack/react-query";
import { useEffect } from "react";

import { useAuthStore, type SessionUser } from "@/stores/auth-store";

interface MeApiResponse {
  authenticated: boolean;
  user_id?: string;
  status?: SessionUser["status"];
}

async function fetchMe(): Promise<MeApiResponse> {
  const res = await fetch("/api/auth/me", { credentials: "include", cache: "no-store" });
  if (!res.ok) throw new Error(`me ${res.status}`);
  return (await res.json()) as MeApiResponse;
}

export function useSession() {
  const setUser = useAuthStore((s) => s.setUser);
  const markHydrated = useAuthStore((s) => s.markHydrated);

  const query = useQuery({
    queryKey: ["session", "me"],
    queryFn: fetchMe,
    staleTime: 60_000,
    refetchOnWindowFocus: true,
    retry: 0,
  });

  useEffect(() => {
    if (!query.isSuccess) return;
    if (query.data.authenticated && query.data.user_id && query.data.status) {
      setUser({ userId: query.data.user_id, status: query.data.status });
    } else {
      setUser(null);
    }
    markHydrated();
  }, [query.data, query.isSuccess, setUser, markHydrated]);

  return query;
}
