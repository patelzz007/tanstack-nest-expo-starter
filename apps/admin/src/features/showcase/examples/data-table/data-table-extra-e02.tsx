// Extra scenario E2, Order management (PRESETS.md): orders that open to their line items, each with a strip of its
// five fulfilment steps (done, to come, or cancelled, each with its own fill). A row's menu moves an order to its next
// step or cancels it; ticked orders, or every one the filters match, are marked packed or shipped in one go. Status
// presets (All, To pack, To ship, Delivered, Cancelled) narrow the orders in one press, and "Export as PDF" writes the
// orders shown as a packing list. The API (`/showcase-datasets/order-management`, #51) sorts, filters, searches and
// pages the orders, finds the ones an action reaches and keeps their new status; the lines come inside their order.

import { type OrderRow, OrderRowSchema } from "@repo/contracts/showcase";
import type { GridBulkActionCommand, GridCommandPort, GridFilterPreset, GridRowActionCommand } from "@repo/ui-kit-logic";
import {
  analyticsCell,
  DataTable,
  expanding,
  filterBuilder,
  mobileCards,
  quickFilters,
  recordsPreset,
  type DataTableColumnDef,
  type DataTableFeature,
  type GridQueryPort,
} from "@repo/ui/components/data-table";
import {
  cellRenderer,
  StatusCell,
  type StatusCellOption,
  type StripTile,
} from "@repo/ui/components/data-table-cells/data-table-cells";
import { BanIcon, PackageCheckIcon, StepForwardIcon, TruckIcon } from "lucide-react";
import * as React from "react";

import { type ShowcaseRowChangeInput, useShowcaseDatasetSource } from "@/features/showcase/application/showcase-dataset-source";

import {
  EXTRA_CURRENCY,
  ExtraScenario,
  mappedSource,
  oneOfFilter,
  servedBulkPort,
  servedRowActionPort,
  useExtraKpis,
  useRowChanges,
  type PlannedChanges,
  type RowChangesCommand,
  type UniformChange,
} from "./data-table-extra-shared";
import { choicePresets, exportingTo, type ExampleExportProps } from "./data-table-scenario-parts";

/** The dataset the orders come from: 80 orders. */
export const ORDERS_DATASET = "order-management";

/** An order's status. */
export type OrderStatus = OrderRow["status"];

/** The statuses an order moves through, in order; a cancelled order leaves the chain. */
export const ORDER_CHAIN: readonly OrderStatus[] = ["placed", "paid", "packed", "shipped", "delivered"];

/** What moving an order forward to a status sets. */
export interface OrderMove {
  readonly status: OrderStatus;
  readonly stepsDone: number;
}

/** What moving `order` forward to `target` sets: the status, and every step up to it done; `null` if it cannot. */
export function moveOrderTo(order: OrderRow, target: OrderStatus): OrderMove | null {
  const from = ORDER_CHAIN.indexOf(order.status);
  const to = ORDER_CHAIN.indexOf(target);
  return from === -1 || to <= from ? null : { status: target, stepsDone: to + 1 };
}

/** The status after `status`, or `null` once delivered or cancelled. */
export function nextStatus(status: OrderStatus): OrderStatus | null {
  const at = ORDER_CHAIN.indexOf(status);
  return at === -1 ? null : (ORDER_CHAIN.at(at + 1) ?? null);
}

/** Whether an order can still be cancelled: not yet shipped. */
export function canCancel(order: OrderRow): boolean {
  return order.status === "placed" || order.status === "paid" || order.status === "packed";
}

/** What a row action sets: "advance" moves the order one step, "cancel" stops it before it ships; `null` if it cannot. */
export function actOnOrder(order: OrderRow, actionId: string): Partial<OrderMove> | null {
  const next = nextStatus(order.status);
  if (actionId === "advance" && next !== null) {
    return moveOrderTo(order, next);
  }
  if (actionId === "cancel" && canCancel(order)) {
    return { status: "cancelled" };
  }
  return null;
}

/** The change of one order, whatever its version (the last write wins). */
function orderChange(order: OrderRow, move: Partial<OrderMove>): ShowcaseRowChangeInput {
  return { datasetId: ORDERS_DATASET, rowId: order.id, changes: { ...move }, version: null };
}

/** What a row action sends for the order as the API holds it, or why not. */
export function planOrderAction(order: OrderRow | undefined, command: GridRowActionCommand): PlannedChanges {
  const move = order === undefined ? null : actOnOrder(order, command.actionId);
  return order === undefined || move === null
    ? { ok: false, reason: "This order cannot do that now." }
    : { ok: true, changes: [orderChange(order, move)] };
}

/** The status a bulk action's id moves orders to, or `null` for an id the orders do not know. */
export function bulkStatusOf(actionId: string): OrderStatus | null {
  if (actionId === "mark-packed") {
    return "packed";
  }
  return actionId === "mark-shipped" ? "shipped" : null;
}

/**
 * The one change a bulk command makes: every order it reaches that is still behind the status moves to it, every step
 * up to it done; the API finds those orders itself. `null` for an action the orders do not have.
 */
export function uniformOrderChange(command: GridBulkActionCommand): UniformChange | null {
  const target = bulkStatusOf(command.actionId);
  if (target === null) return null;
  const to = ORDER_CHAIN.indexOf(target);
  return { where: oneOfFilter("status", ORDER_CHAIN.slice(0, to)), changes: { status: target, stepsDone: to + 1 } };
}

/** A bulk command the orders do not have: every one they do is a uniform change. */
export function planOrderBulk(): PlannedChanges {
  return { ok: false, reason: "The orders have no such action." };
}

// ---------------------------------------------------------------------------------------------------------------------
// The table's rows: an order, or one of its line items under it. Their fields are named as the dataset's, so the
// table's sorting and filters go to the API as they are.
// ---------------------------------------------------------------------------------------------------------------------

/** An order as the table shows it, with its line items as sub-rows. */
export interface OrderTableOrder {
  readonly kind: "order";
  readonly id: string;
  readonly customer: string;
  readonly status: OrderStatus;
  readonly placedAt: number | null;
  readonly itemCount: number;
  readonly total: number;
  readonly stepsDone: number;
  readonly order: OrderRow;
  readonly lines: readonly OrderTableLine[];
}

/** A line item under its order. It carries its order's status, so it reads like its order in a status column. */
export interface OrderTableLine {
  readonly kind: "line";
  readonly id: string;
  readonly sku: string;
  readonly customer: string;
  readonly status: OrderStatus;
  readonly placedAt: number | null;
  readonly itemCount: number;
  readonly total: number;
  readonly stepsDone: number;
}

/** A row of the table. */
export type OrderTableRow = OrderTableOrder | OrderTableLine;

/** An order as a table row, with its line items. */
export function orderTableRow(order: OrderRow): OrderTableOrder {
  return {
    kind: "order",
    id: order.id,
    customer: order.customer,
    status: order.status,
    placedAt: order.placedAt,
    itemCount: order.itemCount,
    total: order.total,
    stepsDone: order.stepsDone,
    order,
    lines: order.lineItems.map((item, index): OrderTableLine => ({
      kind: "line",
      id: `${order.id}-L${String(index + 1)}`,
      sku: item.sku,
      customer: item.product,
      status: order.status,
      placedAt: null,
      itemCount: item.quantity,
      total: item.lineTotal,
      stepsDone: 0,
    })),
  };
}

/** An order's line items, the sub-rows of its row; a line item has none. */
export function linesOf(row: OrderTableRow): readonly OrderTableRow[] | undefined {
  return row.kind === "order" ? row.lines : undefined;
}

/** An order's five steps as tiles: done, to come, or cancelled, each with its own fill. A line item has none. */
export function fulfilmentTiles(row: OrderTableRow): readonly StripTile[] {
  if (row.kind === "line") {
    return [];
  }
  const cancelled = row.status === "cancelled";
  return row.order.fulfilment.map((_step, index): StripTile => {
    if (index < row.stepsDone) {
      return { label: "Done", tone: "success", fill: "solid" };
    }
    return cancelled
      ? { label: "Cancelled", tone: "danger", fill: "soft" }
      : { label: "To come", tone: "muted", fill: "outline" };
  });
}

/** The statuses, with their words and tones. */
export const ORDER_STATUSES: readonly StatusCellOption[] = [
  { value: "placed", label: "Placed", tone: "neutral" },
  { value: "paid", label: "Paid", tone: "info" },
  { value: "packed", label: "Packed", tone: "info" },
  { value: "shipped", label: "Shipped", tone: "warning" },
  { value: "delivered", label: "Delivered", tone: "success" },
  { value: "cancelled", label: "Cancelled", tone: "danger" },
];

const COLUMNS: readonly DataTableColumnDef<OrderTableRow>[] = [
  // An order shows its number, a line item its SKU; the API sorts the orders by number.
  { id: "id", header: "Order", accessorFn: (row): string => (row.kind === "order" ? row.id : row.sku) },
  { accessorKey: "customer", header: "Customer or item", size: 260 },
  {
    accessorKey: "status",
    header: "Status",
    // A line item shares its order's status, but shows none of its own.
    cell: ({ row }): React.ReactNode =>
      row.original.kind === "line" ? null : (
        <StatusCell row={row.original} value={row.original.status} config={{ options: ORDER_STATUSES }} />
      ),
  },
  {
    accessorKey: "stepsDone",
    header: "Fulfilment",
    cell: analyticsCell(cellRenderer<OrderTableRow, "strip">("strip", { tiles: fulfilmentTiles })),
  },
  {
    accessorKey: "placedAt",
    header: "Placed",
    cell: analyticsCell(cellRenderer<OrderTableRow, "date">("date", { style: "dateTime" })),
  },
  {
    accessorKey: "itemCount",
    header: "Items",
    meta: { align: "end" },
    cell: analyticsCell(cellRenderer<OrderTableRow, "number">("number", {})),
  },
  {
    accessorKey: "total",
    header: "Total",
    meta: { align: "end" },
    cell: analyticsCell(cellRenderer<OrderTableRow, "currency">("currency", { currency: EXTRA_CURRENCY })),
  },
];

/** Whether a row is an order, not a line item under one. */
function isOrderRow(row: { readonly depth: number }): boolean {
  return row.depth === 0;
}

/** The status presets, as tabs: every order, then the orders at one step of their fulfilment. */
export const ORDER_PRESETS: readonly GridFilterPreset[] = [
  { id: "all", label: "All", filter: null, search: "" },
  ...choicePresets("status", [
    { value: "paid", label: "To pack" },
    { value: "packed", label: "To ship" },
    { value: "delivered", label: "Delivered" },
    { value: "cancelled", label: "Cancelled" },
  ]),
];

/** An order's id. */
function idOf(order: OrderRow): string {
  return order.id;
}

/**
 * The table's features: the records preset with the order actions (sent to the API), the line items under each order,
 * the status presets over the filter builder, and the packing list, saved to `exportSink` when one is given.
 */
function featuresFor(
  orders: GridQueryPort<OrderRow>,
  changes: GridCommandPort<RowChangesCommand>,
  exportSink: ExampleExportProps["exportSink"],
): readonly DataTableFeature[] {
  const rowPort = servedRowActionPort<OrderRow>({ source: orders, changes, idOf, plan: planOrderAction });
  const bulkPort = servedBulkPort<OrderRow>({
    datasetId: ORDERS_DATASET,
    source: orders,
    changes,
    idOf,
    uniform: uniformOrderChange,
    plan: planOrderBulk,
  });
  return [
    // The cards come first so the row menu's provider wraps them too; the preset's own cards sit outside it.
    mobileCards(),
    ...recordsPreset({
      mobileCards: false,
      filtering: { columns: { status: { kind: "select", label: "Status", options: ORDER_STATUSES } } },
      pagination: { pageSizes: [10, 25, 50] },
      rowSelection: { enableRow: isOrderRow },
      bulkActions: {
        port: bulkPort,
        actions: [
          { id: "mark-packed", label: "Mark packed", icon: <PackageCheckIcon /> },
          { id: "mark-shipped", label: "Mark shipped", icon: <TruckIcon /> },
        ],
      },
      rowActions: {
        port: rowPort,
        actions: [
          { id: "advance", label: "Next step", icon: <StepForwardIcon />, visible: isOrderRow },
          { id: "cancel", label: "Cancel order", icon: <BanIcon />, destructive: true, visible: isOrderRow },
        ],
      },
    }),
    expanding(),
    filterBuilder({
      columns: { status: { kind: "enum", options: ORDER_STATUSES }, customer: { kind: "text", label: "Customer" } },
    }),
    quickFilters({ presets: ORDER_PRESETS, labels: { presets: "Order status" } }),
    exportingTo(exportSink, { title: "Packing list", formats: ["pdf"] }),
  ];
}

/** Extra scenario E2: orders with their line items and fulfilment, moved on one at a time or in bulk. */
export function DataTableExtraE02Example({ exportSink }: ExampleExportProps = {}): React.JSX.Element {
  const orders = useShowcaseDatasetSource(ORDERS_DATASET, OrderRowSchema);
  const changes = useRowChanges();
  const kpis = useExtraKpis(ORDERS_DATASET);
  const rows = React.useMemo((): GridQueryPort<OrderTableRow> => mappedSource(orders, orderTableRow), [orders]);
  const features = React.useMemo(
    (): readonly DataTableFeature[] => featuresFor(orders, changes, exportSink),
    [orders, changes, exportSink],
  );
  return (
    <ExtraScenario kpis={kpis} kpiLabel="Key figures of the orders">
      <DataTable
        source={rows}
        columns={COLUMNS}
        getRowId={(row): string => row.id}
        getSubRows={linesOf}
        aria-label="Orders"
        features={features}
      />
    </ExtraScenario>
  );
}
