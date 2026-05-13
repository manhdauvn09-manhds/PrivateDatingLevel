import { render, screen } from "@testing-library/react";
import { describe, expect, it } from "vitest";

import { PrivateAvatar } from "./private-avatar";

describe("PrivateAvatar", () => {
  it("renders a single uppercase initial when no src is provided", () => {
    render(<PrivateAvatar nickname="anonymous_42" />);
    expect(screen.getByText("A")).toBeInTheDocument();
  });

  it("falls back to '?' when nickname is empty", () => {
    render(<PrivateAvatar nickname="" />);
    expect(screen.getByText("?")).toBeInTheDocument();
  });

  it("never renders the nickname as visible text (PII safety)", () => {
    render(<PrivateAvatar nickname="should-not-appear" />);
    expect(screen.queryByText(/should-not-appear/i)).not.toBeInTheDocument();
  });
});
