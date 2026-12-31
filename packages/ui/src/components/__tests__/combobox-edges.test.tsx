import {
  Combobox,
  ComboboxChip,
  ComboboxChips,
  ComboboxChipsInput,
  ComboboxCreate,
  useComboboxAnchor,
} from "@repo/ui/components/combobox";
import { DEFAULT_COMBOBOX_LABELS } from "@repo/ui/components/combobox-context";
import { extractStringChild, useComboboxContext } from "@repo/ui/components/combobox-context";
// The combobox's remaining edges. Chips take the Root's cap when they set none; a chip whose label is not plain text
// gets the generic remove name, and a chip can go without its remove button. The create row hands its query back.
// The parts' context throws outside a Combobox, a chip label that is not text reads as none, and the anchor ref
// starts empty.
import { fireEvent, render, renderHook, screen } from "@testing-library/react";

const FRUITS: readonly string[] = ["apple", "kale", "pear"];

function createLabel(query: string): string {
  return `Create "${query}"`;
}

describe("combobox chips", () => {
  it("take the Root's cap, name a non-text chip's remove generically, and leave out a remove button on request", (): void => {
    render(
      <Combobox<string, true> items={FRUITS} multiple defaultValue={["apple", "kale", "pear"]} maxChips={2}>
        <ComboboxChips>
          <ComboboxChip showRemove={false}>apple</ComboboxChip>
          <ComboboxChip>
            <b>kale</b>
          </ComboboxChip>
          <ComboboxChip>pear</ComboboxChip>
          <ComboboxChipsInput aria-label="Add fruit" />
        </ComboboxChips>
      </Combobox>,
    );

    expect(screen.getByText("apple")).toBeTruthy();
    expect(screen.getByText("kale")).toBeTruthy();
    expect(screen.queryByText("pear")).toBeNull();
    // apple shows no remove button; kale's is named without its label.
    expect(screen.getAllByRole("button", { name: DEFAULT_COMBOBOX_LABELS.removeOptionFallback })).toHaveLength(1);
    expect(screen.getByLabelText(DEFAULT_COMBOBOX_LABELS.moreSelected).textContent).toBe("+1");
  });
});

describe("ComboboxCreate", () => {
  it("hands the typed query back when chosen", (): void => {
    const onCreate = vi.fn<(query: string) => void>();
    render(<ComboboxCreate query="plum" createLabel={createLabel} onCreate={onCreate} />);

    fireEvent.click(screen.getByRole("button", { name: 'Create "plum"' }));

    expect(onCreate).toHaveBeenCalledWith("plum");
  });
});

describe("combobox context helpers", () => {
  it("throws for a part outside a Combobox", (): void => {
    expect((): void => {
      renderHook(useComboboxContext);
    }).toThrow("Combobox parts must be rendered inside <Combobox>.");
  });

  it("reads a chip's text label, and none from anything else", (): void => {
    expect(extractStringChild("apple")).toBe("apple");
    expect(extractStringChild(<b>kale</b>)).toBeUndefined();
  });

  it("starts the anchor ref empty", (): void => {
    const { result } = renderHook(useComboboxAnchor);

    expect(result.current.current).toBeNull();
  });
});
