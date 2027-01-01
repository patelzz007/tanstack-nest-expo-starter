import { DATA_TABLE_CELL_DENSITIES, type DataTableCellDensity } from "@repo/ui/components/data-table-cells/shared/cell-types";
import { SparklineCell, type SparklineDotMatrixCellConfig } from "@repo/ui/components/data-table-cells/sparkline/sparkline-cell";
import { UiKitLabelsProvider } from "@repo/ui/components/ui-kit-labels-provider";
import { UI_KIT_LANGUAGE_PACKS } from "@repo/ui/lib/labels/all-language-packs";
import { cleanup, render, screen, type RenderResult } from "@testing-library/react";

import { accessibilityViolations } from "../../../../../test/axe";
import { renderOnServerThenHydrate } from "../../../../../test/server-render";

afterEach(() => {
  cleanup();
});

interface Kpi {
  readonly name: string;
  readonly history: readonly number[];
  readonly offTrack: boolean;
}

const NPS: Kpi = { name: "NPS", history: [0, 25, 50, 75, 100], offTrack: false };

const HISTORY: SparklineDotMatrixCellConfig<Kpi> = { variant: "dot-matrix", points: (kpi) => kpi.history };

/** Renders one dot matrix. */
function renderMatrix(
  config: SparklineDotMatrixCellConfig<Kpi> = HISTORY,
  kpi: Kpi = NPS,
  density?: DataTableCellDensity,
): RenderResult {
  return render(<SparklineCell row={kpi} value={null} config={config} density={density} className="extra" />);
}

/** Every dot inside `container`. */
function dots(container: HTMLElement): readonly HTMLElement[] {
  return [...container.querySelectorAll<HTMLElement>('[data-slot="cell-sparkline-matrix-dot"]')];
}

describe("SparklineCell as a dot matrix", () => {
  it("draws a dot per point, tinted and sized by its level, named with the count, range and latest value", async () => {
    const { container } = renderMatrix();
    const root = container.querySelector('[data-slot="cell-sparkline"]');
    expect(root?.getAttribute("data-variant")).toBe("dot-matrix");
    expect(root?.className).toContain("extra");
    const matrix = screen.getByRole("img", { name: "5 values from 0 to 100, latest 100" });
    expect(matrix.style.gridTemplateRows).toBe("repeat(1, 16px)");
    expect(matrix.style.gridAutoColumns).toBe("16px");
    expect(dots(container).map((dot) => dot.getAttribute("data-level"))).toEqual([
      "veryLow",
      "low",
      "medium",
      "high",
      "veryHigh",
    ]);
    expect(dots(container).map((dot) => dot.style.width)).toEqual(["6px", "8px", "11px", "13px", "15px"]);
    expect(dots(container).at(0)?.className).toContain("bg-info-foreground/10");
    expect(dots(container).at(-1)?.className).toContain("bg-info-foreground text-background");
    expect(await accessibilityViolations(container)).toEqual([]);
  });

  it("fills the rows column by column, grades on a shared axis or cut points, and takes a per-row tone", () => {
    const { container, unmount } = renderMatrix({ ...HISTORY, rows: 2, min: 0, max: 1000 });
    expect(screen.getByRole("img").style.gridTemplateRows).toBe("repeat(2, 9px)");
    expect(screen.getByRole("img").className).toContain("grid-flow-col");
    expect(dots(container).every((dot) => dot.getAttribute("data-level") === "veryLow")).toBe(true);
    unmount();
    const cut = renderMatrix(
      { ...HISTORY, thresholds: [10, 20, 30, 40], toneFor: (kpi) => (kpi.offTrack ? "danger" : null) },
      { ...NPS, offTrack: true },
    );
    expect(dots(cut.container).map((dot) => dot.getAttribute("data-level"))).toEqual([
      "veryLow",
      "medium",
      "veryHigh",
      "veryHigh",
      "veryHigh",
    ]);
    expect(dots(cut.container).at(0)?.className).toContain("bg-destructive-foreground/10");
  });

  it("puts a flat series at the middle level and writes the values in the configured format", () => {
    const { container } = renderMatrix({ ...HISTORY, format: { minimumFractionDigits: 1 } }, { ...NPS, history: [4, 4] });
    expect(screen.getByRole("img", { name: "2 values from 4.0 to 4.0, latest 4.0" })).toBeDefined();
    expect(dots(container).map((dot) => dot.getAttribute("data-level"))).toEqual(["medium", "medium"]);
  });

  it("shows the empty dash for no series and the invalid placeholder for rows or cut points it cannot read", () => {
    const { unmount } = renderMatrix(HISTORY, { ...NPS, history: [] });
    expect(screen.getByText("No trend data")).toBeDefined();
    unmount();
    const rows = renderMatrix({ ...HISTORY, rows: 5 });
    expect(screen.getByText("Invalid value")).toBeDefined();
    rows.unmount();
    renderMatrix({ ...HISTORY, thresholds: [3, 2, 1, 0] });
    expect(screen.getByText("Invalid value")).toBeDefined();
  });

  it("sizes the dots to each density", () => {
    const columns: Record<DataTableCellDensity, string> = { compact: "12px", default: "16px", spacious: "19px" };
    for (const density of DATA_TABLE_CELL_DENSITIES) {
      const { unmount } = renderMatrix(HISTORY, NPS, density);
      expect(screen.getByRole("img").style.gridAutoColumns).toBe(columns[density]);
      unmount();
    }
  });

  it("flows with the reading direction in a right-to-left table and names the matrix in the provider's language", async () => {
    const { container } = render(
      <UiKitLabelsProvider labels={UI_KIT_LANGUAGE_PACKS.ms}>
        <div dir="rtl">
          <SparklineCell row={NPS} value={null} config={HISTORY} />
        </div>
      </UiKitLabelsProvider>,
    );
    expect(screen.getByRole("img").getAttribute("aria-label")).toBe("5 nilai dari 0 ke 100, terkini 100");
    expect(screen.getByRole("img").className).not.toContain("scale-x");
    expect(await accessibilityViolations(container)).toEqual([]);
  });

  it("renders on the server and hydrates without a mismatch", () => {
    const report = renderOnServerThenHydrate(<SparklineCell row={NPS} value={null} config={HISTORY} />);
    expect(report.html).toContain('aria-label="5 values from 0 to 100, latest 100"');
    expect(report.recoverableErrors).toBe(0);
    expect(report.consoleErrors).toBe(0);
    report.unmount();
  });
});
