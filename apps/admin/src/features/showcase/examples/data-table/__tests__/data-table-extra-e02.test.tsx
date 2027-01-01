// @vitest-environment jsdom
// Extra scenario E2, Order management: rendered from its seeded orders, an order opened to its line items with its
// fulfilment strip, an order moved on and another cancelled from the row menu, every matching order marked packed after
// the count is confirmed, the status filter, and an axe scan with no console error; then the handlers on their own.
import type { GridBulkActionCommand, GridRecordTarget, GridRowActionCommand } from "@repo/ui-kit-logic";
import { act, cleanup, fireEvent, render, screen, waitFor, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { afterEach, beforeEach, describe, expect, it, vi } from "vite-plus/test";

import {
  actOnOrder,
  bulkStatusOf,
  canCancel,
  DataTableExtraE02Example,
  executeOrderAction,
  executeOrderBulk,
  fulfilmentTiles,
  linesOf,
  moveOrderTo,
  nextStatus,
  orderTableRows,
} from "@/features/showcase/examples/data-table/data-table-extra-e02";
import { orderManagementDataset, SAMPLE_AS_OF_MS, type OrderRow } from "@/features/showcase/sample-data/data-grid";

import { accessibilityViolations } from "../../../../../../../../packages/ui/test/axe";
import { installJsdomUiShims } from "../../../../../../test/showcase/jsdom-ui-shims";
import { UiKitTestProviders } from "../../../../../../test/showcase/providers";
import { exportFile, memoryExportSink } from "./data-table-wiring-test-kit";

const ORDERS: readonly OrderRow[] = orderManagementDataset.rows().toArray();

/** The first order on the first page of ten that `matches`. */
function firstOnPage(matches: (order: OrderRow) => boolean): OrderRow {
  const order = ORDERS.slice(0, 10).find(matches);
  if (order === undefined) {
    throw new Error("no such order on the first page");
  }
  return order;
}

/** The first seeded order with `status`. */
function firstWith(status: OrderRow["status"]): OrderRow {
  const order = ORDERS.find((candidate) => candidate.status === status);
  if (order === undefined) {
    throw new Error(`no ${status} order`);
  }
  return order;
}

/** The grid. */
function grid(): HTMLElement {
  return screen.getByRole("treegrid", { name: "Orders" });
}

/** The grid's body row for `id`. */
function rowOf(id: string): HTMLElement {
  const row = grid().querySelector<HTMLElement>(`tr[data-row-id="${id}"]`);
  if (row === null) {
    throw new Error(`no row ${id}`);
  }
  return row;
}

/** Picks an option of an open Base UI select. */
function pick(name: string): void {
  const option = screen.getByRole("option", { name });
  act((): void => {
    fireEvent.pointerDown(option, { pointerType: "mouse" });
    fireEvent.click(option);
  });
}

/** A row-action command. */
function rowCommand(actionId: string, rowId: string): GridRowActionCommand {
  return { type: "row.action", commandId: "command-1", actionId, rowId };
}

/** A bulk command. */
function bulkCommand(actionId: string, target: GridRecordTarget): GridBulkActionCommand {
  return { type: "row.bulk-action", commandId: "command-1", actionId, target };
}

afterEach((): void => {
  cleanup();
});

describe("E2 order management", () => {
  installJsdomUiShims();
  const errors = vi.fn();

  beforeEach((): void => {
    errors.mockReset();
    vi.spyOn(console, "error").mockImplementation(errors);
  });

  afterEach((): void => {
    vi.restoreAllMocks();
  });

  it("opens an order to its line items, with its fulfilment strip and no menu on a line", async () => {
    const user = userEvent.setup();
    render(<DataTableExtraE02Example />, { wrapper: UiKitTestProviders });
    const order = firstOnPage(() => true);
    expect(within(rowOf(order.id)).getByRole("img").getAttribute("aria-label")).toContain("Done");
    await user.click(within(rowOf(order.id)).getByRole("button", { name: `Expand ${order.id}` }));
    const line = rowOf(`${order.id}-L1`);
    expect(line.textContent).toContain(order.lineItems.at(0)?.product ?? "?");
    expect(within(line).queryByRole("button", { name: /^Actions for/u })).toBeNull();
    expect(document.querySelector('[data-kpi-id="orders"]')?.textContent).toContain(String(ORDERS.length));
    expect(await accessibilityViolations(document.body)).toEqual([]);
    expect(errors).not.toHaveBeenCalled();
  });

  it("moves an order to its next step and cancels another from the row menu", async () => {
    const user = userEvent.setup();
    render(<DataTableExtraE02Example />, { wrapper: UiKitTestProviders });
    const paid = firstOnPage((order) => order.status === "paid" || order.status === "placed");
    await user.click(within(rowOf(paid.id)).getByRole("button", { name: `Actions for ${paid.id}` }));
    await user.click(within(await screen.findByRole("menu")).getByRole("menuitem", { name: "Next step" }));
    expect(rowOf(paid.id).textContent).toContain(paid.status === "paid" ? "Packed" : "Paid");

    await user.click(within(rowOf(paid.id)).getByRole("button", { name: `Actions for ${paid.id}` }));
    await user.click(within(await screen.findByRole("menu")).getByRole("menuitem", { name: "Cancel order" }));
    expect(rowOf(paid.id).textContent).toContain("Cancelled");
    expect(errors).not.toHaveBeenCalled();
  });

  it("marks every matching order packed after the count is confirmed, and filters by status", async () => {
    const user = userEvent.setup();
    render(<DataTableExtraE02Example />, { wrapper: UiKitTestProviders });
    await user.click(screen.getByRole("checkbox", { name: "Select all rows on this page" }));
    await user.click(screen.getByRole("button", { name: `Select all ${String(ORDERS.length)} matching rows` }));
    await user.click(within(screen.getByRole("group", { name: "Bulk actions" })).getByRole("button", { name: "Mark packed" }));
    const dialog = await screen.findByRole("alertdialog", { name: `Mark packed ${String(ORDERS.length)} rows?` });
    await user.click(within(dialog).getByRole("button", { name: "Mark packed" }));
    expect(screen.queryByRole("group", { name: "Bulk actions" })).toBeNull();

    act(() => fireEvent.click(screen.getByRole("combobox", { name: /Status/u })));
    pick("Placed");
    expect(grid().querySelectorAll("tbody tr[data-row-id]")).toHaveLength(0);
    act(() => fireEvent.click(screen.getByRole("combobox", { name: /Status/u })));
    pick("Packed");
    const packed = ORDERS.filter((order) => ["placed", "paid", "packed"].includes(order.status));
    expect(rowOf(packed.at(0)?.id ?? "?").textContent).toContain("Packed");
    expect(errors).not.toHaveBeenCalled();
  });
});

describe("E2's handlers", () => {
  const placed = firstWith("placed");
  const shipped = firstWith("shipped");
  const delivered = firstWith("delivered");
  const cancelled = firstWith("cancelled");

  it("narrows to the orders to pack from its status preset, then back to every order with All", async () => {
    const user = userEvent.setup();
    render(<DataTableExtraE02Example />, { wrapper: UiKitTestProviders });
    const tabs = screen.getByRole("group", { name: "Order status" });
    const orderIds = (): string[] =>
      [...grid().querySelectorAll('tbody tr[aria-level="1"]')].map((row) => row.getAttribute("data-row-id") ?? "");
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
    render(<DataTableExtraE02Example exportSink={sink} />, { wrapper: UiKitTestProviders });
    const order = firstOnPage(() => true);
    await user.click(within(rowOf(order.id)).getByRole("button", { name: `Expand ${order.id}` }));
    // The page holds ten rows, an open order's lines among them; before the fix an open line stopped the export.
    const shown = grid().querySelectorAll("tbody tr[data-row-id]").length;
    expect(rowOf(`${order.id}-L1`)).toBeTruthy();
    const { file, message } = await exportFile(user, sink, "PDF");
    expect(file?.name).toBe("Packing list.pdf");
    expect(file?.mediaType).toBe("application/pdf");
    expect(message).toBe(`Saved Packing list.pdf with ${String(shown)} rows.`);
  });

  it("moves an order forward only, filling each newly done step as of the sample day", () => {
    const packed = moveOrderTo(placed, "packed");
    expect(packed).toMatchObject({ status: "packed", stepsDone: 3 });
    expect(packed.fulfilment.map((step) => step.at !== null)).toEqual([true, true, true, false, false]);
    expect(packed.fulfilment.at(2)?.at).toBe(SAMPLE_AS_OF_MS);
    expect(packed.fulfilment.at(0)?.at).toBe(placed.fulfilment.at(0)?.at);
    expect(moveOrderTo(shipped, "packed")).toBe(shipped);
    expect(moveOrderTo(cancelled, "shipped")).toBe(cancelled);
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

  it("answers row actions, refusing an unknown order", () => {
    const moved = executeOrderAction(ORDERS, rowCommand("advance", placed.id));
    expect(moved.result.kind).toBe("applied");
    expect(moved.orders.find((order) => order.id === placed.id)?.status).toBe("paid");
    expect(executeOrderAction(ORDERS, rowCommand("advance", "SO-none")).orders).toBe(ORDERS);
  });

  it("marks picked orders shipped, and refuses an unknown action, no order behind, and a stale count", () => {
    expect(bulkStatusOf("mark-packed")).toBe("packed");
    expect(bulkStatusOf("mark-shipped")).toBe("shipped");
    expect(bulkStatusOf("other")).toBeNull();
    const rows: GridRecordTarget = { kind: "rows", rowIds: [placed.id, delivered.id] };
    const moved = executeOrderBulk(ORDERS, bulkCommand("mark-shipped", rows));
    expect(moved.orders.find((order) => order.id === placed.id)?.status).toBe("shipped");
    expect(moved.orders.find((order) => order.id === delivered.id)).toBe(delivered);
    expect(executeOrderBulk(ORDERS, bulkCommand("archive", rows)).result.kind).toBe("rejected");
    expect(executeOrderBulk(ORDERS, bulkCommand("mark-packed", { kind: "rows", rowIds: [delivered.id] })).result).toMatchObject({
      kind: "rejected",
      reason: "None of these orders is waiting to be packed.",
    });
    const stale: GridRecordTarget = {
      kind: "all-matching",
      queryKey: "q",
      filter: null,
      search: placed.customer,
      excludedRowIds: [],
      count: ORDERS.length,
    };
    expect(executeOrderBulk(ORDERS, bulkCommand("mark-packed", stale)).result.kind).toBe("rejected");
  });

  it("shows an order's lines as sub-rows and its steps as tiles, and a line with neither", () => {
    const first = orderTableRows([cancelled]).at(0);
    if (first === undefined) {
      throw new Error("no row");
    }
    expect(linesOf(first)).toHaveLength(cancelled.lineItems.length);
    expect(fulfilmentTiles(first).map((tile) => tile.label)).toEqual([
      "Done",
      "Cancelled",
      "Cancelled",
      "Cancelled",
      "Cancelled",
    ]);
    const line = first.lines.at(0);
    if (line === undefined) {
      throw new Error("no line");
    }
    expect(linesOf(line)).toBeUndefined();
    expect(fulfilmentTiles(line)).toEqual([]);
    const open = orderTableRows([placed]).at(0);
    expect(open === undefined ? [] : fulfilmentTiles(open).map((tile) => tile.fill)).toEqual([
      "solid",
      "outline",
      "outline",
      "outline",
      "outline",
    ]);
  });
});
