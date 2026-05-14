// PHASE-16 — Commit Request dialog: 2-step gating + exact phrase requirement.
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { describe, expect, it, vi } from "vitest";

import { CommitRequestDialog } from "./commit-request-dialog";

// `sonner` toasts call into a portal; stub to keep assertions simple.
vi.mock("sonner", () => ({ toast: { error: vi.fn(), success: vi.fn() } }));

function renderWithQuery(ui: React.ReactElement) {
  const qc = new QueryClient({ defaultOptions: { queries: { retry: false } } });
  return render(<QueryClientProvider client={qc}>{ui}</QueryClientProvider>);
}

describe("CommitRequestDialog", () => {
  it("requires user to acknowledge before showing the phrase input", () => {
    renderWithQuery(
      <CommitRequestDialog open onOpenChange={() => {}} roomId="room123" />,
    );
    // Step 1 visible: ack button + warning bullets
    expect(screen.getByRole("button", { name: /Tôi hiểu/i })).toBeInTheDocument();
    expect(screen.queryByLabelText(/Nhập/i)).not.toBeInTheDocument();
  });

  it("disables the Commit button until the exact phrase is typed", async () => {
    const user = userEvent.setup();
    renderWithQuery(
      <CommitRequestDialog open onOpenChange={() => {}} roomId="room123" />,
    );
    await user.click(screen.getByRole("button", { name: /Tôi hiểu/i }));
    const input = screen.getByLabelText(/Nhập/i);
    const submit = screen.getByRole("button", { name: /^Cam kết$/ });
    expect(submit).toBeDisabled();

    await user.type(input, "CAM");
    expect(submit).toBeDisabled();

    await user.clear(input);
    await user.type(input, "CAM KẾT");
    expect(submit).not.toBeDisabled();
  });
});
