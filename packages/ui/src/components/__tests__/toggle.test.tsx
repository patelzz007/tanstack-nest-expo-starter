import { Toggle } from "@repo/ui/components/toggle";
import { render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";

describe("Toggle", () => {
  it("flips its pressed state and reports it", async () => {
    const onPressedChange = vi.fn();
    render(<Toggle onPressedChange={(pressed) => onPressedChange(pressed)}>Bold</Toggle>);
    const button = screen.getByRole("button", { name: "Bold", pressed: false });

    await userEvent.click(button);
    expect(button).toHaveAttribute("aria-pressed", "true");
    expect(onPressedChange).toHaveBeenLastCalledWith(true);

    await userEvent.keyboard("{Enter}");
    expect(button).toHaveAttribute("aria-pressed", "false");
  });

  it("cannot be pressed when disabled", async () => {
    const onPressedChange = vi.fn();
    render(
      <Toggle disabled onPressedChange={(pressed) => onPressedChange(pressed)}>
        Bold
      </Toggle>,
    );

    await userEvent.click(screen.getByRole("button"));

    expect(screen.getByRole("button")).toBeDisabled();
    expect(onPressedChange).not.toHaveBeenCalled();
  });

  it("applies the variant and size styles", () => {
    render(
      <Toggle variant="outline" size="lg">
        Bold
      </Toggle>,
    );

    expect(screen.getByRole("button")).toHaveClass("border-input", "h-11");
  });
});
