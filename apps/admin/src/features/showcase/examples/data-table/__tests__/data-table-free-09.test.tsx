// @vitest-environment jsdom
import type { OrderRow } from "@repo/contracts/showcase";
import { fireEvent, render, screen, waitFor, within } from "@testing-library/react";
import { describe, expect, it } from "vite-plus/test";

import { DataTableFree09Example, linesOf, ORDER_LINES_DATASET, OrderLinesTable } from "../data-table-free-09";
import { FREE_ORDERS } from "../data-table-free-orders";
import { STORED_ORDERS } from "./data-table-free-fixtures";
import {
  expectAccessible,
  header,
  lastQuery,
  openingQuery,
  renderServed,
  rowIds,
  tableNamed,
  watchFreeExamples,
} from "./data-table-free-harness";

const TABLE = "Orders";

/** The first order, which the tests open. */
function firstOrder(): OrderRow {
  const order = STORED_ORDERS.at(0);
  if (order === undefined) {
    throw new Error("no orders");
  }
  return order;
}

describe("free example 9, nested sub-tables", () => {
  watchFreeExamples();

  it("asks the API for five orders a page, and shows them with the order number pinned to the start", async () => {
    const { asked } = await renderServed(DataTableFree09Example, TABLE);
    expect(asked.at(0)).toEqual(openingQuery([], 5, FREE_ORDERS));
    expect(rowIds(TABLE)).toEqual(STORED_ORDERS.slice(0, 5).map((order): string => order.id));
    await expectAccessible();
  });

  it("opens an order onto a sub-table of its lines, which the API reads among that order's lines in their order", async () => {
    const { asked } = await renderServed(DataTableFree09Example, TABLE);
    const order = firstOrder();
    fireEvent.click(screen.getAllByRole("button", { name: new RegExp(order.id, "u") }).at(0) ?? document.body);
    await waitFor((): void => {
      expect(within(tableNamed(`Lines of order ${order.id}`)).getAllByRole("row")).toHaveLength(order.lineItems.length + 1);
    });
    const linesAsked = asked.filter(({ datasetId }): boolean => datasetId === ORDER_LINES_DATASET).at(-1);
    expect(linesAsked?.query.filter).toEqual(linesOf(order.id));
    expect(linesAsked?.query.sorting.at(0)?.field).toBe("line");
    expect(rowIds(`Lines of order ${order.id}`)).toEqual(
      order.lineItems.map((_line, index): string => `${order.id}-${String(index + 1)}`),
    );
    await expectAccessible();
  });

  it("asks for the orders by total when its header is pressed", async () => {
    const { asked } = await renderServed(DataTableFree09Example, TABLE);
    fireEvent.click(
      within(header(TABLE, /^Total/u))
        .getAllByRole("button")
        .at(0) ?? document.body,
    );
    await waitFor((): void => {
      expect(lastQuery(asked)?.sorting.at(0)?.field).toBe("total");
    });
  });

  it("hides a column from the toolbar's columns menu", async () => {
    await renderServed(DataTableFree09Example, TABLE);
    fireEvent.click(screen.getByRole("button", { name: /columns/iu }));
    fireEvent.click(screen.getByRole("menuitemcheckbox", { name: /Customer/u }));
    expect(within(tableNamed(TABLE)).queryByRole("columnheader", { name: /Customer/u })).toBeNull();
  });

  it("says so when asked for the lines of a row that is not an order", () => {
    render(<OrderLinesTable original={{ id: "SO-99999" }} />);
    expect(screen.getByText("No lines for this order.")).toBeDefined();
  });
});
