// PHASE-17a — BlockConfirmDialog 2-step gating.
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { describe, expect, it, vi } from "vitest";

import { BlockConfirmDialog } from "./block-confirm-dialog";

vi.mock("sonner", () => ({ toast: { error: vi.fn(), success: vi.fn() } }));

function renderWithQuery(ui: React.ReactElement) {
  const qc = new QueryClient({ defaultOptions: { queries: { retry: false } } });
  return render(<QueryClientProvider client={qc}>{ui}</QueryClientProvider>);
}

describe("BlockConfirmDialog", () => {
  it("requires acknowledgement before showing the confirm button", async () => {
    const user = userEvent.setup();
    renderWithQuery(
      <BlockConfirmDialog
        open
        onOpenChange={() => {}}
        userId="abcdef"
        nickname="Alice"
      />,
    );

    // Step 1: only ack visible
    expect(screen.getByRole("button", { name: /Tôi hiểu/i })).toBeInTheDocument();
    expect(screen.queryByRole("button", { name: /^Chặn$/ })).not.toBeInTheDocument();

    // Step 2 unlocks after ack
    await user.click(screen.getByRole("button", { name: /Tôi hiểu/i }));
    expect(await screen.findByRole("button", { name: /^Chặn$/ })).toBeInTheDocument();
  });
});
