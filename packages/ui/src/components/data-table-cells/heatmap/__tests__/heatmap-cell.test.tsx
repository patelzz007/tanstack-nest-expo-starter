import type { CellScalar } from "@repo/ui-kit-logic";
import { HeatmapCell, type HeatmapCellConfig } from "@repo/ui/components/data-table-cells/heatmap/heatmap-cell";
import { DataTableCellFormatProvider } from "@repo/ui/components/data-table-cells/shared/cell-format-context";
import { DATA_TABLE_CELL_DENSITIES, type DataTableCellDensity } from "@repo/ui/components/data-table-cells/shared/cell-types";
import { UiKitLabelsProvider } from "@repo/ui/components/ui-kit-labels-provider";
import { UI_KIT_LANGUAGE_PACKS } from "@repo/ui/lib/labels/all-language-packs";
import { cleanup, render, screen, type RenderResult } from "@testing-library/react";

import { accessibilityViolations } from "../../../../../test/axe";

afterEach(() => {
  cleanup();
});

interface Store {
  readonly code: string;
  readonly overdue: boolean;
}

const STORE: Store = { code: "KL-01", overdue: false };

/** Renders one heatmap cell for `STORE`. */
function renderHeat(value: CellScalar, config: HeatmapCellConfig<Store> = {}, density?: DataTableCellDensity): RenderResult {
  return render(<HeatmapCell row={STORE} value={value} config={config} density={density} className="extra" />);
}

/** The heatmap cell's root inside `container`. */
function heat(container: HTMLElement): HTMLElement | null {
  return container.querySelector('[data-slot="heatmap-cell"]');
}

describe("HeatmapCell", () => {
  it("tints the value by its level over 0–100 and names the level", async () => {
    const { container } = renderHeat(82);
    const cell = heat(container);
    expect(cell?.getAttribute("data-level")).toBe("veryHigh");
    expect(cell?.className).toContain("bg-info-foreground/90");
    expect(cell?.className).toContain("text-background");
    expect(cell?.className).toContain("extra");
    expect(screen.getByText("82").getAttribute("aria-hidden")).toBe("true");
    expect(screen.getByText("82, very high").className).toBe("sr-only");
    expect(await accessibilityViolations(container)).toEqual([]);
  });

  it("reaches every level across the range", () => {
    const expected: readonly (readonly [number, string])[] = [
      [5, "veryLow"],
      [25, "low"],
      [50, "medium"],
      [70, "high"],
      [95, "veryHigh"],
    ];
    for (const [value, level] of expected) {
      const { container, unmount } = renderHeat(value);
      expect(heat(container)?.getAttribute("data-level")).toBe(level);
      unmount();
    }
  });

  it("uses its own range, or explicit cut points", () => {
    const ranged = renderHeat(150, { min: 100, max: 200 });
    expect(heat(ranged.container)?.getAttribute("data-level")).toBe("medium");
    ranged.unmount();
    const cut = renderHeat(15, { thresholds: [10, 20, 30, 40] });
    expect(heat(cut.container)?.getAttribute("data-level")).toBe("low");
  });

  it("writes the value in a number or a percentage format", () => {
    const { unmount } = renderHeat(1234.5, { max: 2000, format: { maximumFractionDigits: 0 } });
    expect(screen.getByText("1,235, high")).toBeDefined();
    unmount();
    const percent = renderHeat(82.4, { percentage: {} });
    expect(screen.getByText("82.4%, very high")).toBeDefined();
    percent.unmount();
    renderHeat(0.5, { percentage: { input: "ratio" }, max: 1 });
    expect(screen.getByText("50%, medium")).toBeDefined();
  });

  it("takes a fixed or per-row tone", () => {
    const { container, rerender } = renderHeat(10, { tone: "success" });
    expect(heat(container)?.className).toContain("bg-success-foreground/10");
    expect(heat(container)?.className).toContain("text-foreground");
    const perRow: HeatmapCellConfig<Store> = { tone: "success", toneFor: (store) => (store.overdue ? "danger" : null) };
    rerender(<HeatmapCell row={{ code: "PG-02", overdue: true }} value={10} config={perRow} />);
    expect(heat(container)?.className).toContain("bg-destructive-foreground/10");
    rerender(<HeatmapCell row={STORE} value={10} config={perRow} />);
    expect(heat(container)?.className).toContain("bg-info-foreground/10");
  });

  it("shows the empty placeholder for a missing value", () => {
    const { container } = renderHeat(null);
    expect(screen.getByText("No value")).toBeDefined();
    expect(heat(container)).toBeNull();
  });

  it("shows the invalid placeholder for text, an undrawable range or bad cut points", () => {
    const text = renderHeat("hot");
    expect(screen.getByText("Invalid value")).toBeDefined();
    text.unmount();
    const range = renderHeat(5, { min: 10, max: 10 });
    expect(screen.getByText("Invalid value")).toBeDefined();
    range.unmount();
    renderHeat(5, { thresholds: [3, 2, 1, 0] });
    expect(screen.getByText("Invalid value")).toBeDefined();
  });

  it("sizes its text and padding to each density, and to the provider's", () => {
    const classes: Record<DataTableCellDensity, readonly [string, string]> = {
      compact: ["text-xs", "px-1"],
      default: ["text-sm", "px-1.5"],
      spacious: ["text-sm", "px-2"],
    };
    for (const density of DATA_TABLE_CELL_DENSITIES) {
      const { container, unmount } = renderHeat(40, {}, density);
      const [size, padding] = classes[density];
      expect(heat(container)?.className).toContain(size);
      expect(heat(container)?.className.split(" ")).toContain(padding);
      unmount();
    }
    const { container } = render(
      <DataTableCellFormatProvider locale="de-DE" density="compact">
        <HeatmapCell row={STORE} value={1234.5} config={{ max: 2000 }} />
      </DataTableCellFormatProvider>,
    );
    expect(screen.getByText("1.234,5, high")).toBeDefined();
    expect(heat(container)?.className).toContain("text-xs");
  });

  it("aligns to the inline end in a right-to-left table", async () => {
    const { container } = render(
      <div dir="rtl">
        <HeatmapCell row={STORE} value={55} config={{}} />
      </div>,
    );
    expect(heat(container)?.className).toContain("justify-end");
    expect(await accessibilityViolations(container)).toEqual([]);
  });

  it("names the level in the provider's language", () => {
    render(
      <UiKitLabelsProvider labels={UI_KIT_LANGUAGE_PACKS.ta}>
        <HeatmapCell row={STORE} value={82} config={{ percentage: {} }} />
      </UiKitLabelsProvider>,
    );
    expect(screen.getByText(UI_KIT_LANGUAGE_PACKS.ta.dataTableCells.heatmap("82%", "veryHigh"))).toBeDefined();
  });
});
