// Chat draft store — persisted per-room composer text so users don't lose
// in-progress messages when navigating away.
"use client";

import { create } from "zustand";
import { persist } from "zustand/middleware";

interface ChatDraftState {
  drafts: Record<string, string>;
  setDraft: (roomId: string, text: string) => void;
  clearDraft: (roomId: string) => void;
}

export const useChatDraftStore = create<ChatDraftState>()(
  persist(
    (set) => ({
      drafts: {},
      setDraft: (roomId, text) =>
        set((s) => ({ drafts: { ...s.drafts, [roomId]: text } })),
      clearDraft: (roomId) =>
        set((s) => {
          if (!(roomId in s.drafts)) return s;
          const next = { ...s.drafts };
          delete next[roomId];
          return { drafts: next };
        }),
    }),
    { name: "pld_chat_drafts" },
  ),
);
