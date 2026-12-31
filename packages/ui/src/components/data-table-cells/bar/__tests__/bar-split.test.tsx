import type { CellScalar } from "@repo/ui-kit-logic";
import { BarCell, type BarSplitCellConfig } from "@repo/ui/components/data-table-cells/bar/bar-cell";
import { DATA_TABLE_CELL_DENSITIES, type DataTableCellDensity } from "@repo/ui/components/data-table-cells/shared/cell-types";
import { UiKitLabelsProvider } from "@repo/ui/components/ui-kit-labels-provider";
import { UI_KIT_LANGUAGE_PACKS } from "@repo/ui/lib/labels/all-language-packs";
import { cleanup, render, screen, type RenderResult } from "@testing-library/react";

import { accessibilityViolations } from "../../../../../test/axe";
import { renderOnServerThenHydrate } from "../../../../../test/server-render";

afterEach(() => {
  cleanup();
});

interface Lane {
  readonly origin: string;
  readonly backhaul: number | null;
  readonly imbalanced: boolean;
}

const KLANG: Lane = { origin: "Port Klang", backhaul: 80, imbalanced: false };

const HAULS: BarSplitCellConfig<Lane> = {
  variant: "split",
  max: 200,
  second: (lane) => lane.backhaul,
  labels: { first: "Headhaul", second: "Backhaul" },
};

/** Renders one split bar. */
function renderSplit(
  value: CellScalar,
  config: BarSplitCellConfig<Lane> = HAULS,
  row: Lane = KLANG,
  density?: DataTableCellDensity,
): RenderResult {
  return render(<BarCell row={row} value={value} config={config} density={density} className="extra" />);
}

/** Every element marked with `slot` inside `container`. */
function slots(container: HTMLElement, name: string): readonly HTMLElement[] {
  return [...container.querySelectorAll<HTMLElement>(`[data-slot="${name}"]`)];
}

describe("BarCell as a split bar", () => {
  it("draws both values in their own lane on one scale, named with what each is", async () => {
    const { container } = renderSplit(120);
    const root = container.querySelector('[data-slot="cell-bar"]');
    expect(root?.getAttribute("data-variant")).toBe("split");
    expect(root?.className).toContain("extra");
    expect(screen.getByRole("img", { name: "Headhaul 120, Backhaul 80" })).toBeDefined();
    expect(slots(container, "cell-bar-lane").map((lane) => lane.getAttribute("data-lane"))).toEqual(["first", "second"]);
    const fills = slots(container, "cell-bar-fill");
    expect(fills.map((fill) => fill.style.width)).toEqual(["60%", "40%"]);
    expect(fills.at(0)?.className).toContain("text-info-foreground");
    expect(fills.at(1)?.className).toContain("text-foreground");
    expect(fills.at(0)?.className).toContain("start-0");
    expect(screen.getByText("120 / 80").getAttribute("aria-hidden")).toBe("true");
    expect(screen.getByRole("img").className).toContain("flex-col");
    expect(await accessibilityViolations(container)).toEqual([]);
  });

  it("leaves the second lane empty for a row without one, and takes the tones and a per-row maximum", () => {
    const config: BarSplitCellConfig<Lane> = {
      ...HAULS,
      maxFor: () => 400,
      toneFor: (lane) => (lane.imbalanced ? "warning" : null),
      secondTone: "success",
    };
    const { container, unmount } = renderSplit(120, config, { origin: "Penang", backhaul: null, imbalanced: true });
    expect(screen.getByRole("img", { name: "Headhaul 120" })).toBeDefined();
    expect(slots(container, "cell-bar-fill")).toHaveLength(1);
    expect(slots(container, "cell-bar-fill").at(0)?.style.width).toBe("30%");
    expect(slots(container, "cell-bar-fill").at(0)?.className).toContain("text-warning-foreground");
    expect(screen.getByText("120")).toBeDefined();
    unmount();
    const both = renderSplit(120, config);
    expect(slots(both.container, "cell-bar-fill").at(1)?.className).toContain("text-success-foreground");
  });

  it("can hide the values beside the track", () => {
    renderSplit(120, { ...HAULS, showValue: false });
    expect(screen.queryByText("120 / 80")).toBeNull();
  });

  it("shows the placeholders for a missing value, text or an undrawable range", () => {
    const { unmount } = renderSplit(undefined);
    expect(screen.getByText("No value")).toBeDefined();
    unmount();
    const text = renderSplit("120");
    expect(screen.getByText("Invalid value")).toBeDefined();
    text.unmount();
    renderSplit(120, { ...HAULS, max: -1 });
    expect(screen.getByText("Invalid value")).toBeDefined();
  });

  it("sizes the track to each density", () => {
    const heights: Record<DataTableCellDensity, string> = { compact: "8px", default: "11px", spacious: "14px" };
    for (const density of DATA_TABLE_CELL_DENSITIES) {
      const { unmount } = renderSplit(120, HAULS, KLANG, density);
      expect(screen.getByRole("img").style.height).toBe(heights[density]);
      unmount();
    }
  });

  it("starts both lanes at the inline start in a right-to-left table", async () => {
    const { container } = render(
      <div dir="rtl">
        <BarCell row={KLANG} value={120} config={HAULS} />
      </div>,
    );
    expect(slots(container, "cell-bar-fill").every((fill) => fill.className.includes("start-0"))).toBe(true);
    expect(await accessibilityViolations(container)).toEqual([]);
  });

  it("joins the parts of the name in the provider's language", () => {
    render(
      <UiKitLabelsProvider labels={UI_KIT_LANGUAGE_PACKS["zh-Hans"]}>
        <BarCell row={KLANG} value={120} config={{ ...HAULS, labels: { first: "去程", second: "回程" } }} />
      </UiKitLabelsProvider>,
    );
    expect(screen.getByRole("img", { name: "去程 120，回程 80" })).toBeDefined();
  });

  it("renders on the server and hydrates without a mismatch", () => {
    const report = renderOnServerThenHydrate(<BarCell row={KLANG} value={120} config={HAULS} />);
    expect(report.html).toContain('aria-label="Headhaul 120, Backhaul 80"');
    expect(report.recoverableErrors).toBe(0);
    expect(report.consoleErrors).toBe(0);
    report.unmount();
  });
});
