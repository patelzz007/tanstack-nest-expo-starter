import {
  Select,
  SelectArrow,
  SelectContent,
  SelectEmpty,
  SelectGroup,
  SelectItem,
  SelectLabel,
  SelectSeparator,
  SelectTrigger,
  SelectValue,
} from "@repo/ui/components/select";
// The select's smaller parts. A value formatter writes the chosen value its own way, and shows the placeholder (or
// nothing) while there is none. Open, the popup holds groups with labels, a separator, an arrow, items with their own
// classes, and an empty state whose action runs.
import { act, cleanup, fireEvent, render, screen } from "@testing-library/react";

const FRUITS: readonly { readonly value: string; readonly label: string }[] = [
  { value: "apple", label: "Apple" },
  { value: "kale", label: "Kale" },
];

function shout(value: string): string {
  return value.toUpperCase();
}

describe("select parts", () => {
  it("formats the chosen value, and shows the placeholder or nothing while there is none", (): void => {
    render(
      <Select<string> items={FRUITS} defaultValue="apple">
        <SelectTrigger aria-label="Fruit">
          <SelectValue formatValue={shout} placeholder="Pick one" />
        </SelectTrigger>
      </Select>,
    );
    expect(screen.getByRole("combobox", { name: "Fruit" }).textContent).toContain("APPLE");
    cleanup();

    const { rerender } = render(
      <Select<string> items={FRUITS} value={null}>
        <SelectTrigger aria-label="Fruit">
          <SelectValue formatValue={shout} placeholder="Pick one" />
        </SelectTrigger>
      </Select>,
    );
    expect(screen.getByRole("combobox", { name: "Fruit" }).textContent).toContain("Pick one");

    rerender(
      <Select<string> items={FRUITS} value={null}>
        <SelectTrigger aria-label="Fruit">
          <SelectValue formatValue={shout} />
        </SelectTrigger>
      </Select>,
    );
    expect(screen.getByRole("combobox", { name: "Fruit" }).textContent).not.toContain("Pick one");
  });

  it("draws groups, labels, a separator, an arrow and items with their own classes, and runs the empty state's action", (): void => {
    const onAction = vi.fn<() => void>();
    render(
      <Select<string> items={FRUITS} defaultOpen>
        <SelectTrigger aria-label="Fruit">
          <SelectValue placeholder="Pick one" />
        </SelectTrigger>
        <SelectContent>
          <SelectArrow />
          <SelectGroup>
            <SelectLabel>Fruit</SelectLabel>
            <SelectItem value="apple" className="fruit-row">
              Apple
            </SelectItem>
          </SelectGroup>
          <SelectSeparator />
          <SelectGroup>
            <SelectLabel>Greens</SelectLabel>
            <SelectItem value="kale">Kale</SelectItem>
          </SelectGroup>
          <SelectEmpty text="Nothing here" actionLabel="Add one" onAction={onAction} />
        </SelectContent>
      </Select>,
    );
    expect(screen.getByText("Greens")).toBeTruthy();
    expect(screen.getByRole("option", { name: "Apple" }).className).toContain("fruit-row");
    expect(document.querySelector("[data-slot=select-separator]")).not.toBeNull();
    act((): void => {
      fireEvent.click(screen.getByRole("button", { name: "Add one" }));
    });
    expect(onAction).toHaveBeenCalledTimes(1);
  });
});
