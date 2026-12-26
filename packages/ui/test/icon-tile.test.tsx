import { IconTile } from "@repo/ui/components/icon-tile";
import { render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";

describe("IconTile", () => {
  it("renders a span with the default variant and size", () => {
    render(<IconTile>A</IconTile>);
    const tile = screen.getByText("A");

    expect(tile.tagName).toBe("SPAN");
    expect(tile).toHaveAttribute("data-slot", "icon-tile");
    expect(tile).toHaveAttribute("data-variant", "outline");
    expect(tile).toHaveAttribute("data-size", "default");
  });

  it("reports the chosen variant and size and applies the full radius", () => {
    render(
      <IconTile variant="soft" size="xl" radius="full">
        B
      </IconTile>,
    );
    const tile = screen.getByText("B");

    expect(tile).toHaveAttribute("data-variant", "soft");
    expect(tile).toHaveAttribute("data-size", "xl");
    expect(tile.className).toContain("[--icon-tile-radius:calc(infinity*1px)]");
  });

  it("composes onto another element through render", async () => {
    const onClick = vi.fn();
    render(
      <IconTile render={<button type="button" />} onClick={onClick}>
        Go
      </IconTile>,
    );

    await userEvent.click(screen.getByRole("button", { name: "Go" }));

    expect(onClick).toHaveBeenCalledTimes(1);
    expect(screen.getByRole("button")).toHaveAttribute("data-slot", "icon-tile");
  });
});
