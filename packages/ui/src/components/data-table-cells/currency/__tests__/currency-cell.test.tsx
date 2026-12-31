import { CurrencyCell } from "@repo/ui/components/data-table-cells/currency/currency-cell";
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

describe("CurrencyCell", () => {
  it("writes minor units in any ISO 4217 currency, fixed or per row", async () => {
    const { container } = renderInMalaysia(
      <>
        <CurrencyCell row={INVOICE} value={123_450} config={{ currency: "MYR" }} />
        <CurrencyCell row={INVOICE} value={1234} config={{ currency: "MYR", currencyFor: (row) => row.currency }} />
        <CurrencyCell row={INVOICE} value={1234} config={{ currency: "KWD" }} />
        <CurrencyCell row={INVOICE} value={-500} config={{ currency: "MYR", format: { negative: "parentheses" } }} />
      </>,
      "rtl",
    );
    expect(screen.getByText("RM 1,234.50")).toBeDefined();
    expect(screen.getByText("JP¥1,234")).toBeDefined();
    expect(screen.getByText("KWD 1.234")).toBeDefined();
    expect(screen.getByText("(RM 5.00)")).toBeDefined();
    expect(container.querySelector('[data-slot="cell-currency"]')).not.toBeNull();
    expect(await accessibilityViolations(container)).toEqual([]);
  });

  it("shows the invalid placeholder for an unknown code or a fractional amount", () => {
    renderInMalaysia(
      <>
        <CurrencyCell row={INVOICE} value={100} config={{ currency: "XYZ" }} />
        <CurrencyCell row={INVOICE} value={1.5} config={{ currency: "MYR" }} />
      </>,
    );
    expect(screen.getAllByText("Invalid value")).toHaveLength(2);
  });
});
