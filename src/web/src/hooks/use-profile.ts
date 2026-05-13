// React Query hook around `/api/profile/me`.
"use client";

import { useQuery } from "@tanstack/react-query";

import type { ProfileResponse } from "@/app/api/profile/me/route";

async function fetchProfile(): Promise<ProfileResponse> {
  const res = await fetch("/api/profile/me", {
    credentials: "include",
    cache: "no-store",
  });
  if (!res.ok) throw new Error(`profile_${res.status}`);
  return (await res.json()) as ProfileResponse;
}

export function useProfile(enabled = true) {
  return useQuery({
    queryKey: ["profile", "me"],
    queryFn: fetchProfile,
    enabled,
    staleTime: 30_000,
    retry: 0,
  });
}
