// Zustand draft store backing the 3-step profile setup wizard. Persists to
// localStorage so back/forward + tab refresh do not wipe in-progress data.
"use client";

import { create } from "zustand";
import { createJSONStorage, persist } from "zustand/middleware";

import {
  EMPTY_DRAFT,
  type ProfileDraft,
  type Step1Values,
  type Step2Values,
  type Step3Values,
} from "@/lib/profile/schemas";

interface ProfileDraftState {
  draft: ProfileDraft;
  setStep1: (v: Partial<Step1Values>) => void;
  setStep2: (v: Partial<Step2Values>) => void;
  setStep3: (v: Partial<Step3Values>) => void;
  reset: () => void;
}

// PHASE-19-fe-sec2: cap draft size at 50KB to prevent localStorage quota abuse.
// A reasonable profile draft is ~2-5KB; 50KB leaves headroom while rejecting
// pathological writes (paste-bomb / XSS-injected payload / quota DoS).
const MAX_DRAFT_BYTES = 50 * 1024;

const safeStorage = {
  getItem: (name: string): string | null => {
    if (typeof window === "undefined") return null;
    try {
      return window.localStorage.getItem(name);
    } catch {
      return null;
    }
  },
  setItem: (name: string, value: string): void => {
    if (typeof window === "undefined") return;
    // Reject oversized payloads silently — store stays in memory, UI keeps working.
    if (value.length > MAX_DRAFT_BYTES) {
      // eslint-disable-next-line no-console
      console.warn(
        `[profile-draft] payload ${value.length}B exceeds ${MAX_DRAFT_BYTES}B cap, skipping persist`,
      );
      return;
    }
    try {
      window.localStorage.setItem(name, value);
    } catch {
      /* quota exceeded / private mode — drop silently */
    }
  },
  removeItem: (name: string): void => {
    if (typeof window === "undefined") return;
    try {
      window.localStorage.removeItem(name);
    } catch {
      /* ignore */
    }
  },
};

export const useProfileDraftStore = create<ProfileDraftState>()(
  persist(
    (set) => ({
      draft: EMPTY_DRAFT,
      setStep1: (v) =>
        set((s) => ({ draft: { ...s.draft, step1: { ...s.draft.step1, ...v } } })),
      setStep2: (v) =>
        set((s) => ({ draft: { ...s.draft, step2: { ...s.draft.step2, ...v } } })),
      setStep3: (v) =>
        set((s) => ({ draft: { ...s.draft, step3: { ...s.draft.step3, ...v } } })),
      reset: () => set({ draft: EMPTY_DRAFT }),
    }),
    {
      name: "pld_profile_draft",
      storage: createJSONStorage(() => safeStorage),
    },
  ),
);
