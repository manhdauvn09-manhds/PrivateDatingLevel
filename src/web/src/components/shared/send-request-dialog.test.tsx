// PHASE-11 — light unit test for SendRequestDialog (PII guard + char counter).
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { describe, expect, it } from "vitest";

import { SendRequestDialog } from "./send-request-dialog";

function renderWithQuery(ui: React.ReactElement) {
  const qc = new QueryClient({ defaultOptions: { queries: { retry: false } } });
  return render(<QueryClientProvider client={qc}>{ui}</QueryClientProvider>);
}

describe("SendRequestDialog", () => {
  it("rejects intro message containing PII (email)", async () => {
    const user = userEvent.setup();
    renderWithQuery(
      <SendRequestDialog receiverId="abcdef" receiverNickname="Alice" />,
    );
    await user.click(screen.getByRole("button", { name: /Gửi lời mời/i }));
    const textarea = await screen.findByLabelText(/Lời chào/i);
    await user.type(textarea, "Hi me at me@x.com");
    await user.click(screen.getByRole("button", { name: /^Gửi$/ }));
    expect(
      await screen.findByText(/Không được chứa số điện thoại/i),
    ).toBeInTheDocument();
  });
});
