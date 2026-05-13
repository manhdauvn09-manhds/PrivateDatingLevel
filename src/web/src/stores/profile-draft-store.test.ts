import { describe, expect, it, beforeEach } from "vitest";

import { useProfileDraftStore } from "./profile-draft-store";

beforeEach(() => {
  useProfileDraftStore.getState().reset();
  // wipe persisted state
  if (typeof localStorage !== "undefined") localStorage.removeItem("pld_profile_draft");
});

describe("useProfileDraftStore", () => {
  it("merges per-step updates without losing prior keys", () => {
    const s = useProfileDraftStore.getState();
    s.setStep1({ nickname: "alice" });
    s.setStep1({ goal: "serious" });
    expect(useProfileDraftStore.getState().draft.step1).toEqual({
      nickname: "alice",
      goal: "serious",
    });
  });

  it("reset clears all steps", () => {
    const s = useProfileDraftStore.getState();
    s.setStep2({ interestIds: [1, 2, 3] });
    s.reset();
    expect(useProfileDraftStore.getState().draft.step2).toEqual({});
  });
});
