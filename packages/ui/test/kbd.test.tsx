import { Kbd, KbdGroup } from "@repo/ui/components/kbd";
import { render, screen } from "@testing-library/react";

describe("Kbd", () => {
  it("uses a kbd element so the key is exposed as keyboard input", () => {
    render(<Kbd title="Command">⌘</Kbd>);

    expect(screen.getByTitle("Command").tagName).toBe("KBD");
    expect(screen.getByTitle("Command")).toHaveTextContent("⌘");
  });

  it("keeps every key of a shortcut inside one group, in order", () => {
    render(
      <KbdGroup aria-label="Save">
        <Kbd>Ctrl</Kbd>
        <Kbd>S</Kbd>
      </KbdGroup>,
    );

    const group = screen.getByLabelText("Save");
    expect(group.tagName).toBe("KBD");
    expect(Array.from(group.children, (key) => key.textContent)).toEqual(["Ctrl", "S"]);
  });

  it("merges a custom class with its own", () => {
    render(<Kbd className="custom">K</Kbd>);

    expect(screen.getByText("K")).toHaveClass("custom", "pointer-events-none");
  });
});
