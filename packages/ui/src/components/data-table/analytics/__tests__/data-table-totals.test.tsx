import { createMemoryGridWarnings } from "@repo/ui-kit-logic";
import { aggregation, DataTable, grouping, totals, type DataTableFeature } from "@repo/ui/components/data-table";
import { render, screen, within } from "@testing-library/react";
import { describe, expect, it } from "vite-plus/test";

import { accessibilityViolations } from "../../../../../test/axe";
import { bodyLines, rowValues, SALE_COLUMNS, saleId, salesServer } from "./analytics-fixtures";

const REVENUE: DataTableFeature = aggregation({
  measures: [
    { column: "amount", kind: "money", currency: "MYR", aggregations: ["sum"] },
    { column: "quantity", aggregations: ["sum"] },
  ],
});

/** Renders the sales table grouped by region with `features`. */
function renderSales(features: readonly DataTableFeature[]): HTMLElement {
  render(
    <DataTable
      analyticsSource={salesServer().analytics}
      columns={SALE_COLUMNS}
      getRowId={saleId}
      aria-label="Sales"
      features={features}
      warnings={createMemoryGridWarnings()}
      initialAnalyticsState={{ grouping: [{ column: "region" }] }}
    />,
  );
  return screen.queryByRole("treegrid", { name: "Sales" }) ?? screen.getByRole("table", { name: "Sales" });
}

describe("totals()", () => {
  it("ends the table with a labelled, sticky grand-total row of exact totals over every row", () => {
    const table = renderSales([grouping(), REVENUE, totals()]);
    const footer = table.querySelector("tfoot");
    // Opaque, so the rows that scroll under it do not show through.
    expect(footer).toHaveClass("sticky", "bottom-0", "bg-muted");
    expect(footer).not.toHaveClass("bg-muted/50");
    const total = within(footer ?? table).getByRole("rowheader");
    expect(total).toHaveTextContent("Grand total6 rows");
    expect(total.closest("tr")).toHaveAttribute("data-slot", "data-table-total-row");
    expect(rowValues(table, "Grand total")).toEqual(["Sum of Amount: RM 40.50", "Sum of Qty: 13"]);
  });

  it("keeps to maxHeight: the rows scroll in a bounded viewport under a sticky header and grand total", async () => {
    const { container } = render(
      <DataTable
        analyticsSource={salesServer().analytics}
        columns={SALE_COLUMNS}
        getRowId={saleId}
        aria-label="Sales"
        features={[grouping(), REVENUE, totals()]}
        warnings={createMemoryGridWarnings()}
        initialAnalyticsState={{ grouping: [{ column: "region" }] }}
        maxHeight={240}
      />,
    );
    const table = screen.queryByRole("treegrid", { name: "Sales" }) ?? screen.getByRole("table", { name: "Sales" });
    const viewport = table.closest<HTMLElement>("[data-slot=data-table-viewport]");
    expect(viewport).not.toBeNull();
    expect(viewport?.style.maxHeight).toBe("240px");
    expect(viewport).toHaveClass("overflow-auto");
    // No scroll container between the viewport and the table, or the sticky rows would stick to that instead.
    expect(table.parentElement).toBe(viewport);
    expect(table.querySelector("thead")).toHaveClass("sticky", "top-0");
    expect(table.querySelector("tfoot")).toHaveClass("sticky", "bottom-0");
    expect(await accessibilityViolations(container)).toEqual([]);
  });

  it("frames the table in an unbounded viewport without maxHeight", () => {
    const table = renderSales([grouping(), REVENUE, totals()]);
    const viewport = table.closest("[data-slot=data-table-viewport]");
    expect(viewport).toHaveClass("rounded-lg", "border");
    expect(viewport?.getAttribute("style") ?? null).toBeNull();
    expect(table.querySelector("thead")).not.toHaveClass("sticky");
  });

  it("closes each open group with a subtotal row, and keeps the header's subtotals with both", () => {
    const table = renderSales([
      grouping(),
      REVENUE,
      totals({ subtotals: "both", sticky: false, labels: { grandTotal: "Total" } }),
    ]);
    expect(bodyLines(table).slice(0, 5)).toEqual(["▾ Region: North3 rows", "#1", "#3", "#6", "Σ Subtotal, Region: North"]);
    expect(rowValues(table, "Subtotal, Region: North")).toEqual(["Sum of Amount: RM 35.20", "Sum of Qty: 4"]);
    expect(rowValues(table, "Region: North")).toEqual(["Sum of Amount: RM 35.20", "Sum of Qty: 4"]);
    expect(table.querySelector("tfoot")).not.toHaveClass("sticky");
    expect(screen.getByRole("rowheader", { name: /^Total/u })).toBeInTheDocument();
  });

  it("puts subtotals only in a closing row, or nowhere, and can leave the grand total out", () => {
    const table = renderSales([grouping(), REVENUE, totals({ subtotals: "row", grandTotal: false })]);
    expect(rowValues(table, "Region: North")).toEqual(["", ""]);
    expect(rowValues(table, "Subtotal, Region: South")).toEqual(["Sum of Amount: RM 0.30", "Sum of Qty: 4"]);
    expect(table.querySelector("tfoot")).toBeNull();
  });

  it("shows no subtotals with none", () => {
    const table = renderSales([grouping(), REVENUE, totals({ subtotals: "none" })]);
    expect(rowValues(table, "Region: North")).toEqual(["", ""]);
    expect(bodyLines(table).filter((line) => line.startsWith("Σ"))).toEqual([]);
    expect(rowValues(table, "Grand total")).toEqual(["Sum of Amount: RM 40.50", "Sum of Qty: 13"]);
  });

  it("shows no grand total when no measure applies, and is off without aggregation()", () => {
    const warnings = createMemoryGridWarnings();
    render(
      <DataTable
        analyticsSource={salesServer().analytics}
        columns={SALE_COLUMNS}
        getRowId={saleId}
        aria-label="Sales"
        features={[grouping(), totals()]}
        warnings={warnings}
      />,
    );
    expect(document.querySelector("tfoot")).toBeNull();
    expect(warnings.list().map((warning) => warning.code)).toEqual(["feature-missing-dependency"]);
  });

  it("has no serious accessibility violations with subtotal rows and the grand total", async () => {
    const { container } = render(
      <DataTable
        analyticsSource={salesServer().analytics}
        columns={SALE_COLUMNS}
        getRowId={saleId}
        caption="Sales"
        features={[grouping(), REVENUE, totals({ subtotals: "both" })]}
        initialAnalyticsState={{ grouping: [{ column: "region" }, { column: "product" }] }}
      />,
    );
    expect(await accessibilityViolations(container)).toEqual([]);
  });
});
