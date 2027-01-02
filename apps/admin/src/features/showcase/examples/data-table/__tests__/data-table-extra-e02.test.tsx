// @vitest-environment jsdom
// Extra scenario E2, Order management, over the API's stored orders: an order opened to its line items with its
// fulfilment strip, an order moved on and another cancelled from the row menu (each sent to the API), every matching
// order marked packed after the count is confirmed, the status filter and presets asked of the API, the packing list,
// and an axe scan; then the pure parts on their own.
import { type OrderRow, OrderRowSchema } from "@repo/contracts/showcase";
import type { GridBulkActionCommand, GridRowActionCommand } from "@repo/ui-kit-logic";
import { act, cleanup, fireEvent, screen, waitFor, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import type * as React from "react";
import { afterEach, describe, expect, it } from "vite-plus/test";

import {
  actOnOrder,
  bulkStatusOf,
  canCancel,
  DataTableExtraE02Example,
  fulfilmentTiles,
  linesOf,
  moveOrderTo,
  nextStatus,
  ORDERS_DATASET,
  orderTableRow,
  planOrderAction,
  planOrderBulk,
  uniformOrderChange,
} from "@/features/showcase/examples/data-table/data-table-extra-e02";

import { type ServedDataset, servedDataset, storedRows } from "./data-table-extra-fixtures";
import { expectAccessible, type RenderedFree, renderServed, tableNamed, watchFreeExamples } from "./data-table-free-harness";
import { exportFile, type MemoryExportSink, memoryExportSink } from "./data-table-wiring-test-kit";

const ORDERS: readonly OrderRow[] = storedRows(ORDERS_DATASET, OrderRowSchema);
const TABLE = "Orders";

/** The first order on the first page of ten that `matches`. */
function firstOnPage(matches: (order: OrderRow) => boolean): OrderRow {
  const order = ORDERS.slice(0, 10).find(matches);
  if (order === undefined) throw new Error("no such order on the first page");
  return order;
}

/** The first stored order with `status`. */
function firstWith(status: OrderRow["status"]): OrderRow {
  const order = ORDERS.find((candidate) => candidate.status === status);
  if (order === undefined) throw new Error(`no ${status} order`);
  return order;
}

/** The grid's body row for `id`. */
function rowOf(id: string): HTMLElement {
  const row = tableNamed(TABLE).querySelector<HTMLElement>(`tr[data-row-id="${id}"]`);
  if (row === null) throw new Error(`no row ${id}`);
  return row;
}

/** The ids of the order rows shown, in order. */
function orderIds(): string[] {
  return [...tableNamed(TABLE).querySelectorAll('tbody tr[aria-level="1"]')].map((row) => row.getAttribute("data-row-id") ?? "");
}

/** Picks an option of an open Base UI select. */
function pick(name: string): void {
  const option = screen.getByRole("option", { name });
  act((): void => {
    fireEvent.pointerDown(option, { pointerType: "mouse" });
    fireEvent.click(option);
  });
}

/** Renders E2 over the stored orders, changes kept. */
async function renderE2(
  exportSink: MemoryExportSink = memoryExportSink(),
): Promise<RenderedFree & { readonly api: ServedDataset }> {
  const api = servedDataset(ORDERS_DATASET);
  const rendered = await renderServed(
    (): React.JSX.Element => <DataTableExtraE02Example exportSink={exportSink} />,
    TABLE,
    api.answer,
    api.answers,
  );
  return { ...rendered, api };
}

/** A row-action command. */
function rowCommand(actionId: string, rowId: string): GridRowActionCommand {
  return { type: "row.action", commandId: "command-1", actionId, rowId };
}

/** A bulk command on picked rows. */
function bulkCommand(actionId: string): GridBulkActionCommand {
  return { type: "row.bulk-action", commandId: "command-1", actionId, target: { kind: "rows", rowIds: [] } };
}

afterEach((): void => {
  cleanup();
});

describe("E2 order management", () => {
  watchFreeExamples();

  it("opens an order to its line items, with its fulfilment strip, no menu on a line, and the API's figures", async () => {
    const user = userEvent.setup();
    await renderE2();
    const order = firstOnPage(() => true);
    expect(within(rowOf(order.id)).getByRole("img").getAttribute("aria-label")).toContain("Done");
    await user.click(within(rowOf(order.id)).getByRole("button", { name: `Expand ${order.id}` }));
    const line = rowOf(`${order.id}-L1`);
    expect(line.textContent).toContain(order.lineItems.at(0)?.product ?? "?");
    expect(line.textContent).toContain(order.lineItems.at(0)?.sku ?? "?");
    expect(within(line).queryByRole("button", { name: /^Actions for/u })).toBeNull();
    expect(document.querySelector('[data-kpi-id="orders"]')?.textContent).toContain(String(ORDERS.length));
    await expectAccessible();
  });

  it("moves an order to its next step and cancels it from the row menu, each sent to the API", async () => {
    const user = userEvent.setup();
    const { changes } = await renderE2();
    const open = firstOnPage((order) => order.status === "paid" || order.status === "placed");
    await user.click(within(rowOf(open.id)).getByRole("button", { name: `Actions for ${open.id}` }));
    await user.click(within(await screen.findByRole("menu")).getByRole("menuitem", { name: "Next step" }));
    await waitFor((): void => {
      expect(rowOf(open.id).textContent).toContain(open.status === "paid" ? "Packed" : "Paid");
    });
    expect(changes.at(0)).toMatchObject({ rowId: open.id, change: { version: null } });

    await user.click(within(rowOf(open.id)).getByRole("button", { name: `Actions for ${open.id}` }));
    await user.click(within(await screen.findByRole("menu")).getByRole("menuitem", { name: "Cancel order" }));
    await waitFor((): void => {
      expect(rowOf(open.id).textContent).toContain("Cancelled");
    });
    expect(changes.at(1)).toMatchObject({ rowId: open.id, change: { changes: { status: "cancelled" } } });
  });

  it("changes no order when the orders confirmed are fewer by the time the change arrives, and says so", async () => {
    const user = userEvent.setup();
    const { api } = await renderE2();
    await user.click(screen.getByRole("checkbox", { name: "Select all rows on this page" }));
    await user.click(await screen.findByRole("button", { name: `Select all ${String(ORDERS.length)} matching rows` }));
    await user.click(within(screen.getByRole("group", { name: "Bulk actions" })).getByRole("button", { name: "Mark packed" }));
    const dialog = await screen.findByRole("alertdialog", { name: `Mark packed ${String(ORDERS.length)} rows?` });
    api.drop(ORDERS.at(-1)?.id ?? "");
    await user.click(within(dialog).getByRole("button", { name: "Mark packed" }));

    expect(await screen.findByText(/Mark packed was not done: some of these rows were changed by someone else/u)).toBeTruthy();
    expect(api.rows().filter((row) => row["status"] === "packed")).toHaveLength(
      ORDERS.filter((order) => order.status === "packed").length,
    );
  });

  it("marks every matching order packed after the count is confirmed, then filters by status on the server", async () => {
    const user = userEvent.setup();
    const { api } = await renderE2();
    const behind = ORDERS.filter((order) => order.status === "placed" || order.status === "paid");
    await user.click(screen.getByRole("checkbox", { name: "Select all rows on this page" }));
    await user.click(await screen.findByRole("button", { name: `Select all ${String(ORDERS.length)} matching rows` }));
    await user.click(within(screen.getByRole("group", { name: "Bulk actions" })).getByRole("button", { name: "Mark packed" }));
    const dialog = await screen.findByRole("alertdialog", { name: `Mark packed ${String(ORDERS.length)} rows?` });
    await user.click(within(dialog).getByRole("button", { name: "Mark packed" }));
    await waitFor((): void => {
      expect(api.matching).toHaveLength(1);
    });
    expect(api.matching.at(0)?.change).toEqual({
      match: {
        filter: {
          kind: "group",
          combinator: "and",
          children: [{ kind: "condition", field: "status", operator: "in", values: ["placed", "paid"] }],
        },
        search: "",
      },
      changes: { status: "packed", stepsDone: 3 },
      confirmed: { match: { filter: null, search: "" }, count: ORDERS.length },
    });
    expect(api.rows().filter((row) => row["status"] === "placed")).toHaveLength(0);

    act(() => fireEvent.click(screen.getByRole("combobox", { name: /Status/u })));
    pick("Placed");
    await waitFor((): void => {
      expect(orderIds()).toHaveLength(0);
    });
    act(() => fireEvent.click(screen.getByRole("combobox", { name: /Status/u })));
    pick("Packed");
    await waitFor((): void => {
      expect(rowOf(behind.at(0)?.id ?? "?").textContent).toContain("Packed");
    });
  });

  it("narrows to the orders to pack from its status preset, then back to every order with All", async () => {
    const user = userEvent.setup();
    await renderE2();
    const tabs = screen.getByRole("group", { name: "Order status" });
    const paid = new Set(ORDERS.filter((order) => order.status === "paid").map((order) => order.id));
    await user.click(within(tabs).getByRole("button", { name: "To pack" }));
    await waitFor((): void => {
      expect(orderIds().length).toBe(Math.min(10, paid.size));
      expect(orderIds().every((id) => paid.has(id))).toBe(true);
    });
    await user.click(within(tabs).getByRole("button", { name: "All" }));
    await waitFor((): void => expect(orderIds()).toEqual(ORDERS.slice(0, 10).map((order) => order.id)));
  });

  it("writes the orders shown as a PDF packing list, an open order's lines under it", async () => {
    const user = userEvent.setup();
    const sink = memoryExportSink();
    await renderE2(sink);
    const order = firstOnPage(() => true);
    await user.click(within(rowOf(order.id)).getByRole("button", { name: `Expand ${order.id}` }));
    const shown = tableNamed(TABLE).querySelectorAll("tbody tr[data-row-id]").length;
    const { file, message } = await exportFile(user, sink, "PDF");
    expect(file?.name).toBe("Packing list.pdf");
    expect(file?.mediaType).toBe("application/pdf");
    expect(message).toBe(`Saved Packing list.pdf with ${String(shown)} rows.`);
  });
});

describe("E2's pure parts", () => {
  const placed = firstWith("placed");
  const shipped = firstWith("shipped");
  const delivered = firstWith("delivered");
  const cancelled = firstWith("cancelled");

  it("moves an order forward only, every step up to the new status done", () => {
    expect(moveOrderTo(placed, "packed")).toEqual({ status: "packed", stepsDone: 3 });
    expect(moveOrderTo(shipped, "packed")).toBeNull();
    expect(moveOrderTo(cancelled, "shipped")).toBeNull();
  });

  it("knows each order's next step and whether it can still be cancelled", () => {
    expect(nextStatus("placed")).toBe("paid");
    expect(nextStatus("delivered")).toBeNull();
    expect(nextStatus("cancelled")).toBeNull();
    expect(canCancel(placed)).toBe(true);
    expect(canCancel(shipped)).toBe(false);
    expect(actOnOrder(delivered, "advance")).toBeNull();
    expect(actOnOrder(shipped, "cancel")).toBeNull();
    expect(actOnOrder(placed, "archive")).toBeNull();
  });

  it("plans a row action, refusing an order the API no longer has or one that cannot act", () => {
    expect(planOrderAction(placed, rowCommand("advance", placed.id))).toEqual({
      ok: true,
      changes: [{ datasetId: ORDERS_DATASET, rowId: placed.id, changes: { status: "paid", stepsDone: 2 }, version: null }],
    });
    expect(planOrderAction(undefined, rowCommand("advance", "SO-none"))).toMatchObject({ ok: false });
    expect(planOrderAction(delivered, rowCommand("advance", delivered.id))).toMatchObject({ ok: false });
  });

  it("moves every order behind a bulk action's status to it in one change, and refuses an unknown action", () => {
    expect(bulkStatusOf("mark-packed")).toBe("packed");
    expect(bulkStatusOf("other")).toBeNull();
    expect(uniformOrderChange(bulkCommand("mark-shipped"))).toEqual({
      where: {
        kind: "group",
        combinator: "and",
        children: [{ kind: "condition", field: "status", operator: "in", values: ["placed", "paid", "packed"] }],
      },
      changes: { status: "shipped", stepsDone: 4 },
    });
    expect(uniformOrderChange(bulkCommand("archive"))).toBeNull();
    expect(planOrderBulk()).toEqual({ ok: false, reason: "The orders have no such action." });
  });

  it("shows an order's lines as sub-rows and its steps as tiles, and a line with neither", () => {
    const row = orderTableRow(cancelled);
    expect(linesOf(row)).toHaveLength(cancelled.lineItems.length);
    expect(fulfilmentTiles(row).map((tile) => tile.label)).toEqual(
      cancelled.fulfilment.map((_step, index) => (index < cancelled.stepsDone ? "Done" : "Cancelled")),
    );
    const line = row.lines.at(0);
    if (line === undefined) throw new Error("no line");
    expect(linesOf(line)).toBeUndefined();
    expect(fulfilmentTiles(line)).toEqual([]);
    expect(fulfilmentTiles(orderTableRow(placed)).map((tile) => tile.fill)).toEqual(
      placed.fulfilment.map((_step, index) => (index < placed.stepsDone ? "solid" : "outline")),
    );
  });
});
