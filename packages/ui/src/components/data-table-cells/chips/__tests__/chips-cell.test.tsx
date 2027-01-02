import { ChipsCell, type CellChip, type ChipsCellConfig } from "@repo/ui/components/data-table-cells/chips/chips-cell";
import { DataTableCellFormatProvider } from "@repo/ui/components/data-table-cells/shared/cell-format-context";
import { DATA_TABLE_CELL_DENSITIES, type DataTableCellDensity } from "@repo/ui/components/data-table-cells/shared/cell-types";
import { UiKitLabelsProvider } from "@repo/ui/components/ui-kit-labels-provider";
import { UI_KIT_LANGUAGE_PACKS } from "@repo/ui/lib/labels/all-language-packs";
import { cleanup, render, screen, type RenderResult } from "@testing-library/react";
import userEvent from "@testing-library/user-event";

import { accessibilityViolations } from "../../../../../test/axe";
import { renderOnServerThenHydrate } from "../../../../../test/server-render";

afterEach(() => {
  cleanup();
});

interface Prospect {
  readonly company: string;
  readonly lists: readonly CellChip[];
}

/** A prospect on `labels`, each a chip. */
function prospect(...labels: readonly string[]): Prospect {
  return { company: "Acme", lists: labels.map((label): CellChip => ({ label })) };
}

const ON_LISTS: ChipsCellConfig<Prospect> = { chips: (row) => row.lists };

/** Renders one chips cell. */
function renderChips(row: Prospect, config: ChipsCellConfig<Prospect> = ON_LISTS, density?: DataTableCellDensity): RenderResult {
  return render(<ChipsCell row={row} value={null} config={config} density={density} className="extra" />);
}

/** Every chip's words, in order. */
function chipTexts(container: HTMLElement): readonly string[] {
  return [...container.querySelectorAll('[data-slot="cell-chip"]')].map((chip) => chip.textContent);
}

describe("ChipsCell", () => {
  it("shows each label as a chip in the column's variant", async () => {
    const { container } = renderChips(prospect("Webinar", "Trial"));
    expect(chipTexts(container)).toEqual(["Webinar", "Trial"]);
    const root = container.querySelector('[data-slot="cell-chips"]');
    expect(root?.className).toContain("extra");
    expect(container.querySelector('[data-slot="cell-chip"]')?.getAttribute("data-variant")).toBe("secondary");
    expect(screen.queryByRole("button")).toBeNull();
    expect(await accessibilityViolations(container)).toEqual([]);
  });

  it("uses a chip's own variant over the column's, and gives each chip its full words as a title", () => {
    const row: Prospect = { company: "Acme", lists: [{ label: "Hot lead", variant: "red" }, { label: "Partner" }] };
    const { container } = renderChips(row, { ...ON_LISTS, variant: "outline" });
    const chips = [...container.querySelectorAll('[data-slot="cell-chip"]')];
    expect(chips.map((chip) => chip.getAttribute("data-variant"))).toEqual(["red", "outline"]);
    expect(chips.map((chip) => chip.getAttribute("title"))).toEqual(["Hot lead", "Partner"]);
  });

  it("folds the chips past the limit into +N, named and listed in a tooltip", async () => {
    const { container } = renderChips(prospect("A", "B", "C", "D", "E"));
    expect(chipTexts(container)).toEqual(["A", "B", "C"]);
    const more = screen.getByRole("button", { name: "2 more: D, E" });
    expect(more.textContent).toBe("+2");
    expect(more.getAttribute("data-slot")).toBe("cell-overflow");
    expect(await accessibilityViolations(container)).toEqual([]);
    await userEvent.hover(more);
    const list = await screen.findByText("D, E");
    expect(list.getAttribute("data-slot")).toBe("cell-overflow-list");
    expect(list.className).toContain("motion-reduce:animate-none");
  });

  it("opens the overflow list from the keyboard", async () => {
    renderChips(prospect("A", "B"), { ...ON_LISTS, maxVisible: 1 });
    await userEvent.tab();
    expect(screen.getByRole("button", { name: "1 more: B" })).toBe(document.activeElement);
    expect(await screen.findByText("B", { selector: '[data-slot="cell-overflow-list"]' })).toBeDefined();
  });

  it("keeps at least one chip, ignores a limit that is not a whole number, skips empty labels and bounds the list", () => {
    const { container, unmount } = renderChips(prospect("A", "B", "C", "D"), { ...ON_LISTS, maxVisible: 0 });
    expect(chipTexts(container)).toEqual(["A"]);
    unmount();
    const fractional = renderChips(prospect("A", "B", "C", "D"), { ...ON_LISTS, maxVisible: 1.5 });
    expect(chipTexts(fractional.container)).toEqual(["A", "B", "C"]);
    fractional.unmount();
    const blanks = renderChips(prospect("", "A", ""));
    expect(chipTexts(blanks.container)).toEqual(["A"]);
    blanks.unmount();
    const many = Array.from({ length: 150 }, (_, index) => `L${String(index)}`);
    renderChips(prospect(...many), { ...ON_LISTS, maxVisible: 2 });
    expect(screen.getByRole("button").textContent).toBe("+98");
  });

  it("shows the empty placeholder when the row has no chips", () => {
    renderChips(prospect());
    expect(screen.getByText("No value")).toBeDefined();
    cleanup();
    renderChips(prospect("", ""));
    expect(screen.getByText("No value")).toBeDefined();
  });
});

describe("ChipsCell's densities, direction, language and server render", () => {
  it("uses the small badge when compact and sizes the overflow to each density", () => {
    for (const density of DATA_TABLE_CELL_DENSITIES) {
      const { container, unmount } = renderChips(prospect("A", "B"), { ...ON_LISTS, maxVisible: 1 }, density);
      const chip = container.querySelector('[data-slot="cell-chip"]');
      expect(chip?.className).toContain(density === "compact" ? "h-4.5" : "h-5");
      expect(screen.getByRole("button").className).toContain(density === "compact" ? "text-xs" : "text-sm");
      unmount();
    }
  });

  it("writes the overflow count in the provider's locale", () => {
    const many = Array.from({ length: 100 }, (_, index) => `L${String(index)}`);
    render(
      <DataTableCellFormatProvider locale="en-MY">
        <ChipsCell row={prospect(...many)} value={null} config={{ ...ON_LISTS, maxVisible: 1 }} />
      </DataTableCellFormatProvider>,
    );
    expect(screen.getByRole("button").textContent).toBe("+99");
  });

  it("lays the chips out in reading order in a right-to-left table", async () => {
    const { container } = render(
      <div dir="rtl">
        <ChipsCell row={prospect("A", "B", "C", "D")} value={null} config={ON_LISTS} />
      </div>,
    );
    expect(container.querySelector('[data-slot="cell-chips"]')?.className).toContain("inline-flex");
    expect(await accessibilityViolations(container)).toEqual([]);
  });

  it("names the overflow in the provider's language", () => {
    render(
      <UiKitLabelsProvider labels={UI_KIT_LANGUAGE_PACKS.ms}>
        <ChipsCell row={prospect("A", "B")} value={null} config={{ ...ON_LISTS, maxVisible: 1 }} />
      </UiKitLabelsProvider>,
    );
    expect(screen.getByRole("button", { name: "1 lagi: B" })).toBeDefined();
  });

  it("renders on the server and hydrates without a mismatch", () => {
    const report = renderOnServerThenHydrate(<ChipsCell row={prospect("A", "B", "C", "D")} value={null} config={ON_LISTS} />);
    expect(report.html).toContain('aria-label="1 more: D"');
    expect(report.container.textContent).toBe("ABC+1");
    expect(report.recoverableErrors).toBe(0);
    expect(report.consoleErrors).toBe(0);
    report.unmount();
  });
});
