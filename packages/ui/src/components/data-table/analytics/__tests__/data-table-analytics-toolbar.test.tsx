import { createMemoryGridWarnings } from "@repo/ui-kit-logic";
import {
  aggregation,
  DataTable,
  exporting,
  globalSearch,
  grouping,
  totals,
  type DataTableFeature,
} from "@repo/ui/components/data-table";
import { render, screen, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { describe, expect, it } from "vite-plus/test";

import { accessibilityViolations } from "../../../../../test/axe";
import { SALE_COLUMNS, saleId, salesServer } from "./analytics-fixtures";

const REVENUE: DataTableFeature = aggregation({
  measures: [{ column: "amount", kind: "money", currency: "MYR", aggregations: ["sum"] }],
});

/** Renders the sales table with `features`, without grouping, so each sale is a row. */
function renderSales(features: readonly DataTableFeature[]): void {
  render(
    <DataTable
      analyticsSource={salesServer().analytics}
      columns={SALE_COLUMNS}
      getRowId={saleId}
      aria-label="Sales"
      features={features}
      warnings={createMemoryGridWarnings()}
    />,
  );
}

describe("the analytics view's feature toolbar", () => {
  it("draws the features' toolbar controls above the analytics body, as the plain table does", async () => {
    renderSales([globalSearch({ debounceMs: 0 }), grouping(), REVENUE, totals(), exporting({ formats: ["csv"] })]);
    const toolbar = document.querySelector<HTMLElement>('[data-slot="data-table-toolbar"]');
    expect(toolbar).not.toBeNull();
    expect(within(toolbar ?? document.body).getByRole("button", { name: "Export as CSV" })).toBeInTheDocument();
    expect(await accessibilityViolations(document.body)).toEqual([]);
  });

  it("filters the analytics rows through the search in that toolbar", async () => {
    const user = userEvent.setup();
    renderSales([globalSearch({ debounceMs: 0 }), REVENUE, totals()]);
    const table = screen.queryByRole("treegrid", { name: "Sales" }) ?? screen.getByRole("table", { name: "Sales" });
    const before = within(table).getAllByRole("row").length;
    await user.type(screen.getByRole("searchbox", { name: "Search rows" }), "South");
    expect(within(table).getAllByRole("row").length).toBeLessThan(before);
  });

  it("draws no toolbar when no feature has a control there", () => {
    renderSales([grouping(), REVENUE, totals()]);
    expect(document.querySelector('[data-slot="data-table-toolbar"]')).toBeNull();
  });
});
