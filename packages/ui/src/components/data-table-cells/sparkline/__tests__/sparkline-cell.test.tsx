import { DataTableCellFormatProvider } from "@repo/ui/components/data-table-cells/shared/cell-format-context";
import { DATA_TABLE_CELL_DENSITIES, type DataTableCellDensity } from "@repo/ui/components/data-table-cells/shared/cell-types";
import { SparklineCell, type SparklineCellConfig } from "@repo/ui/components/data-table-cells/sparkline/sparkline-cell";
import { UiKitLabelsProvider } from "@repo/ui/components/ui-kit-labels-provider";
import { UI_KIT_LANGUAGE_PACKS } from "@repo/ui/lib/labels/all-language-packs";
import { cleanup, render, screen, type RenderResult } from "@testing-library/react";

import { accessibilityViolations } from "../../../../../test/axe";
import { renderOnServerThenHydrate } from "../../../../../test/server-render";

afterEach(() => {
  cleanup();
});

interface Product {
  readonly sku: string;
  readonly sales: readonly number[];
  readonly falling: boolean;
}

const RISING: Product = { sku: "P-1", sales: [12, 15, 14, 18], falling: false };

const BY_SALES: SparklineCellConfig<Product> = { points: (product) => product.sales };

/** Renders one sparkline cell for `product`. */
function renderSparkline(
  product: Product,
  config: SparklineCellConfig<Product> = BY_SALES,
  density?: DataTableCellDensity,
): RenderResult {
  return render(<SparklineCell row={product} value={null} config={config} density={density} className="extra" />);
}

/** The element marked with `slot` inside `container`, or `null`. */
function slot(container: HTMLElement, name: string): Element | null {
  return container.querySelector(`[data-slot="${name}"]`);
}

describe("SparklineCell", () => {
  it("draws the row's series as a line and names its direction and ends", async () => {
    const { container } = renderSparkline(RISING);
    const chart = screen.getByRole("img", { name: "Trend: rising, from 12 to 18" });
    expect(chart.getAttribute("class")).toContain("rtl:-scale-x-100");
    expect(chart.getAttribute("class")).toContain("text-info-foreground");
    expect(slot(container, "cell-sparkline-line")?.getAttribute("d")).toMatch(/^M2 /);
    expect(slot(container, "cell-sparkline-end")).not.toBeNull();
    expect(slot(container, "cell-sparkline-area")).toBeNull();
    const root = slot(container, "cell-sparkline");
    expect(root?.getAttribute("data-variant")).toBe("line");
    expect(root?.getAttribute("class")).toContain("extra");
    expect(await accessibilityViolations(container)).toEqual([]);
  });

  it("draws an area under the line", async () => {
    const { container } = renderSparkline(RISING, { ...BY_SALES, variant: "area" });
    expect(slot(container, "cell-sparkline-area")?.getAttribute("d")).toMatch(/Z$/);
    expect(slot(container, "cell-sparkline-line")).not.toBeNull();
    expect(await accessibilityViolations(container)).toEqual([]);
  });

  it("draws one bar per point", async () => {
    const { container } = renderSparkline(RISING, { ...BY_SALES, variant: "bars" });
    expect(container.querySelectorAll('[data-slot="cell-sparkline-bar"]')).toHaveLength(4);
    expect(slot(container, "cell-sparkline-line")).toBeNull();
    expect(slot(container, "cell-sparkline-end")).toBeNull();
    expect(await accessibilityViolations(container)).toEqual([]);
  });

  it("draws a dot per point, the latest larger, named like the line", async () => {
    const { container } = renderSparkline(RISING, { ...BY_SALES, variant: "dots" });
    expect(slot(container, "cell-sparkline")?.getAttribute("data-variant")).toBe("dots");
    const dots = [...container.querySelectorAll('[data-slot="cell-sparkline-dot"]')];
    expect(dots.map((dot) => dot.getAttribute("r"))).toEqual(["1", "1", "1", "2"]);
    expect(dots.map((dot) => dot.getAttribute("data-latest"))).toEqual(["false", "false", "false", "true"]);
    expect(dots.at(-1)?.getAttribute("cx")).toBe("78");
    expect(slot(container, "cell-sparkline-line")).toBeNull();
    expect(screen.getByRole("img", { name: "Trend: rising, from 12 to 18" })).toBeDefined();
    expect(await accessibilityViolations(container)).toEqual([]);
  });

  it("renders the dots on the server and hydrates without a mismatch", () => {
    const report = renderOnServerThenHydrate(
      <SparklineCell row={RISING} value={null} config={{ ...BY_SALES, variant: "dots" }} />,
    );
    expect(report.html).toContain('data-slot="cell-sparkline-dot"');
    expect(report.recoverableErrors).toBe(0);
    expect(report.consoleErrors).toBe(0);
    report.unmount();
  });

  it("names a falling, a steady and a one-point series", () => {
    const { rerender } = renderSparkline({ sku: "P-2", sales: [9, 4], falling: true });
    expect(screen.getByRole("img", { name: "Trend: falling, from 9 to 4" })).toBeDefined();
    rerender(<SparklineCell row={{ sku: "P-3", sales: [5, 5, 5], falling: false }} value={null} config={BY_SALES} />);
    expect(screen.getByRole("img", { name: "Trend: steady, from 5 to 5" })).toBeDefined();
    rerender(<SparklineCell row={{ sku: "P-4", sales: [7], falling: false }} value={null} config={BY_SALES} />);
    expect(screen.getByRole("img", { name: "Trend: steady, from 7 to 7" })).toBeDefined();
  });

  it("skips points that are not finite", () => {
    renderSparkline({ sku: "P-5", sales: [Number.NaN, 3, Number.POSITIVE_INFINITY, 6], falling: false });
    expect(screen.getByRole("img", { name: "Trend: rising, from 3 to 6" })).toBeDefined();
  });

  it("says there is no trend data for an empty series", async () => {
    const { container } = renderSparkline({ sku: "P-6", sales: [Number.NaN], falling: false });
    expect(screen.getByText("No trend data").className).toBe("sr-only");
    expect(screen.queryByRole("img")).toBeNull();
    expect(slot(container, "cell-sparkline")?.getAttribute("data-empty")).toBe("true");
    expect(await accessibilityViolations(container)).toEqual([]);
  });

  it("formats the ends and takes a fixed or per-row tone", () => {
    const config: SparklineCellConfig<Product> = {
      ...BY_SALES,
      format: { minimumFractionDigits: 1 },
      tone: "success",
      toneFor: (product) => (product.falling ? "danger" : null),
    };
    const { rerender } = renderSparkline(RISING, config);
    const rising = screen.getByRole("img", { name: "Trend: rising, from 12.0 to 18.0" });
    expect(rising.getAttribute("class")).toContain("text-info-foreground");
    rerender(<SparklineCell row={{ sku: "P-7", sales: [3, 1], falling: true }} value={null} config={config} />);
    expect(screen.getByRole("img").getAttribute("class")).toContain("text-destructive-foreground");
    rerender(<SparklineCell row={RISING} value={null} config={{ ...BY_SALES, tone: "warning" }} />);
    expect(screen.getByRole("img").getAttribute("class")).toContain("text-warning-foreground");
  });

  it("sizes the chart to each density, and to the provider's", () => {
    const sizes: Record<DataTableCellDensity, readonly [string, string]> = {
      compact: ["64", "14"],
      default: ["80", "18"],
      spacious: ["96", "24"],
    };
    for (const density of DATA_TABLE_CELL_DENSITIES) {
      const { unmount } = renderSparkline(RISING, BY_SALES, density);
      const [width, height] = sizes[density];
      expect(screen.getByRole("img").getAttribute("width")).toBe(width);
      expect(screen.getByRole("img").getAttribute("height")).toBe(height);
      unmount();
    }
    render(
      <DataTableCellFormatProvider locale="de-DE" density="spacious">
        <SparklineCell row={{ sku: "P-8", sales: [1234.5, 2000], falling: false }} value={null} config={BY_SALES} />
      </DataTableCellFormatProvider>,
    );
    expect(screen.getByRole("img", { name: "Trend: rising, from 1.234,5 to 2.000" }).getAttribute("width")).toBe("96");
  });

  it("is mirrored, and still named, in a right-to-left table", async () => {
    const { container } = render(
      <div dir="rtl">
        <SparklineCell row={RISING} value={null} config={BY_SALES} />
      </div>,
    );
    expect(screen.getByRole("img", { name: "Trend: rising, from 12 to 18" }).getAttribute("class")).toContain("rtl:-scale-x-100");
    expect(await accessibilityViolations(container)).toEqual([]);
  });

  it("names the trend in the provider's language", () => {
    render(
      <UiKitLabelsProvider labels={UI_KIT_LANGUAGE_PACKS.ms}>
        <SparklineCell row={RISING} value={null} config={BY_SALES} />
        <SparklineCell row={{ sku: "P-9", sales: [], falling: false }} value={null} config={BY_SALES} />
      </UiKitLabelsProvider>,
    );
    expect(screen.getByRole("img", { name: "Arah aliran: meningkat, dari 12 ke 18" })).toBeDefined();
    expect(screen.getByText(UI_KIT_LANGUAGE_PACKS.ms.dataTableCells.sparklineEmpty)).toBeDefined();
  });
});
