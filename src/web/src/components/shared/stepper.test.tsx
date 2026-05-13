import { render, screen } from "@testing-library/react";
import { describe, expect, it } from "vitest";

import { Stepper } from "./stepper";

const steps = [
  { id: "a", title: "Account" },
  { id: "b", title: "Profile", description: "in progress" },
  { id: "c", title: "Done" },
];

describe("Stepper", () => {
  it("marks the current step with aria-current", () => {
    render(<Stepper steps={steps} currentStep={1} />);
    const current = screen.getByText("2").closest("span");
    expect(current).toHaveAttribute("aria-current", "step");
  });

  it("renders all step titles", () => {
    render(<Stepper steps={steps} currentStep={0} />);
    expect(screen.getByText("Account")).toBeInTheDocument();
    expect(screen.getByText("Profile")).toBeInTheDocument();
    expect(screen.getByText("Done")).toBeInTheDocument();
  });
});
