import { LIST_SLOT_INDEX } from "@repo/ui-kit-logic";
import {
  Select,
  SelectChip,
  SelectChips,
  SelectClear,
  SelectClearAll,
  SelectContent,
  SelectEmpty,
  SelectItem,
  SelectTrigger,
  SelectValue,
  type SelectLabels,
  type SelectOption,
} from "@repo/ui/components/select";
import { DEFAULT_SELECT_LABELS } from "@repo/ui/components/select-context";
import { describeSelection, resolveSelectOptionLabel, useSelectContext } from "@repo/ui/components/select-context";
import { act, fireEvent, render, renderHook, screen } from "@testing-library/react";
import * as React from "react";

const FRENCH_LABELS: SelectLabels = {
  clearSelection: "Effacer",
  clearAll: "Tout effacer",
  moreSelected: "Autres options",
  removeOption: (value: string): string => `Retirer ${value}`,
  loading: "Chargement…",
  empty: "Aucune option",
  nothingSelected: "Rien de sélectionné",
  selectedOne: (label: string): string => `${label} sélectionné`,
  selectedMany: (count: number, labels: string): string => `${count.toString()} sélectionnés : ${labels}`,
};

/** A Select with no options — for tests that only exercise copy/refs. */
const NO_OPTIONS: readonly SelectOption<string>[] = [];

const SINGLE_OPTION: readonly SelectOption<string>[] = [{ value: "a", label: "A" }];

/** Enum-style values whose raw form must never reach the trigger. */
const SCOPE_OPTIONS: readonly SelectOption<string>[] = [
  { value: "ALL_LOCATIONS", label: "All stores" },
  { value: "SELECTED", label: "Selected stores only" },
];

/** Stable no-op handler. */
function noop(): void {
  return;
}

describe("Select labels", () => {
  it("routes every part's copy through the Root's labels", (): void => {
    render(
      <Select items={NO_OPTIONS} labels={FRENCH_LABELS} loading open>
        <SelectTrigger>
          <SelectChips maxChips={1}>
            <SelectChip value="a" label="A" onRemove={noop} />
            <SelectChip value="b" label="B" onRemove={noop} />
          </SelectChips>
          <SelectClear onClear={noop} />
        </SelectTrigger>
        <SelectContent>
          <SelectEmpty />
        </SelectContent>
      </Select>,
    );
    expect(screen.getByRole("button", { name: "Effacer" })).toBeTruthy();
    expect(screen.getByRole("button", { name: "Retirer a" })).toBeTruthy();
    expect(screen.getByLabelText("Autres options").textContent).toBe("+1");
    expect(screen.getByText("Chargement…")).toBeTruthy();
    expect(screen.getByText("Aucune option")).toBeTruthy();
  });

  it("runs the clear and chip-remove actions without opening the select", (): void => {
    const onClear = vi.fn<() => void>();
    const onRemove = vi.fn<(value: string) => void>();
    render(
      <Select items={NO_OPTIONS}>
        <SelectTrigger>
          <SelectChips>
            <SelectChip value="a" label="A" onRemove={onRemove} />
          </SelectChips>
          <SelectClear onClear={onClear} />
        </SelectTrigger>
      </Select>,
    );
    const remove = screen.getByRole("button", { name: "Remove a" });
    fireEvent.pointerDown(remove);
    fireEvent.click(remove);
    expect(onRemove).toHaveBeenCalledWith("a");
    const clear = screen.getByRole("button", { name: "Clear selection" });
    fireEvent.pointerDown(clear);
    fireEvent.click(clear);
    expect(onClear).toHaveBeenCalledTimes(1);
    expect(screen.queryByRole("listbox")).toBeNull();
  });

  it("lets a part-level prop override the Root's labels", (): void => {
    render(
      <Select items={NO_OPTIONS} labels={FRENCH_LABELS}>
        <SelectTrigger>
          <SelectValue />
          <SelectClear ariaLabel="Reset language" onClear={noop} />
        </SelectTrigger>
      </Select>,
    );
    expect(screen.getByRole("button", { name: "Reset language" })).toBeTruthy();
  });

  it("reads the provider's select copy outside a Select (clear-all lives beside the trigger)", (): void => {
    render(<SelectClearAll onClearAll={noop} />);
    expect(screen.getByRole("button", { name: DEFAULT_SELECT_LABELS.clearAll })).toBeTruthy();
  });

  it("throws for a part that needs its Select when there is none", (): void => {
    expect((): void => {
      renderHook(useSelectContext);
    }).toThrow("Select parts must be rendered inside <Select>.");
  });

  it("describes selections for the live region with the supplied labels", (): void => {
    expect(describeSelection(null, SCOPE_OPTIONS, undefined, FRENCH_LABELS)).toBe("Rien de sélectionné");
    expect(describeSelection("ALL_LOCATIONS", SCOPE_OPTIONS, undefined, FRENCH_LABELS)).toBe("All stores sélectionné");
    expect(describeSelection(["ALL_LOCATIONS", "SELECTED"], SCOPE_OPTIONS, undefined, FRENCH_LABELS)).toBe(
      "2 sélectionnés : All stores, Selected stores only",
    );
  });

  it("describes a multiple selection in English by default", (): void => {
    expect(describeSelection(["ALL_LOCATIONS", "SELECTED"], SCOPE_OPTIONS, undefined, DEFAULT_SELECT_LABELS)).toBe(
      "2 selected: All stores, Selected stores only",
    );
  });
});

describe("Select refs", () => {
  it("forwards refs on SelectValue, SelectClear and SelectEmpty", (): void => {
    const valueRef = React.createRef<HTMLSpanElement>();
    const clearRef = React.createRef<HTMLSpanElement>();
    const emptyRef = React.createRef<HTMLDivElement>();
    render(
      <Select items={SINGLE_OPTION} open>
        <SelectTrigger>
          <SelectValue ref={valueRef} placeholder="Pick" />
          <SelectClear ref={clearRef} onClear={noop} />
        </SelectTrigger>
        <SelectContent>
          <SelectItem value="a">A</SelectItem>
          <SelectEmpty ref={emptyRef} />
        </SelectContent>
      </Select>,
    );
    expect(valueRef.current?.dataset.slot).toBe("select-value");
    expect(clearRef.current?.dataset.slot).toBe("select-clear");
    expect(emptyRef.current?.dataset.slot).toBe("select-empty");
  });
});

interface ScopeSelectProps {
  readonly value: string | null;
  readonly defaultOpen?: boolean;
  readonly onValueChange?: (value: string | null) => void;
  readonly announce?: boolean;
}

/** A controlled scope select — the shape every form field uses. */
function ScopeSelect({ value, defaultOpen = false, onValueChange = noop, announce }: ScopeSelectProps): React.JSX.Element {
  return (
    <Select<string>
      items={SCOPE_OPTIONS}
      value={value}
      onValueChange={onValueChange}
      defaultOpen={defaultOpen}
      announce={announce}
      ariaLabel="Availability"
    >
      <SelectTrigger>
        <SelectValue placeholder="Select availability" />
      </SelectTrigger>
      <SelectContent>
        {SCOPE_OPTIONS.map((option) => (
          <SelectItem key={option.value} value={option.value}>
            {option.label}
          </SelectItem>
        ))}
      </SelectContent>
    </Select>
  );
}

/** The trigger's value slot — scoped so an open popup's item text is never matched. */
function triggerValueText(): string | null | undefined {
  return screen.getByRole("combobox", { name: "Availability" }).querySelector("[data-slot='select-value']")?.textContent;
}

describe("Select value label", () => {
  it("shows the selected option's label in the closed trigger, never the raw value", (): void => {
    render(<ScopeSelect value="ALL_LOCATIONS" />);
    expect(screen.queryByRole("option")).toBeNull();
    expect(triggerValueText()).toBe("All stores");
  });

  it("shows the placeholder when nothing is selected", (): void => {
    render(<ScopeSelect value={null} />);
    expect(triggerValueText()).toBe("Select availability");
  });

  it("keeps the trigger text identical to the selected item's text", (): void => {
    render(<ScopeSelect value="SELECTED" defaultOpen />);
    expect(triggerValueText()).toBe(screen.getByRole("option", { name: "Selected stores only" }).textContent);
  });

  it("announces the chosen option's label in the live region", (): void => {
    const onValueChange = vi.fn<(value: string | null) => void>();
    render(<ScopeSelect value="ALL_LOCATIONS" onValueChange={onValueChange} />);
    act((): void => {
      fireEvent.click(screen.getByRole("combobox", { name: "Availability" }));
    });
    // A real mouse press: base-ui only commits a click that started on the item.
    const option = screen.getByRole("option", { name: "Selected stores only" });
    act((): void => {
      fireEvent.pointerDown(option, { pointerType: "mouse" });
      fireEvent.click(option);
    });
    expect(onValueChange.mock.calls[LIST_SLOT_INDEX.first]?.[LIST_SLOT_INDEX.first]).toBe("SELECTED");
    expect(document.querySelector("[data-slot='select-live-region']")?.textContent).toBe(
      DEFAULT_SELECT_LABELS.selectedOne("Selected stores only"),
    );
  });

  it("renders no live region of its own when told not to announce, and still hands back the pick", (): void => {
    const onValueChange = vi.fn<(value: string | null) => void>();
    const { container } = render(<ScopeSelect value="ALL_LOCATIONS" onValueChange={onValueChange} announce={false} />);
    act((): void => {
      fireEvent.click(screen.getByRole("combobox", { name: "Availability" }));
    });
    const option = screen.getByRole("option", { name: "Selected stores only" });
    act((): void => {
      fireEvent.pointerDown(option, { pointerType: "mouse" });
      fireEvent.click(option);
    });
    expect(onValueChange.mock.calls[LIST_SLOT_INDEX.first]?.[LIST_SLOT_INDEX.first]).toBe("SELECTED");
    expect(document.querySelector("[data-slot='select-live-region']")).toBeNull();
    expect(container.querySelector("[aria-live]")).toBeNull();
  });
});

describe("resolveSelectOptionLabel", () => {
  it("returns the matching option's label", (): void => {
    expect(resolveSelectOptionLabel("SELECTED", SCOPE_OPTIONS, undefined)).toBe("Selected stores only");
  });

  it("lets itemToStringLabel win over items, mirroring base-ui", (): void => {
    expect(resolveSelectOptionLabel("SELECTED", SCOPE_OPTIONS, (value: string): string => `custom ${value}`)).toBe(
      "custom SELECTED",
    );
  });

  it("falls back to the stringified value for a value outside the options", (): void => {
    expect(resolveSelectOptionLabel("UNKNOWN", SCOPE_OPTIONS, undefined)).toBe("UNKNOWN");
  });
});
