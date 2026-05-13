// Mirror of the server-side session for the UI layer.
// MUST NOT contain JWT/refresh tokens — those live in httpOnly cookies (PHASE-06).
"use client";

import { create } from "zustand";

export type UserStatus = "new" | "verified" | "pending" | "deactivated";

export interface SessionUser {
  userId: string;
  status: UserStatus;
}

interface AuthState {
  user: SessionUser | null;
  isHydrated: boolean;
  setUser: (user: SessionUser | null) => void;
  markHydrated: () => void;
  clear: () => void;
}

export const useAuthStore = create<AuthState>()((set) => ({
  user: null,
  isHydrated: false,
  setUser: (user) => set({ user }),
  markHydrated: () => set({ isHydrated: true }),
  clear: () => set({ user: null }),
}));
