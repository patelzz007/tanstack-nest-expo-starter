import { type OrderLineItem, type OrderRow, OrderRowSchema } from "@repo/contracts/showcase";
import {
  analyticsCell,
  columnOrdering,
  columnPinning,
  columnVisibility,
  DataTable,
  DETAIL_PANEL_COLUMN_ID,
  detailPanel,
  pagination,
  sorting,
  type DataTableColumnDef,
  type GridState,
} from "@repo/ui/components/data-table";
import { cellRenderer, type StatusCellOption } from "@repo/ui/components/data-table-cells/data-table-cells";
import type * as React from "react";

import { FREE_CURRENCY } from "./data-table-free-members";
import { useFreeOrders } from "./data-table-free-orders";

/** One line of an order. */
type OrderLine = OrderLineItem;

/** The statuses of an order and their tones. */
const ORDER_STATUS_OPTIONS: readonly StatusCellOption[] = [
  { value: "placed", label: "Placed", tone: "neutral" },
  { value: "paid", label: "Paid", tone: "info" },
  { value: "packed", label: "Packed", tone: "info" },
  { value: "shipped", label: "Shipped", tone: "warning" },
  { value: "delivered", label: "Delivered", tone: "success" },
  { value: "cancelled", label: "Cancelled", tone: "danger" },
];

const ORDER_COLUMNS: readonly DataTableColumnDef<OrderRow>[] = [
  { accessorKey: "id", header: "Order", meta: { label: "Order" }, size: 120 },
  { accessorKey: "customer", header: "Customer", meta: { label: "Customer" }, size: 260 },
  {
    accessorKey: "itemCount",
    header: "Items",
    meta: { label: "Items", align: "end" },
    size: 90,
    cell: analyticsCell(cellRenderer<OrderRow, "number">("number", {})),
  },
  {
    accessorKey: "total",
    header: "Total",
    meta: { label: "Total", align: "end" },
    size: 140,
    cell: analyticsCell(cellRenderer<OrderRow, "currency">("currency", { currency: FREE_CURRENCY })),
  },
  {
    accessorKey: "status",
    header: "Status",
    meta: { label: "Status" },
    size: 130,
    cell: analyticsCell(cellRenderer<OrderRow, "status">("status", { options: ORDER_STATUS_OPTIONS })),
  },
];

const LINE_COLUMNS: readonly DataTableColumnDef<OrderLine>[] = [
  { accessorKey: "product", header: "Product", meta: { label: "Product" } },
  { accessorKey: "sku", header: "SKU", meta: { label: "SKU" } },
  {
    accessorKey: "quantity",
    header: "Qty",
    meta: { label: "Qty", align: "end" },
    cell: analyticsCell(cellRenderer<OrderLine, "number">("number", {})),
  },
  {
    accessorKey: "unitPrice",
    header: "Price",
    meta: { label: "Price", align: "end" },
    cell: analyticsCell(cellRenderer<OrderLine, "currency">("currency", { currency: FREE_CURRENCY })),
  },
  {
    accessorKey: "lineTotal",
    header: "Line total",
    meta: { label: "Line total", align: "end" },
    cell: analyticsCell(cellRenderer<OrderLine, "currency">("currency", { currency: FREE_CURRENCY })),
  },
];

const LINE_FEATURES = [sorting()];

/** A line's id within its order: its place, since one product can appear twice. */
export function lineId(line: OrderLine, index: number): string {
  return `${line.sku}-${String(index)}`;
}

/** An order's id. */
function getOrderId(order: OrderRow): string {
  return order.id;
}

/**
 * The sub-table of one order's lines, or a note when the row is not an order. The detail panel is handed the grid's
 * row of any type, so the row is read as an order.
 */
export function OrderLinesTable<TRow>({ original }: { readonly original: TRow }): React.JSX.Element {
  const parsed = OrderRowSchema.safeParse(original);
  const order = parsed.success ? parsed.data : null;
  if (order === null) {
    return <p className="p-3 text-sm text-muted-foreground">No lines for this order.</p>;
  }
  return (
    <div className="bg-muted/30 p-3 ps-12">
      <DataTable
        data={order.lineItems}
        columns={LINE_COLUMNS}
        getRowId={lineId}
        aria-label={`Lines of order ${order.id}`}
        features={LINE_FEATURES}
        className="rounded-md border bg-background"
      />
    </div>
  );
}

const FEATURES = [
  sorting(),
  columnVisibility(),
  columnOrdering(),
  columnPinning(),
  detailPanel({ render: (row): React.ReactNode => <OrderLinesTable original={row.original} /> }),
  pagination({ pageSizes: [5, 10, 25] }),
];

const INITIAL_STATE: Partial<GridState> = {
  pagination: { kind: "offset", pageIndex: 0, pageSize: 5 },
  // The toggle column is pinned with the order, so the two stay together at the start.
  columnPinning: { start: [DETAIL_PANEL_COLUMN_ID, "id"], end: [] },
};

/**
 * Free example 9: orders, read page by page from the API, whose rows open onto a sub-table of their line items, itself
 * sortable (the lines come with their order). The order columns can
 * be hidden, moved and pinned from the toolbar and each header's menu; the order number starts pinned.
 */
export function DataTableFree09Example(): React.JSX.Element {
  const orders = useFreeOrders();
  return (
    <DataTable
      source={orders}
      columns={ORDER_COLUMNS}
      getRowId={getOrderId}
      aria-label="Orders"
      features={FEATURES}
      initialState={INITIAL_STATE}
    />
  );
}
