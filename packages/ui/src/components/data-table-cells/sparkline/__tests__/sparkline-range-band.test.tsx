import { DATA_TABLE_CELL_DENSITIES, type DataTableCellDensity } from "@repo/ui/components/data-table-cells/shared/cell-types";
import { SparklineCell, type SparklineRangeBandCellConfig } from "@repo/ui/components/data-table-cells/sparkline/sparkline-cell";
import { UiKitLabelsProvider } from "@repo/ui/components/ui-kit-labels-provider";
import { UI_KIT_LANGUAGE_PACKS } from "@repo/ui/lib/labels/all-language-packs";
import { cleanup, render, screen, type RenderResult } from "@testing-library/react";

import { accessibilityViolations } from "../../../../../test/axe";
import { renderOnServerThenHydrate } from "../../../../../test/server-render";

afterEach(() => {
  cleanup();
});

interface Brand {
  readonly name: string;
  readonly monthly: readonly number[];
  readonly lagging: boolean;
}

const NOVA: Brand = { name: "Nova", monthly: [42, 55, 61, 48], lagging: false };

const MONTHLY: SparklineRangeBandCellConfig<Brand> = {
  variant: "range-band",
  points: (brand) => brand.monthly,
  min: 0,
  max: 100,
};

/** Renders one range band. */
function renderBand(
  config: SparklineRangeBandCellConfig<Brand> = MONTHLY,
  brand: Brand = NOVA,
  density?: DataTableCellDensity,
): RenderResult {
  return render(<SparklineCell row={brand} value={null} config={config} density={density} className="extra" />);
}

/** The element marked with `slot` inside `container`, or `null`. */
function slot(container: HTMLElement, name: string): Element | null {
  return container.querySelector(`[data-slot="${name}"]`);
}

describe("SparklineCell as a range band", () => {
  it("draws the band the series moved in on the shared axis, with the latest value marked and named", async () => {
    const { container } = renderBand();
    const root = slot(container, "cell-sparkline");
    expect(root?.getAttribute("data-variant")).toBe("range-band");
    expect(root?.className).toContain("extra");
    expect(screen.getByRole("img", { name: "Range 42 to 61, latest 48" })).toBeDefined();
    expect(slot(container, "cell-sparkline-band")?.getAttribute("x")).toBe("33.92");
    expect(slot(container, "cell-sparkline-band")?.getAttribute("width")).toBe("14.44");
    expect(slot(container, "cell-sparkline-latest")?.getAttribute("x")).toBe("37.48");
    expect(slot(container, "cell-sparkline-baseline")).not.toBeNull();
    expect(screen.getByRole("img").getAttribute("class")).toContain("text-info-foreground");
    expect(await accessibilityViolations(container)).toEqual([]);
  });

  it("spans the row's own range without an axis, and takes a per-row tone", () => {
    const { container } = renderBand(
      {
        variant: "range-band",
        points: (brand) => brand.monthly,
        toneFor: (brand) => (brand.lagging ? "warning" : null),
        format: { minimumFractionDigits: 1 },
      },
      { ...NOVA, lagging: true },
    );
    expect(screen.getByRole("img", { name: "Range 42.0 to 61.0, latest 48.0" })).toBeDefined();
    expect(slot(container, "cell-sparkline-band")?.getAttribute("width")).toBe("76");
    expect(screen.getByRole("img").getAttribute("class")).toContain("text-warning-foreground");
  });

  it("shows the empty dash for no series and the invalid placeholder for an axis it cannot read", () => {
    const { container, unmount } = renderBand(MONTHLY, { ...NOVA, monthly: [] });
    expect(slot(container, "cell-sparkline")?.getAttribute("data-variant")).toBe("range-band");
    expect(screen.getByText("No trend data")).toBeDefined();
    unmount();
    renderBand({ ...MONTHLY, min: 100, max: 0 });
    expect(screen.getByText("Invalid value")).toBeDefined();
  });

  it("sizes the chart to each density", () => {
    const widths: Record<DataTableCellDensity, string> = { compact: "64", default: "80", spacious: "96" };
    for (const density of DATA_TABLE_CELL_DENSITIES) {
      const { unmount } = renderBand(MONTHLY, NOVA, density);
      expect(screen.getByRole("img").getAttribute("width")).toBe(widths[density]);
      unmount();
    }
  });

  it("mirrors in a right-to-left table and names the band in the provider's language", async () => {
    const { container } = render(
      <UiKitLabelsProvider labels={UI_KIT_LANGUAGE_PACKS.ms}>
        <div dir="rtl">
          <SparklineCell row={NOVA} value={null} config={MONTHLY} />
        </div>
      </UiKitLabelsProvider>,
    );
    expect(screen.getByRole("img").getAttribute("class")).toContain("rtl:-scale-x-100");
    expect(screen.getByRole("img").getAttribute("aria-label")).toBe("Julat 42 hingga 61, terkini 48");
    expect(await accessibilityViolations(container)).toEqual([]);
  });

  it("renders on the server and hydrates without a mismatch", () => {
    const report = renderOnServerThenHydrate(<SparklineCell row={NOVA} value={null} config={MONTHLY} />);
    expect(report.html).toContain('aria-label="Range 42 to 61, latest 48"');
    expect(report.recoverableErrors).toBe(0);
    expect(report.consoleErrors).toBe(0);
    report.unmount();
  });
});
