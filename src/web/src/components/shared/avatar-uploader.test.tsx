import { render, screen } from "@testing-library/react";
import { describe, expect, it, vi } from "vitest";

vi.mock("sonner", () => ({ toast: { success: vi.fn(), error: vi.fn() } }));

import { AvatarUploader } from "./avatar-uploader";

describe("AvatarUploader", () => {
  it("shows the uppercase nickname initial as fallback", () => {
    render(<AvatarUploader nickname="alice" />);
    expect(screen.getByText("A")).toBeInTheDocument();
  });

  it("falls back to '?' when nickname is empty", () => {
    render(<AvatarUploader nickname="" />);
    expect(screen.getByText("?")).toBeInTheDocument();
  });

  it("limits the file picker to whitelisted MIME types", () => {
    render(<AvatarUploader nickname="Bob" />);
    const input = document.querySelector("input[type=file]") as HTMLInputElement;
    expect(input.getAttribute("accept")).toBe("image/jpeg,image/png,image/webp");
  });
});
