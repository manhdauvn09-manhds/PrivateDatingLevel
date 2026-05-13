import { beforeEach, describe, expect, it } from "vitest";

import { useChatDraftStore } from "./chat-draft-store";

describe("chat-draft-store", () => {
  beforeEach(() => {
    useChatDraftStore.setState({ drafts: {} });
  });

  it("setDraft + clearDraft round-trip", () => {
    useChatDraftStore.getState().setDraft("r1", "hello");
    expect(useChatDraftStore.getState().drafts.r1).toBe("hello");
    useChatDraftStore.getState().clearDraft("r1");
    expect(useChatDraftStore.getState().drafts.r1).toBeUndefined();
  });

  it("clearDraft on missing room is a no-op", () => {
    const before = useChatDraftStore.getState().drafts;
    useChatDraftStore.getState().clearDraft("missing");
    expect(useChatDraftStore.getState().drafts).toBe(before);
  });
});
