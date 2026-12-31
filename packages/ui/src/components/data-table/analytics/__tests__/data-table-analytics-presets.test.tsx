import { createMemoryGridWarnings } from "@repo/ui-kit-logic";
import { analyticsPreset, DataTable, pivotPreset, type DataTableFeature } from "@repo/ui/components/data-table";
import type { DataTableProps } from "@repo/ui/components/data-table";
import { render, screen } from "@testing-library/react";
import { describe, expect, it } from "vite-plus/test";

import { SALE_COLUMNS, SALES, saleId, type Sale } from "./analytics-fixtures";

/** Renders the sales with `features`. */
function renderSales(features: readonly DataTableFeature[], props: Partial<DataTableProps<Sale>> = {}): void {
  render(
    <DataTable
      data={SALES}
      columns={SALE_COLUMNS}
      getRowId={saleId}
      aria-label="Sales"
      features={features}
      warnings={createMemoryGridWarnings()}
      {...props}
    />,
  );
}

describe("the presets", () => {
  it("analyticsPreset groups, aggregates, totals and offers the chart, and formats by rules when given them", () => {
    renderSales(
      analyticsPreset({
        measures: [{ column: "amount", kind: "money", currency: "MYR", aggregations: ["sum"] }],
        rules: [
          {
            id: "big",
            columnId: "amount",
            condition: { kind: "threshold", operator: "gte", value: 2000 },
            style: { tone: "success" },
          },
        ],
      }),
      { initialAnalyticsState: { grouping: [{ column: "region" }] } },
    );
    expect(screen.getByRole("rowheader", { name: /^Grand total/u })).toBeInTheDocument();
    expect(screen.getByRole("button", { name: "Show chart" })).toBeInTheDocument();
    expect(document.querySelector('[data-row-id="3"] td:nth-child(3)')).toHaveClass("text-success-foreground");
  });

  it("analyticsPreset takes the parts' options, the chart off when asked", () => {
    renderSales(
      analyticsPreset({
        measures: [{ column: "amount", aggregations: ["sum"] }],
        grouping: { control: false },
        totals: { grandTotal: false },
        analytics: {},
      }),
    );
    expect(screen.queryByRole("button", { name: "Show chart" })).toBeNull();
    expect(screen.queryByRole("rowheader", { name: /^Grand total/u })).toBeNull();
  });

  it("pivotPreset opens in the pivot view, with the measures it is given", () => {
    renderSales(
      pivotPreset({
        aggregation: { measures: [{ column: "amount", kind: "money", currency: "MYR", aggregations: ["sum"] }] },
        initialConfig: {
          version: 1,
          rows: [{ field: "region" }],
          values: [{ id: "amount", field: "amount", aggregations: ["sum"] }],
        },
      }),
    );
    expect(screen.getByRole("button", { name: "Pivot" })).toHaveAttribute("aria-pressed", "true");
    expect(screen.getByRole("rowheader", { name: "North" }).closest("tr")).toHaveTextContent("NorthRM 35.20");
  });

  it("pivotPreset works without measures, every value column read as a number", () => {
    renderSales(pivotPreset());
    expect(screen.getByText("Add a value in the pivot settings to see the cross-tab.")).toBeInTheDocument();
  });
});
