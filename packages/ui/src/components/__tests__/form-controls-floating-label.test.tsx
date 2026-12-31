import { Checkbox } from "@repo/ui/components/checkbox";
import { Combobox, ComboboxInput } from "@repo/ui/components/combobox";
import { NativeSelect, NativeSelectOption } from "@repo/ui/components/native-select";
import { Select, SelectTrigger, SelectValue } from "@repo/ui/components/select";
import { ToggleGroup, ToggleGroupItem } from "@repo/ui/components/toggle-group";
import { render, screen } from "@testing-library/react";

import { accessibilityViolations } from "../../../test/axe";

const items = [{ value: "s", label: "Small" }];

describe("floating labels", () => {
  it.each(["own-id", undefined])("name a native select, a select and a combobox (id %s)", async (id) => {
    const { container } = render(
      <>
        <NativeSelect label="Size" id={id && `${id}-native`}>
          <NativeSelectOption value="s">Small</NativeSelectOption>
        </NativeSelect>
        <Select items={items}>
          <SelectTrigger label="Fit" id={id && `${id}-select`} fullWidth={id === undefined}>
            <SelectValue />
          </SelectTrigger>
        </Select>
        <Combobox items={["Red"]}>
          <ComboboxInput label="Colour" id={id && `${id}-combobox`} showTrigger={false} />
        </Combobox>
      </>,
    );

    expect(screen.getByRole("combobox", { name: "Size" }).tagName).toBe("SELECT");
    expect(screen.getByRole("combobox", { name: "Fit" })).toHaveAttribute("data-slot", "select-trigger");
    expect(screen.getByRole("combobox", { name: "Colour" }).tagName).toBe("INPUT");
    expect(await accessibilityViolations(container)).toEqual([]);
  });

  it("marks a busy native select, and an invalid select from its Root", () => {
    render(
      <>
        <NativeSelect label="Size" loading />
        <Select items={items} invalid>
          <SelectTrigger aria-label="Fit" fullWidth={false}>
            <SelectValue />
          </SelectTrigger>
        </Select>
      </>,
    );

    expect(screen.getByRole("combobox", { name: "Size" })).toHaveAttribute("aria-busy", "true");
    expect(screen.getByRole("combobox", { name: "Fit" })).toHaveAttribute("aria-invalid", "true");
    expect(screen.getByRole("combobox", { name: "Fit" })).toHaveClass("w-fit");
  });
});

describe("busy controls", () => {
  it("marks a checkbox and a toggle group item as loading", () => {
    render(
      <>
        <Checkbox aria-label="Saved" loading />
        <ToggleGroup aria-label="Format">
          <ToggleGroupItem value="bold" loading>
            Bold
          </ToggleGroupItem>
        </ToggleGroup>
      </>,
    );

    expect(screen.getByRole("checkbox")).toHaveAttribute("data-loading", "");
    expect(screen.getByRole("button", { name: "Bold" })).toBeDisabled();
    expect(screen.getByRole("button", { name: "Bold" })).toHaveAttribute("data-loading", "");
  });
});
