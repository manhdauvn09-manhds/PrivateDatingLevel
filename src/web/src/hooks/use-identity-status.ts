// React Query hook around `/api/identity/status`. Centralises caching so
// SCR-04/05 + the reverify guard share a single fetch.
"use client";

import { useQuery } from "@tanstack/react-query";

import type { IdentityStatusResponse } from "@/app/api/identity/status/route";

async function fetchIdentityStatus(): Promise<IdentityStatusResponse> {
  const res = await fetch("/api/identity/status", {
    credentials: "include",
    cache: "no-store",
  });
  if (!res.ok) throw new Error(`identity_status_${res.status}`);
  return (await res.json()) as IdentityStatusResponse;
}

export function useIdentityStatus(enabled = true) {
  return useQuery({
    queryKey: ["identity", "status"],
    queryFn: fetchIdentityStatus,
    enabled,
    staleTime: 30_000,
    retry: 0,
  });
}

/** Returns true once the cached identity status crosses its reverify deadline. */
export function isReverificationDue(data: IdentityStatusResponse | undefined): boolean {
  if (!data?.next_verification_due_at) return false;
  return new Date(data.next_verification_due_at).getTime() < Date.now();
}
