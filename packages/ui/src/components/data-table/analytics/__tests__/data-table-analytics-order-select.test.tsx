import { gridApplied, type GridBulkActionCommand, type GridCommandResult } from "@repo/ui-kit-logic";
import {
  aggregation,
  bulkActions,
  DataTable,
  grouping,
  rowSelection,
  sorting,
  type DataTableFeature,
} from "@repo/ui/components/data-table";
import { act, fireEvent, render, screen, waitFor, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { describe, expect, it } from "vite-plus/test";

import { accessibilityViolations } from "../../../../../test/axe";
import { bodyLines, SALE_COLUMNS, saleId, salesServer } from "./analytics-fixtures";

const REVENUE: DataTableFeature = aggregation({
  measures: [{ column: "amount", kind: "money", currency: "MYR", aggregations: ["sum"] }],
});

/** Renders the sales of a fake server, grouped by region, with `extra` features. */
function renderSales(extra: readonly DataTableFeature[] = []): HTMLElement {
  render(
    <DataTable
      analyticsSource={salesServer().analytics}
      columns={SALE_COLUMNS}
      getRowId={saleId}
      aria-label="Sales"
      features={[sorting(), grouping(), REVENUE, ...extra]}
      initialAnalyticsState={{ grouping: [{ column: "region" }] }}
    />,
  );
  return screen.getByRole("treegrid", { name: "Sales" });
}

/** The group rows' names, in order. */
function groupNames(table: HTMLElement): string[] {
  return bodyLines(table).filter((line: string): boolean => line.startsWith("▾") || line.startsWith("▸"));
}

describe("the analytics view's order and selection, over a server", () => {
  it("orders the groups by a measure's aggregate or by key from the header, and the rows inside them", () => {
    const table = renderSales();
    expect(groupNames(table)).toEqual(["▾ Region: North3 rows", "▾ Region: South2 rows", "▾ Region: (No value)1 row"]);
    fireEvent.click(screen.getByRole("button", { name: /^Amount/u }));
    expect(groupNames(table)).toEqual(["▾ Region: North3 rows", "▾ Region: (No value)1 row", "▾ Region: South2 rows"]);
    expect(bodyLines(table).slice(1, 4)).toEqual(["#3", "#1", "#6"]);
    fireEvent.click(screen.getByRole("button", { name: /^Amount/u }));
    expect(groupNames(table)).toEqual(["▾ Region: South2 rows", "▾ Region: (No value)1 row", "▾ Region: North3 rows"]);
    fireEvent.click(screen.getByRole("button", { name: /^Region/u }));
    expect(groupNames(table).at(0)).toBe("▾ Region: North3 rows");
  });

  it("selects a group by the query that names it, and acts on it after the count", async () => {
    const user = userEvent.setup();
    const commands: GridBulkActionCommand[] = [];
    const table = renderSales([
      rowSelection(),
      bulkActions({
        port: {
          execute: (command: GridBulkActionCommand): Promise<GridCommandResult> => {
            commands.push(command);
            return Promise.resolve(gridApplied(command.commandId));
          },
        },
        actions: [{ id: "archive", label: "Archive" }],
      }),
    ]);
    await user.click(within(table).getByRole("checkbox", { name: "Select every row in Region: (No value)" }));
    await user.click(within(table).getByRole("checkbox", { name: "Select every row in Region: North" }));
    expect(within(table).getByRole("checkbox", { name: "Select row 6" })).toBeChecked();
    await user.click(screen.getByRole("button", { name: "Archive" }));
    await user.click(within(await screen.findByRole("alertdialog")).getByRole("button", { name: "Archive" }));
    await waitFor(() => expect(commands).toHaveLength(1));
    expect(commands.at(0)?.target).toMatchObject({
      kind: "all-matching",
      count: 4,
      filter: {
        kind: "group",
        combinator: "and",
        children: [
          {
            kind: "group",
            combinator: "or",
            children: [
              { kind: "condition", field: "region", operator: "isEmpty" },
              { kind: "condition", field: "region", operator: "eq", value: "North" },
            ],
          },
        ],
      },
    });
  });

  it("has no accessibility violations, grouped and selectable", async () => {
    renderSales([rowSelection()]);
    await act(async () => {
      expect(await accessibilityViolations(document.body)).toEqual([]);
    });
  });
});
