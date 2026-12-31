import { ToggleGroup, ToggleGroupItem } from "@repo/ui/components/toggle-group";
import { render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";

type FormatProps = {
  multiple?: boolean;
  disabled?: boolean;
  onValueChange?: (value: string[]) => void;
};

const Format = ({ multiple, disabled, onValueChange }: FormatProps) => (
  <ToggleGroup
    aria-label="Format"
    multiple={multiple}
    disabled={disabled}
    variant="outline"
    size="sm"
    onValueChange={(value: string[]) => onValueChange?.(value)}
  >
    <ToggleGroupItem value="bold">Bold</ToggleGroupItem>
    <ToggleGroupItem value="italic">Italic</ToggleGroupItem>
  </ToggleGroup>
);

const bold = () => screen.getByRole("button", { name: "Bold" });
const italic = () => screen.getByRole("button", { name: "Italic" });

describe("ToggleGroup", () => {
  it("hands its variant and size to every item", () => {
    render(<Format />);

    expect(screen.getByRole("group", { name: "Format" })).toBeInTheDocument();
    for (const item of screen.getAllByRole("button")) {
      expect(item).toHaveAttribute("data-variant", "outline");
      expect(item).toHaveAttribute("data-size", "sm");
    }
  });

  it("keeps one item pressed by default", async () => {
    const onValueChange = vi.fn();
    render(<Format onValueChange={onValueChange} />);

    await userEvent.click(bold());
    await userEvent.click(italic());

    expect(onValueChange).toHaveBeenLastCalledWith(["italic"]);
    expect(bold()).toHaveAttribute("aria-pressed", "false");
    expect(italic()).toHaveAttribute("aria-pressed", "true");
  });

  it("allows several pressed items with multiple", async () => {
    const onValueChange = vi.fn();
    render(<Format multiple onValueChange={onValueChange} />);

    await userEvent.click(bold());
    await userEvent.click(italic());

    expect(onValueChange).toHaveBeenLastCalledWith(["bold", "italic"]);
  });

  it("moves focus between items with the arrow keys", async () => {
    render(<Format />);

    await userEvent.tab();
    await userEvent.keyboard("{ArrowRight}");

    expect(italic()).toHaveFocus();
  });

  it("ignores clicks when disabled", async () => {
    const onValueChange = vi.fn();
    render(<Format disabled onValueChange={onValueChange} />);

    await userEvent.click(bold());

    expect(onValueChange).not.toHaveBeenCalled();
  });

  it("lets an item choose its own look when the group does not", () => {
    render(
      <ToggleGroup aria-label="Plain" variant={null} size={null} spacing={0}>
        <ToggleGroupItem value="a" variant="outline" size="lg">
          A
        </ToggleGroupItem>
      </ToggleGroup>,
    );
    const item = screen.getByRole("button", { name: "A" });

    expect(item).toHaveAttribute("data-variant", "outline");
    expect(item).toHaveAttribute("data-size", "lg");
    expect(screen.getByRole("group").style.getPropertyValue("--gap")).toBe("0");
  });
});
