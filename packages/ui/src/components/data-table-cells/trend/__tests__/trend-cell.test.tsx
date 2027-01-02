import { DATA_TABLE_CELL_DENSITIES } from "@repo/ui/components/data-table-cells/shared/cell-types";
import { TrendCell } from "@repo/ui/components/data-table-cells/trend/trend-cell";
import { cleanup, render, screen } from "@testing-library/react";

import { accessibilityViolations } from "../../../../../test/axe";

const ROW = { id: "r1" };

afterEach(() => {
  cleanup();
});

/** The trend element whose accessible text is `name`. */
function trendNamed(name: string): HTMLElement {
  const label = screen.getByText(name);
  const trend = label.closest('[data-slot="cell-trend"]');
  if (!(trend instanceof HTMLElement)) {
    throw new Error(`No trend named "${name}"`);
  }
  return trend;
}

describe("TrendCell", () => {
  it("shows the direction as an icon, signed text and words, coloured by whether it is good news", async () => {
    const { container } = render(
      <>
        <TrendCell row={ROW} value={12.5} config={{ unit: "percent" }} />
        <TrendCell row={ROW} value={-3} config={{}} />
        <TrendCell row={ROW} value={4} config={{ polarity: "lower" }} />
        <TrendCell row={ROW} value={0.2} config={{ flatTolerance: 0.5, format: { maximumFractionDigits: 1 } }} />
        <TrendCell row={ROW} value={-8} config={{ polarity: "neutral" }} />
      </>,
    );
    expect(trendNamed("Rising, +12.5%").className).toContain("text-success-foreground");
    expect(trendNamed("Falling, -3").className).toContain("text-destructive-foreground");
    expect(trendNamed("Rising, +4").className).toContain("text-destructive-foreground");
    expect(trendNamed("Steady, +0.2").getAttribute("data-direction")).toBe("flat");
    expect(trendNamed("Falling, -8").className).toContain("text-muted-foreground");
    expect(container.querySelectorAll('svg[aria-hidden="true"]')).toHaveLength(5);
    expect(await accessibilityViolations(container)).toEqual([]);
  });

  it("names empty and unreadable values", () => {
    render(
      <>
        <TrendCell row={ROW} value={null} config={{}} />
        <TrendCell row={ROW} value="up" config={{}} />
        <TrendCell row={ROW} value={5n} config={{}} />
      </>,
    );
    expect(screen.getByText("No value")).toBeDefined();
    expect(screen.getAllByText("Invalid value")).toHaveLength(2);
  });

  it.each(DATA_TABLE_CELL_DENSITIES)("sizes itself at the %s density and mirrors its arrow right to left", (density) => {
    const { container } = render(
      <div dir="rtl">
        <TrendCell row={ROW} value={1} config={{}} density={density} />
      </div>,
    );
    expect(trendNamed("Rising, +1").className).toContain(density === "compact" ? "text-xs" : "text-sm");
    expect(container.querySelector("svg")?.getAttribute("class")).toContain("rtl:-scale-x-100");
  });
});
