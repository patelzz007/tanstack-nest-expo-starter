import { Checkbox } from "@repo/ui/components/checkbox";
import { render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";

describe("Checkbox", () => {
  it("toggles by click, label and Space", async () => {
    const onCheckedChange = vi.fn();
    render(
      <label>
        <Checkbox onCheckedChange={onCheckedChange} />
        Accept terms
      </label>,
    );
    const box = screen.getByRole("checkbox", { name: "Accept terms" });

    await userEvent.click(box);
    expect(box).toBeChecked();
    await userEvent.click(screen.getByText("Accept terms"));
    expect(box).not.toBeChecked();
    box.focus();
    await userEvent.keyboard(" ");

    expect(box).toBeChecked();
    expect(onCheckedChange.mock.calls.map(([checked]) => checked)).toEqual([true, false, true]);
  });

  it("stays as the parent says when controlled", async () => {
    const onCheckedChange = vi.fn();
    render(<Checkbox aria-label="Pinned" checked={false} onCheckedChange={onCheckedChange} />);

    await userEvent.click(screen.getByRole("checkbox"));

    expect(onCheckedChange.mock.lastCall?.at(0)).toBe(true);
    expect(screen.getByRole("checkbox")).not.toBeChecked();
  });

  it("cannot be toggled when disabled", async () => {
    const onCheckedChange = vi.fn();
    render(<Checkbox aria-label="Locked" disabled onCheckedChange={onCheckedChange} />);

    await userEvent.click(screen.getByRole("checkbox"));

    expect(screen.getByRole("checkbox")).toHaveAttribute("aria-disabled", "true");
    expect(onCheckedChange).not.toHaveBeenCalled();
  });
});
