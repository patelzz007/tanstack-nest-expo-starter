// @vitest-environment jsdom
import { fireEvent, render, screen, within } from "@testing-library/react";
import { describe, expect, it } from "vite-plus/test";

import type { OrderRow } from "@/features/showcase/sample-data/data-grid";

import { DataTableFree09Example, FREE_ORDERS, lineId, OrderLinesTable } from "../data-table-free-09";
import { expectAccessible, renderFree, rowIds, tableNamed, watchFreeExamples } from "./data-table-free-harness";

const TABLE = "Orders";

/** The first order, which the tests open. */
function firstOrder(): OrderRow {
  const order = FREE_ORDERS.at(0);
  if (order === undefined) {
    throw new Error("no orders");
  }
  return order;
}

describe("free example 9, nested sub-tables", () => {
  watchFreeExamples();

  it("opens five orders a page, the order number pinned to the start", async () => {
    renderFree(DataTableFree09Example);
    expect(rowIds(TABLE)).toEqual(FREE_ORDERS.slice(0, 5).map((order): string => order.id));
    await expectAccessible();
  });

  it("opens an order onto a sortable sub-table of its lines", async () => {
    renderFree(DataTableFree09Example);
    const order = firstOrder();
    fireEvent.click(screen.getAllByRole("button", { name: new RegExp(order.id, "u") }).at(0) ?? document.body);
    const lines = tableNamed(`Lines of order ${order.id}`);
    expect(within(lines).getAllByRole("row")).toHaveLength(order.lineItems.length + 1);
    await expectAccessible();
  });

  it("hides a column from the toolbar's columns menu", () => {
    renderFree(DataTableFree09Example);
    fireEvent.click(screen.getByRole("button", { name: /columns/iu }));
    fireEvent.click(screen.getByRole("menuitemcheckbox", { name: /Customer/u }));
    expect(within(tableNamed(TABLE)).queryByRole("columnheader", { name: /Customer/u })).toBeNull();
  });

  it("names each line by its product code and place", () => {
    const order = firstOrder();
    const line = order.lineItems.at(0);
    expect(line === undefined ? "" : lineId(line, 0)).toMatch(/-0$/u);
  });

  it("says so when asked for the lines of an order it does not hold", () => {
    render(<OrderLinesTable orderId="SO-99999" />);
    expect(screen.getByText("No lines for this order.")).toBeDefined();
  });
});
