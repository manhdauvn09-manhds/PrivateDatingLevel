import { render, screen } from "@testing-library/react";
import { NextIntlClientProvider } from "next-intl";
import { describe, expect, it, vi } from "vitest";

import viMessages from "@/i18n/messages/vi.json";

import { Sidebar } from "./sidebar";

vi.mock("next/navigation", () => ({
  usePathname: () => "/home",
}));

function renderWithIntl(ui: React.ReactElement) {
  return render(
    <NextIntlClientProvider locale="vi" messages={viMessages as Record<string, unknown>}>
      {ui}
    </NextIntlClientProvider>,
  );
}

describe("Sidebar", () => {
  it("renders translated nav labels", () => {
    renderWithIntl(<Sidebar />);
    expect(screen.getByText(viMessages.nav.home)).toBeInTheDocument();
    expect(screen.getByText(viMessages.nav.requests)).toBeInTheDocument();
    expect(screen.getByText(viMessages.nav.rooms)).toBeInTheDocument();
  });

  it("marks the active route with aria-current", () => {
    renderWithIntl(<Sidebar />);
    const home = screen.getByRole("link", { name: new RegExp(viMessages.nav.home, "i") });
    expect(home).toHaveAttribute("aria-current", "page");
  });
});
