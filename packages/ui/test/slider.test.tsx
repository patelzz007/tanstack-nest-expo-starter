import { Slider } from "@repo/ui/components/slider";
import { act, render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";

describe("Slider", () => {
  it("has one thumb per array value", () => {
    render(<Slider defaultValue={[20, 80]} />);

    const thumbs = screen.getAllByRole("slider", { hidden: true });
    expect(thumbs.map((thumb) => thumb.getAttribute("aria-valuenow"))).toEqual(["20", "80"]);
  });

  it("has a single thumb for a single number value", () => {
    render(<Slider defaultValue={50} />);

    expect(screen.getAllByRole("slider", { hidden: true })).toHaveLength(1);
  });

  it("moves with the keyboard and stays within its bounds", async () => {
    const onValueChange = vi.fn();
    render(<Slider defaultValue={[5]} min={0} max={10} onValueChange={(value) => onValueChange(value)} />);
    const thumb = screen.getByRole("slider", { hidden: true });

    // Edge-aligned thumbs stay invisible until measured, which jsdom never does, so Tab skips them.
    act(() => thumb.focus());
    await userEvent.keyboard("{ArrowRight}");
    expect(onValueChange).toHaveBeenLastCalledWith([6]);

    await userEvent.keyboard("{End}{ArrowRight}");
    expect(thumb).toHaveAttribute("aria-valuenow", "10");

    await userEvent.keyboard("{Home}");
    expect(thumb).toHaveAttribute("aria-valuenow", "0");
  });

  it("does not move a controlled value by itself", async () => {
    const onValueChange = vi.fn();
    render(<Slider value={[30]} onValueChange={(value) => onValueChange(value)} />);

    act(() => screen.getByRole("slider", { hidden: true }).focus());
    await userEvent.keyboard("{ArrowRight}");

    expect(onValueChange).toHaveBeenCalledWith([31]);
    expect(screen.getByRole("slider", { hidden: true })).toHaveAttribute("aria-valuenow", "30");
  });

  it("cannot be operated when disabled", () => {
    render(<Slider defaultValue={[30]} disabled />);

    expect(screen.getByRole("slider", { hidden: true })).toBeDisabled();
  });
});

describe("Slider without a value", () => {
  it("is a range with both thumbs resting at the minimum", () => {
    render(<Slider min={10} />);

    const thumbs = screen.getAllByRole("slider", { hidden: true });
    expect(thumbs.map((thumb) => thumb.getAttribute("aria-valuenow"))).toEqual(["10", "10"]);
  });
});
