import { render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { describe, expect, it, vi } from "vitest";

import { StopConfirmDialog } from "./stop-confirm-dialog";

describe("StopConfirmDialog", () => {
  it("calls onConfirm when destructive action clicked", async () => {
    const user = userEvent.setup();
    const onConfirm = vi.fn();
    render(
      <StopConfirmDialog open onOpenChange={() => {}} onConfirm={onConfirm} />,
    );
    await user.click(screen.getByRole("button", { name: /Dừng phòng/i }));
    expect(onConfirm).toHaveBeenCalledOnce();
  });

  it("closes via cancel without confirming", async () => {
    const user = userEvent.setup();
    const onOpenChange = vi.fn();
    const onConfirm = vi.fn();
    render(
      <StopConfirmDialog
        open
        onOpenChange={onOpenChange}
        onConfirm={onConfirm}
      />,
    );
    await user.click(screen.getByRole("button", { name: /Quay lại/i }));
    expect(onOpenChange).toHaveBeenCalledWith(false);
    expect(onConfirm).not.toHaveBeenCalled();
  });
});
