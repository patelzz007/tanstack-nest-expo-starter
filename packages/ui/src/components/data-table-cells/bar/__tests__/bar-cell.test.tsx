import type { CellScalar } from "@repo/ui-kit-logic";
import { BarCell, type BarCellConfig } from "@repo/ui/components/data-table-cells/bar/bar-cell";
import { DataTableCellFormatProvider } from "@repo/ui/components/data-table-cells/shared/cell-format-context";
import { DATA_TABLE_CELL_DENSITIES, type DataTableCellDensity } from "@repo/ui/components/data-table-cells/shared/cell-types";
import { UiKitLabelsProvider } from "@repo/ui/components/ui-kit-labels-provider";
import { UI_KIT_LANGUAGE_PACKS } from "@repo/ui/lib/labels/all-language-packs";
import { cleanup, render, screen, type RenderResult } from "@testing-library/react";

import { accessibilityViolations } from "../../../../../test/axe";

afterEach(() => {
  cleanup();
});

interface Region {
  readonly name: string;
  readonly quota: number | null;
  readonly budget: number | null;
}

const NORTH: Region = { name: "North", quota: 900, budget: 2000 };

/** Renders one bar cell for `NORTH`. */
function renderBar(value: CellScalar, config: BarCellConfig<Region>, density?: DataTableCellDensity): RenderResult {
  return render(<BarCell row={NORTH} value={value} config={config} density={density} className="extra" />);
}

/** The element marked with `slot` inside `container`, or `null`. */
function slot(container: HTMLElement, name: string): HTMLElement | null {
  return container.querySelector(`[data-slot="${name}"]`);
}

describe("BarCell as a value bar", () => {
  it("draws the value's share of the maximum and names it", async () => {
    const { container } = renderBar(950, { max: 1000 });
    const chart = screen.getByRole("img", { name: "950 of 1,000" });
    expect(chart.getAttribute("data-slot")).toBe("cell-bar-track");
    const fill = slot(container, "cell-bar-fill");
    expect(fill?.style.insetInlineStart).toBe("0%");
    expect(fill?.style.width).toBe("95%");
    expect(fill?.className).toContain("text-info-foreground");
    expect(slot(container, "cell-bar-zero")).toBeNull();
    expect(slot(container, "cell-bar-target")).toBeNull();
    expect(screen.getByText("950").getAttribute("aria-hidden")).toBe("true");
    const root = slot(container, "cell-bar");
    expect(root?.getAttribute("data-variant")).toBe("value");
    expect(root?.className).toContain("extra");
    expect(await accessibilityViolations(container)).toEqual([]);
  });

  it("uses a per-row maximum, a minimum, a format and a tone, and can hide the value", () => {
    const { container } = renderBar(1500, {
      max: 100,
      maxFor: (region) => region.budget,
      min: 1000,
      format: { notation: "compact" },
      tone: "success",
      showValue: false,
    });
    expect(screen.getByRole("img", { name: "1.5K of 2K" })).toBeDefined();
    expect(slot(container, "cell-bar-fill")?.style.width).toBe("50%");
    expect(slot(container, "cell-bar-fill")?.className).toContain("text-success-foreground");
    expect(screen.queryByText("1.5K")).toBeNull();
  });

  it("falls back to the fixed maximum when the row has none", () => {
    render(
      <BarCell
        row={{ name: "South", quota: null, budget: null }}
        value={50}
        config={{ max: 200, maxFor: (region) => region.budget }}
      />,
    );
    expect(screen.getByRole("img", { name: "50 of 200" })).toBeDefined();
  });

  it("draws a target tick like a bullet chart, fixed or per row", async () => {
    const { container, rerender } = renderBar(950, { max: 1000, target: 800 });
    expect(screen.getByRole("img", { name: "950 of 1,000, target 800" })).toBeDefined();
    expect(slot(container, "cell-bar-target")?.style.insetInlineStart).toBe("calc(80% - 1px)");
    expect(await accessibilityViolations(container)).toEqual([]);
    const perRow: BarCellConfig<Region> = { max: 1000, target: 100, targetFor: (region) => region.quota };
    rerender(<BarCell row={NORTH} value={950} config={perRow} />);
    expect(screen.getByRole("img", { name: "950 of 1,000, target 900" })).toBeDefined();
    rerender(<BarCell row={{ name: "East", quota: null, budget: null }} value={950} config={perRow} />);
    expect(screen.getByRole("img", { name: "950 of 1,000" })).toBeDefined();
    expect(slot(container, "cell-bar-target")).toBeNull();
  });

  it("clamps an out-of-range value for drawing and still names it", () => {
    const { container } = renderBar(1200, { max: 1000 });
    expect(screen.getByRole("img", { name: "1,200 of 1,000" })).toBeDefined();
    expect(slot(container, "cell-bar-fill")?.style.width).toBe("100%");
  });

  it("takes a per-row tone, which falls back to info", () => {
    const config: BarCellConfig<Region> = {
      max: 1000,
      tone: "warning",
      toneFor: (region) => (region.quota === null ? "danger" : null),
    };
    const { container } = renderBar(10, config);
    expect(slot(container, "cell-bar-fill")?.className).toContain("text-info-foreground");
  });
});

describe("BarCell as a diverging bar", () => {
  it("grows positive values from the centre zero line toward the end", async () => {
    const { container } = renderBar(50, { max: 100, variant: "diverging" });
    expect(screen.getByRole("img", { name: "50 of 100" })).toBeDefined();
    const fill = slot(container, "cell-bar-fill");
    expect(fill?.style.insetInlineStart).toBe("50%");
    expect(fill?.style.width).toBe("25%");
    expect(fill?.className).toContain("text-info-foreground");
    expect(slot(container, "cell-bar-zero")?.style.insetInlineStart).toBe("calc(50% - 0.5px)");
    expect(slot(container, "cell-bar")?.getAttribute("data-negative")).toBe("false");
    expect(await accessibilityViolations(container)).toEqual([]);
  });

  it("grows negative values toward the start in the negative tone, with the sign in the text", () => {
    const { container, rerender } = renderBar(-50, { max: 100, variant: "diverging" });
    expect(screen.getByRole("img", { name: "-50 of 100" })).toBeDefined();
    expect(screen.getByText("-50")).toBeDefined();
    const fill = slot(container, "cell-bar-fill");
    expect(fill?.style.insetInlineStart).toBe("25%");
    expect(fill?.style.width).toBe("25%");
    expect(fill?.className).toContain("text-destructive-foreground");
    expect(slot(container, "cell-bar")?.getAttribute("data-negative")).toBe("true");
    rerender(<BarCell row={NORTH} value={-50} config={{ max: 100, variant: "diverging", negativeTone: "warning" }} />);
    expect(slot(container, "cell-bar-fill")?.className).toContain("text-warning-foreground");
  });

  it("honours an explicit minimum", () => {
    const { container } = renderBar(-25, { max: 75, min: -25, variant: "diverging" });
    expect(slot(container, "cell-bar-zero")?.style.insetInlineStart).toBe("calc(25% - 0.5px)");
    expect(slot(container, "cell-bar-fill")?.style.width).toBe("25%");
  });
});

describe("BarCell's placeholders", () => {
  it("shows the empty placeholder for a missing value", () => {
    renderBar(undefined, { max: 10 });
    expect(screen.getByText("No value")).toBeDefined();
    expect(screen.queryByRole("img")).toBeNull();
  });

  it("shows the invalid placeholder for text or an undrawable range", () => {
    const { unmount } = renderBar("ten", { max: 10 });
    expect(screen.getByText("Invalid value")).toBeDefined();
    unmount();
    renderBar(5, { max: 0 });
    expect(screen.getByText("Invalid value")).toBeDefined();
  });
});

describe("BarCell's densities, direction and language", () => {
  it("sizes the bar to each density", () => {
    const sizes: Record<DataTableCellDensity, readonly [string, string]> = {
      compact: ["64px", "8px"],
      default: ["80px", "11px"],
      spacious: ["96px", "14px"],
    };
    for (const density of DATA_TABLE_CELL_DENSITIES) {
      const { unmount } = renderBar(5, { max: 10 }, density);
      const [width, height] = sizes[density];
      expect(screen.getByRole("img").style.width).toBe(width);
      expect(screen.getByRole("img").style.height).toBe(height);
      unmount();
    }
  });

  it("takes the density and locale from the provider", () => {
    const { container } = render(
      <DataTableCellFormatProvider locale="de-DE" density="compact">
        <BarCell row={NORTH} value={1234.5} config={{ max: 2000 }} />
      </DataTableCellFormatProvider>,
    );
    expect(screen.getByRole("img", { name: "1.234,5 of 2.000" })).toBeDefined();
    expect(slot(container, "cell-bar")?.className).toContain("text-xs");
  });

  it("places the bar with logical offsets in a right-to-left table", async () => {
    const { container } = render(
      <div dir="rtl">
        <BarCell row={NORTH} value={-20} config={{ max: 100, variant: "diverging", target: 40 }} />
      </div>,
    );
    expect(slot(container, "cell-bar-fill")?.style.insetInlineStart).toBe("40%");
    expect(slot(container, "cell-bar-target")?.style.insetInlineStart).toBe("calc(70% - 1px)");
    expect(await accessibilityViolations(container)).toEqual([]);
  });

  it("names the bar in the provider's language", () => {
    render(
      <UiKitLabelsProvider labels={UI_KIT_LANGUAGE_PACKS.ms}>
        <BarCell row={NORTH} value={950} config={{ max: 1000 }} />
      </UiKitLabelsProvider>,
    );
    expect(screen.getByRole("img", { name: UI_KIT_LANGUAGE_PACKS.ms.dataTableCells.bar("950", "1,000") })).toBeDefined();
  });
});
