import { NumberCell } from "@repo/ui/components/data-table-cells/number/number-cell";
import { DataTableCellFormatProvider } from "@repo/ui/components/data-table-cells/shared/cell-format-context";
import { DATA_TABLE_CELL_DENSITIES } from "@repo/ui/components/data-table-cells/shared/cell-types";
import { cleanup, render, screen } from "@testing-library/react";
import * as React from "react";

import { accessibilityViolations } from "../../../../../test/axe";

interface Invoice {
  readonly id: string;
  readonly currency: string;
}

const INVOICE: Invoice = { id: "INV-1", currency: "JPY" };

afterEach(() => {
  cleanup();
});

/** Renders `node` in the showcase's locale, optionally right to left. */
function renderInMalaysia(node: React.ReactNode, dir: "ltr" | "rtl" = "ltr"): ReturnType<typeof render> {
  return render(
    <DataTableCellFormatProvider locale="en-MY">
      <div dir={dir}>{node}</div>
    </DataTableCellFormatProvider>,
  );
}

describe("NumberCell", () => {
  it("writes the value with the column's precision and negative style", async () => {
    const { container } = renderInMalaysia(
      <>
        <NumberCell row={INVOICE} value={1234.5} config={{ format: { minimumFractionDigits: 2 } }} />
        <NumberCell row={INVOICE} value={-42} config={{ format: { negative: "parentheses" } }} />
        <NumberCell row={INVOICE} value={-7} config={{ format: { negative: "tone" } }} />
        <NumberCell row={INVOICE} value={12} config={{}} />
      </>,
    );
    expect(screen.getByText("1,234.50").className).toContain("tabular-nums");
    expect(screen.getByText("(42)").hasAttribute("data-negative")).toBe(true);
    expect(screen.getByText("-7").className).toContain("text-destructive-foreground");
    expect(screen.getByText("12").hasAttribute("data-negative")).toBe(false);
    expect(container.querySelector('[data-slot="cell-number"]')).not.toBeNull();
    expect(await accessibilityViolations(container)).toEqual([]);
  });

  it("names an empty or unreadable value", () => {
    renderInMalaysia(
      <>
        <NumberCell row={INVOICE} value={null} config={{}} />
        <NumberCell row={INVOICE} value="twelve" config={{}} />
      </>,
    );
    expect(screen.getByText("No value")).toBeDefined();
    expect(screen.getByText("Invalid value")).toBeDefined();
  });

  it.each(DATA_TABLE_CELL_DENSITIES)("sizes its text at the %s density", (density) => {
    renderInMalaysia(<NumberCell row={INVOICE} value={5} config={{}} density={density} />);
    expect(screen.getByText("5").className).toContain(density === "compact" ? "text-xs" : "text-sm");
  });
});
