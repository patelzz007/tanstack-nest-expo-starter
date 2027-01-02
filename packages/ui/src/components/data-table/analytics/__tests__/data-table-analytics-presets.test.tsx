import { createMemoryGridWarnings } from "@repo/ui-kit-logic";
import { analyticsPreset, DataTable, pivotPreset, type DataTableFeature } from "@repo/ui/components/data-table";
import type { DataTableProps } from "@repo/ui/components/data-table";
import { render, screen } from "@testing-library/react";
import { describe, expect, it } from "vite-plus/test";

import { accessibilityViolations } from "../../../../../test/axe";
import { SALE_COLUMNS, saleId, salesServer, type Sale } from "./analytics-fixtures";

/** Renders the sales with `features`. */
function renderSales(features: readonly DataTableFeature[], props: Partial<DataTableProps<Sale>> = {}): void {
  render(
    <DataTable
      analyticsSource={salesServer().analytics}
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
  it("analyticsPreset groups, aggregates, totals and offers the chart, formats by rules when given them, and passes axe", async () => {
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
    expect(await accessibilityViolations(document.body)).toEqual([]);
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

  it("pivotPreset opens in the pivot view, with the measures it is given, and passes axe", async () => {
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
    expect((await screen.findByRole("rowheader", { name: "North" })).closest("tr")).toHaveTextContent("NorthRM 35.20");
    expect(await accessibilityViolations(document.body)).toEqual([]);
  });

  it("pivotPreset works without measures, every value column read as a number", () => {
    renderSales(pivotPreset());
    expect(screen.getByText("Add a value in the pivot settings to see the cross-tab.")).toBeInTheDocument();
  });
});
