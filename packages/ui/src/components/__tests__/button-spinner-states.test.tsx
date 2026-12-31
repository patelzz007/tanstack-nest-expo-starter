import { Button } from "@repo/ui/components/button";
import { Spinner } from "@repo/ui/components/spinner";
// A loading button is disabled, marked, and shows a hidden spinner; a spinner that is not hidden is a named status.
import { render, screen } from "@testing-library/react";

describe("Button loading", () => {
  it("disables itself, marks loading and shows a decorative spinner", (): void => {
    render(<Button loading>Save</Button>);
    const button = screen.getByRole("button", { name: "Save" });
    expect(button.hasAttribute("disabled")).toBe(true);
    expect(button.dataset.loading).toBe("");
    expect(button.querySelector('[data-slot="spinner"]')?.getAttribute("aria-hidden")).toBe("true");
  });
});

describe("Spinner", () => {
  it("is a named status unless it is hidden", (): void => {
    render(<Spinner ariaLabel="Saving" />);
    expect(screen.getByRole("status", { name: "Saving" }).dataset.slot).toBe("spinner");
  });
});
