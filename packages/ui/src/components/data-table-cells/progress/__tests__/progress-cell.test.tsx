import type { CellScalar } from "@repo/ui-kit-logic";
import { ProgressCell, type ProgressCellConfig } from "@repo/ui/components/data-table-cells/progress/progress-cell";
import { DataTableCellFormatProvider } from "@repo/ui/components/data-table-cells/shared/cell-format-context";
import { DATA_TABLE_CELL_DENSITIES, type DataTableCellDensity } from "@repo/ui/components/data-table-cells/shared/cell-types";
import { UiKitLabelsProvider } from "@repo/ui/components/ui-kit-labels-provider";
import { UI_KIT_LANGUAGE_PACKS } from "@repo/ui/lib/labels/all-language-packs";
import { cleanup, render, screen, type RenderResult } from "@testing-library/react";

import { accessibilityViolations } from "../../../../../test/axe";
import { renderOnServerThenHydrate } from "../../../../../test/server-render";

afterEach(() => {
  cleanup();
});

interface Task {
  readonly id: string;
  readonly goal: number | null;
  readonly late: boolean;
}

const TASK: Task = { id: "T-1", goal: 90, late: false };

/** Renders one progress cell for `TASK`. */
function renderProgress(value: CellScalar, config: ProgressCellConfig<Task> = {}, density?: DataTableCellDensity): RenderResult {
  return render(<ProgressCell row={TASK} value={value} config={config} density={density} className="extra" />);
}

/** The cell's progressbar. */
function progressbar(): HTMLElement {
  return screen.getByRole("progressbar");
}

/** The element marked with `slot` inside `container`, or `null`. */
function slot(container: HTMLElement, name: string): HTMLElement | null {
  return container.querySelector(`[data-slot="${name}"]`);
}

describe("ProgressCell as a bar", () => {
  it("draws the share of the range and names the value against the maximum", async () => {
    const { container } = renderProgress(75);
    const bar = progressbar();
    expect(bar.getAttribute("aria-label")).toBe("75 of 100");
    expect(bar.getAttribute("aria-valuetext")).toBe("75 of 100");
    expect(bar.getAttribute("aria-valuenow")).toBe("75");
    expect(bar.getAttribute("aria-valuemin")).toBe("0");
    expect(bar.getAttribute("aria-valuemax")).toBe("100");
    expect(slot(container, "cell-progress-indicator")?.style.width).toBe("75%");
    expect(slot(container, "cell-progress-indicator")?.className).toContain("start-0");
    expect(slot(container, "cell-progress-target")).toBeNull();
    const root = slot(container, "cell-progress");
    expect(root?.getAttribute("data-variant")).toBe("bar");
    expect(root?.className).toContain("extra");
    expect(screen.getByText("75").getAttribute("aria-hidden")).toBe("true");
    expect(await accessibilityViolations(container)).toEqual([]);
  });

  it("clamps an out-of-range value for drawing but states the real value", () => {
    const { container, unmount } = renderProgress(130);
    expect(progressbar().getAttribute("aria-valuenow")).toBe("100");
    expect(progressbar().getAttribute("aria-valuetext")).toBe("130 of 100");
    expect(slot(container, "cell-progress-indicator")?.style.width).toBe("100%");
    unmount();
    const below = renderProgress(-5);
    expect(progressbar().getAttribute("aria-valuenow")).toBe("0");
    expect(slot(below.container, "cell-progress-indicator")?.style.width).toBe("0%");
  });

  it("uses its own range, format and tone, and can hide the visible value", () => {
    const { container } = renderProgress(1500, {
      min: 1000,
      max: 3000,
      format: { notation: "compact" },
      tone: "success",
      showValue: false,
    });
    expect(progressbar().getAttribute("aria-valuetext")).toBe("1.5K of 3K");
    expect(slot(container, "cell-progress-indicator")?.style.width).toBe("25%");
    expect(slot(container, "cell-progress-indicator")?.className).toContain("text-success-foreground");
    expect(screen.queryByText("1.5K")).toBeNull();
  });

  it("draws a fixed target tick and names it", async () => {
    const { container } = renderProgress(75, { target: 90 });
    expect(progressbar().getAttribute("aria-valuetext")).toBe("75 of 100, target 90");
    expect(slot(container, "cell-progress-target")?.style.insetInlineStart).toBe("calc(90% - 1px)");
    expect(await accessibilityViolations(container)).toEqual([]);
  });

  it("reads the target and tone per row, and a row may have no target", () => {
    const perRow: ProgressCellConfig<Task> = {
      target: 10,
      targetFor: (task) => task.goal,
      toneFor: (task) => (task.late ? "danger" : null),
    };
    const { container, rerender } = render(<ProgressCell row={TASK} value={40} config={perRow} />);
    expect(progressbar().getAttribute("aria-valuetext")).toBe("40 of 100, target 90");
    expect(slot(container, "cell-progress-indicator")?.className).toContain("text-info-foreground");
    rerender(<ProgressCell row={{ id: "T-2", goal: null, late: true }} value={40} config={perRow} />);
    expect(progressbar().getAttribute("aria-valuetext")).toBe("40 of 100");
    expect(slot(container, "cell-progress-target")).toBeNull();
    expect(slot(container, "cell-progress-indicator")?.className).toContain("text-destructive-foreground");
  });

  it("ignores a target that is not a finite number", () => {
    const { container } = renderProgress(40, { target: Number.NaN });
    expect(slot(container, "cell-progress-target")).toBeNull();
  });
});

describe("ProgressCell as a ring", () => {
  it("draws an arc for the share of the range, with the target as a tick", async () => {
    const { container } = renderProgress(50, { variant: "ring", target: 75 });
    const root = slot(container, "cell-progress");
    expect(root?.getAttribute("data-variant")).toBe("ring");
    const arc = slot(container, "cell-progress-arc");
    const circumference = 2 * Math.PI * 7.5;
    expect(arc?.getAttribute("stroke-dasharray")).toBe(`${circumference / 2} ${circumference}`);
    expect(slot(container, "cell-progress-target")?.tagName.toLowerCase()).toBe("line");
    expect(container.querySelector("svg")?.getAttribute("class")).toContain("rtl:-scale-x-100");
    expect(container.querySelector("svg")?.getAttribute("aria-hidden")).toBe("true");
    expect(progressbar().getAttribute("aria-valuetext")).toBe("50 of 100, target 75");
    expect(await accessibilityViolations(container)).toEqual([]);
  });

  it("has no tick without a target", () => {
    const { container } = renderProgress(50, { variant: "ring" });
    expect(slot(container, "cell-progress-target")).toBeNull();
  });
});

describe("ProgressCell as a gauge", () => {
  it("draws a half-ring arc for the share of the range, with the target as a tick, named like the bar", async () => {
    const { container } = renderProgress(72, { variant: "gauge", target: 80, format: { maximumFractionDigits: 0 } });
    expect(slot(container, "cell-progress")?.getAttribute("data-variant")).toBe("gauge");
    const svg = container.querySelector("svg");
    expect(svg?.getAttribute("aria-hidden")).toBe("true");
    expect(svg?.getAttribute("width")).toBe("36");
    expect(svg?.getAttribute("height")).toBe("18");
    expect(svg?.getAttribute("class")).toContain("rtl:-scale-x-100");
    const length = Math.PI * 16;
    expect(slot(container, "cell-progress-gauge-track")?.getAttribute("d")).toBe("M 2 18 A 16 16 0 0 1 34 18");
    expect(slot(container, "cell-progress-arc")?.getAttribute("stroke-dasharray")).toBe(`${0.72 * length} ${length}`);
    expect(slot(container, "cell-progress-target")?.tagName.toLowerCase()).toBe("line");
    expect(progressbar().getAttribute("aria-valuetext")).toBe("72 of 100, target 80");
    expect(await accessibilityViolations(container)).toEqual([]);
  });

  it("has no tick without a target, takes the tone, and sizes to each density", () => {
    const heights: Record<DataTableCellDensity, string> = { compact: "14", default: "18", spacious: "24" };
    for (const density of DATA_TABLE_CELL_DENSITIES) {
      const { container, unmount } = renderProgress(10, { variant: "gauge", tone: "warning" }, density);
      expect(container.querySelector("svg")?.getAttribute("height")).toBe(heights[density]);
      expect(container.querySelector("svg")?.getAttribute("class")).toContain("text-warning-foreground");
      expect(slot(container, "cell-progress-target")).toBeNull();
      unmount();
    }
  });

  it("renders on the server and hydrates without a mismatch", () => {
    const report = renderOnServerThenHydrate(<ProgressCell row={TASK} value={72} config={{ variant: "gauge", target: 80 }} />);
    expect(report.html).toContain('aria-valuetext="72 of 100, target 80"');
    expect(report.recoverableErrors).toBe(0);
    expect(report.consoleErrors).toBe(0);
    report.unmount();
  });
});

describe("ProgressCell's placeholders", () => {
  it("shows the empty placeholder for a missing value", () => {
    renderProgress(null);
    expect(screen.getByText("No value")).toBeDefined();
    expect(screen.queryByRole("progressbar")).toBeNull();
  });

  it("shows the invalid placeholder for text, a non-finite number or an undrawable range", () => {
    const { unmount } = renderProgress("75");
    expect(screen.getByText("Invalid value")).toBeDefined();
    unmount();
    const infinite = renderProgress(Number.POSITIVE_INFINITY);
    expect(screen.getByText("Invalid value")).toBeDefined();
    infinite.unmount();
    renderProgress(5, { min: 10, max: 10 });
    expect(screen.getByText("Invalid value")).toBeDefined();
  });
});

describe("ProgressCell's densities, direction and language", () => {
  it("sizes the bar and ring to each density", () => {
    const widths: Record<DataTableCellDensity, string> = { compact: "64px", default: "80px", spacious: "96px" };
    const rings: Record<DataTableCellDensity, string> = { compact: "14", default: "18", spacious: "24" };
    for (const density of DATA_TABLE_CELL_DENSITIES) {
      const bar = renderProgress(10, {}, density);
      expect(progressbar().style.width).toBe(widths[density]);
      bar.unmount();
      const ring = renderProgress(10, { variant: "ring" }, density);
      expect(ring.container.querySelector("svg")?.getAttribute("width")).toBe(rings[density]);
      ring.unmount();
    }
  });

  it("takes the density and locale from the provider", () => {
    const { container } = render(
      <DataTableCellFormatProvider locale="de-DE" density="compact">
        <ProgressCell row={TASK} value={1234.5} config={{ max: 2000 }} />
      </DataTableCellFormatProvider>,
    );
    expect(progressbar().getAttribute("aria-valuetext")).toBe("1.234,5 of 2.000");
    expect(slot(container, "cell-progress")?.className).toContain("text-xs");
  });

  it("starts the bar at the inline start in a right-to-left table", async () => {
    const { container } = render(
      <div dir="rtl">
        <ProgressCell row={TASK} value={30} config={{ target: 60 }} />
      </div>,
    );
    expect(slot(container, "cell-progress-indicator")?.className).toContain("start-0");
    expect(slot(container, "cell-progress-target")?.style.insetInlineStart).toBe("calc(60% - 1px)");
    expect(await accessibilityViolations(container)).toEqual([]);
  });

  it("names the progress in the provider's language", () => {
    render(
      <UiKitLabelsProvider labels={UI_KIT_LANGUAGE_PACKS.ms}>
        <ProgressCell row={TASK} value={75} config={{ target: 90 }} />
      </UiKitLabelsProvider>,
    );
    expect(progressbar().getAttribute("aria-valuetext")).toBe(
      UI_KIT_LANGUAGE_PACKS.ms.dataTableCells.progressWithTarget("75", "100", "90"),
    );
  });
});
