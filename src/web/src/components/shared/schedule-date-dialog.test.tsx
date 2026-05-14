// PHASE-16 — Schedule Date dialog: future-time guard + default venue selectable.
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { fireEvent, render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { describe, expect, it, vi } from "vitest";

import { ScheduleDateDialog } from "./schedule-date-dialog";

const toastError = vi.fn();
vi.mock("sonner", () => ({ toast: { error: (...a: unknown[]) => toastError(...a), success: vi.fn() } }));

function renderWithQuery(ui: React.ReactElement) {
  const qc = new QueryClient({ defaultOptions: { queries: { retry: false } } });
  return render(<QueryClientProvider client={qc}>{ui}</QueryClientProvider>);
}

describe("ScheduleDateDialog", () => {
  it("renders the four venue options", () => {
    renderWithQuery(
      <ScheduleDateDialog open onOpenChange={() => {}} roomId="room123" />,
    );
    expect(screen.getByLabelText("Quán cà phê")).toBeInTheDocument();
    expect(screen.getByLabelText("Nhà hàng")).toBeInTheDocument();
    expect(screen.getByLabelText("Đi dạo")).toBeInTheDocument();
    expect(screen.getByLabelText("Gặp online")).toBeInTheDocument();
  });

  it("rejects submission when the chosen time is in the past", async () => {
    const user = userEvent.setup();
    renderWithQuery(
      <ScheduleDateDialog open onOpenChange={() => {}} roomId="room123" />,
    );
    const slot = screen.getByLabelText("Thời điểm") as HTMLInputElement;
    // datetime-local is awkward with userEvent.type — set value directly.
    fireEvent.change(slot, { target: { value: "2020-01-01T10:00" } });
    await user.click(screen.getByRole("button", { name: /Gửi đề xuất/i }));
    expect(toastError).toHaveBeenCalled();
  });
});
