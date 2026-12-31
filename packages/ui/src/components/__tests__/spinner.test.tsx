import { Spinner } from "@repo/ui/components/spinner";
import { render, screen } from "@testing-library/react";

describe("Spinner", () => {
  it("announces itself as loading", () => {
    render(<Spinner />);

    expect(screen.getByRole("status", { name: "Loading" })).toHaveClass("animate-spin");
  });

  it("accepts a more specific label and size", () => {
    render(<Spinner ariaLabel="Saving" className="size-8" />);

    expect(screen.getByRole("status", { name: "Saving" })).toHaveClass("size-8");
    expect(screen.getByRole("status")).not.toHaveClass("size-4");
  });

  it("is decorative when hidden", () => {
    const { container } = render(<Spinner aria-hidden />);

    expect(screen.queryByRole("status")).not.toBeInTheDocument();
    expect(container.querySelector("svg")).toHaveAttribute("aria-hidden", "true");
  });
});
