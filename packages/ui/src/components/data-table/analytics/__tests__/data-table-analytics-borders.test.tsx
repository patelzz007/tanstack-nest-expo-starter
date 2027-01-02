// Column dividers in the analytics views (#51, the owner's `hasBorder` follow-up): the grouped table sets its lines
// once on its `table`, every cell but the last of its row dividing at its end; the pivot divides every column after
// the row headers' at its start, so a column group's line spans its measures and the row-spanning corner needs none.
import { aggregation, DataTable, grouping, pivoting } from "@repo/ui/components/data-table";
import { render, screen, waitFor } from "@testing-library/react";
import { describe, expect, it } from "vite-plus/test";

import { accessibilityViolations } from "../../../../../test/axe";
import { SALE_COLUMNS, saleId, salesServer } from "./analytics-fixtures";

/** The fake server over the sales, one for every render, so a rerender reads the same answers. */
const SERVER = salesServer();

const START_LINE = "shadow-[inset_1px_0_0_var(--data-table-column-border)]";

describe("the analytics views with hasBorder", () => {
  it("divide the grouped table's columns", () => {
    const { rerender } = render(
      <DataTable
        analyticsSource={SERVER.analytics}
        columns={SALE_COLUMNS}
        getRowId={saleId}
        aria-label="Sales"
        features={[grouping()]}
        initialAnalyticsState={{ grouping: [{ column: "region" }] }}
        hasBorder
      />,
    );
    const table = screen.getByRole("treegrid", { name: "Sales" });
    expect(table).toHaveClass(
      "[&_:is(th,td):not(:last-child)]:shadow-[inset_-1px_0_0_var(--data-table-column-border)]",
      "rtl:[&_:is(th,td):not(:last-child)]:shadow-[inset_1px_0_0_var(--data-table-column-border)]",
      "forced-colors:[&_:is(th,td):not(:last-child)]:border-e",
    );
    rerender(
      <DataTable
        analyticsSource={SERVER.analytics}
        columns={SALE_COLUMNS}
        getRowId={saleId}
        aria-label="Sales"
        features={[grouping()]}
        initialAnalyticsState={{ grouping: [{ column: "region" }] }}
      />,
    );
    expect(screen.getByRole("treegrid", { name: "Sales" }).className).not.toContain("--data-table-column-border");
  });

  it("divide the pivot's columns at their start, past the row headers", async () => {
    const features = [
      aggregation({ measures: [{ column: "amount", kind: "money", currency: "MYR", aggregations: ["sum"] }] }),
      pivoting({
        initialView: "pivot",
        initialConfig: {
          version: 1,
          rows: [{ field: "region" }],
          columns: [{ field: "product" }],
          values: [{ id: "amount", field: "amount", aggregations: ["sum"] }],
        },
      }),
    ];
    const { container, rerender } = render(
      <DataTable
        analyticsSource={SERVER.analytics}
        columns={SALE_COLUMNS}
        getRowId={saleId}
        aria-label="Sales"
        features={features}
        hasBorder
      />,
    );
    const pivot = await waitFor((): Element => {
      const found = container.querySelector("[data-slot=data-table-pivot]");
      if (found === null) throw new Error("The pivot has not loaded");
      return found;
    });
    const bodyCells = [...pivot.querySelectorAll("tbody td, tfoot td")];
    expect(bodyCells.length).toBeGreaterThan(0);
    for (const cell of bodyCells) expect(cell).toHaveClass(START_LINE, "forced-colors:border-s");
    const columnHeads = [...pivot.querySelectorAll("thead th")].slice(1);
    for (const head of columnHeads) expect(head).toHaveClass(START_LINE);
    expect(pivot.querySelector("thead th")?.className).not.toContain("--data-table-column-border");
    for (const rowHead of pivot.querySelectorAll("tbody th, tfoot th")) {
      expect(rowHead.className).not.toContain("--data-table-column-border");
    }
    expect(await accessibilityViolations(container)).toEqual([]);
    rerender(
      <DataTable
        analyticsSource={SERVER.analytics}
        columns={SALE_COLUMNS}
        getRowId={saleId}
        aria-label="Sales"
        features={features}
      />,
    );
    await waitFor(() => expect(container.querySelector("[data-slot=data-table-pivot]")).not.toBeNull());
    expect(container.querySelector("[data-slot=data-table-pivot]")?.innerHTML).not.toContain("--data-table-column-border");
  });
});
