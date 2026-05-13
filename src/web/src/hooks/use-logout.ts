// Client-side logout: wipe local persisted state THEN ask BFF to revoke session.
// Drafted in PHASE-09 because the My Profile topbar exposes the first logout
// button; auth-store + profile-draft-store both persist to localStorage.
"use client";

import { useRouter } from "next/navigation";
import { useCallback } from "react";

import { useAuthStore } from "@/stores/auth-store";
import { useProfileDraftStore } from "@/stores/profile-draft-store";

export function useLogout() {
  const router = useRouter();
  const clearAuth = useAuthStore((s) => s.clear);
  const resetDraft = useProfileDraftStore((s) => s.reset);

  return useCallback(async () => {
    // Wipe sensitive client state first so a failed network call doesn't leave
    // stale PII in localStorage.
    resetDraft();
    clearAuth();
    try {
      await fetch("/api/auth/logout", { method: "POST", credentials: "include" });
    } catch {
      // Best-effort; we still navigate away.
    }
    router.replace("/sign-in");
  }, [router, clearAuth, resetDraft]);
}
