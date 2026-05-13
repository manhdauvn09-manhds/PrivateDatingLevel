// Zustand draft store backing the 3-step profile setup wizard. Persists to
// localStorage so back/forward + tab refresh do not wipe in-progress data.
"use client";

import { create } from "zustand";
import { persist } from "zustand/middleware";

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
    { name: "pld_profile_draft" },
  ),
);
