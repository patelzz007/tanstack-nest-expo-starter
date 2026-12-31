import { PercentageCell } from "@repo/ui/components/data-table-cells/percentage/percentage-cell";
import { DataTableCellFormatProvider } from "@repo/ui/components/data-table-cells/shared/cell-format-context";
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

describe("PercentageCell", () => {
  it("writes percent units and ratios", async () => {
    const { container } = renderInMalaysia(
      <>
        <PercentageCell row={INVOICE} value={12.5} config={{}} />
        <PercentageCell
          row={INVOICE}
          value={0.256}
          config={{ format: { input: "ratio", maximumFractionDigits: 0 } }}
          density="compact"
        />
      </>,
    );
    expect(screen.getByText("12.5%")).toBeDefined();
    expect(screen.getByText("26%").className).toContain("text-xs");
    expect(container.querySelector('[data-slot="cell-percentage"]')).not.toBeNull();
    expect(await accessibilityViolations(container)).toEqual([]);
  });
});
