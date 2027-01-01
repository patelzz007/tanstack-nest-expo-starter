// Extra scenario E2, Order management (PRESETS.md): orders that open to their line items, each with a strip of its
// five fulfilment steps (done, to come, or cancelled, each with its own fill). A row's menu moves an order to its next
// step or cancels it; ticked orders, or every one the filters match, are marked packed or shipped in one go. Status
// presets (All, To pack, To ship, Delivered, Cancelled) narrow the orders in one press, and "Export as PDF" writes the
// orders shown as a packing list.

import {
  consoleGridWarnings,
  createGridFieldCatalog,
  gridApplied,
  gridRejected,
  type GridBulkActionCommand,
  type GridCommandPort,
  type GridCommandResult,
  type GridFieldCatalog,
  type GridFilterPreset,
  type GridRowActionCommand,
} from "@repo/ui-kit-logic";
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
} from "@repo/ui/components/data-table";
import {
  cellRenderer,
  StatusCell,
  type StatusCellOption,
  type StripTile,
} from "@repo/ui/components/data-table-cells/data-table-cells";
import { BanIcon, PackageCheckIcon, StepForwardIcon, TruckIcon } from "lucide-react";
import * as React from "react";

import {
  orderManagementDataset,
  SAMPLE_AS_OF_MS,
  SAMPLE_CURRENCY,
  type OrderRow,
} from "@/features/showcase/sample-data/data-grid";

import {
  createScenarioStore,
  resolveBulkTarget,
  useScenarioStore,
  type ScenarioStore,
  ExtraScenario,
} from "./data-table-extra-shared";
import { choicePresets, exportingTo, type ExampleExportProps } from "./data-table-scenario-parts";

/** An order's status. */
export type OrderStatus = OrderRow["status"];

/** The statuses an order moves through, in order; a cancelled order leaves the chain. */
export const ORDER_CHAIN: readonly OrderStatus[] = ["placed", "paid", "packed", "shipped", "delivered"];

/** The order after moving forward to `target`: every step up to it is done, the new ones as of the sample day. */
export function moveOrderTo(order: OrderRow, target: OrderStatus): OrderRow {
  const from = ORDER_CHAIN.indexOf(order.status);
  const to = ORDER_CHAIN.indexOf(target);
  if (from === -1 || to <= from) {
    return order;
  }
  const stepsDone = to + 1;
  return {
    ...order,
    status: target,
    stepsDone,
    fulfilment: order.fulfilment.map((step, index): OrderRow["fulfilment"][number] =>
      index < stepsDone && step.at === null ? { ...step, at: SAMPLE_AS_OF_MS } : step,
    ),
  };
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

/** The order after a row action: "advance" moves it one step, "cancel" stops it before it ships; `null` if it cannot. */
export function actOnOrder(order: OrderRow, actionId: string): OrderRow | null {
  const next = nextStatus(order.status);
  if (actionId === "advance" && next !== null) {
    return moveOrderTo(order, next);
  }
  if (actionId === "cancel" && canCancel(order)) {
    return { ...order, status: "cancelled" };
  }
  return null;
}

/** The orders after a row action, and the grid's answer. A refused action leaves the orders as they were. */
export function executeOrderAction(
  orders: readonly OrderRow[],
  command: GridRowActionCommand,
): { readonly orders: readonly OrderRow[]; readonly result: GridCommandResult } {
  const order = orders.find((candidate): boolean => candidate.id === command.rowId);
  const changed = order === undefined ? null : actOnOrder(order, command.actionId);
  if (changed === null) {
    return { orders, result: gridRejected(command.commandId, "This order cannot do that now.") };
  }
  return {
    orders: orders.map((candidate): OrderRow => (candidate.id === changed.id ? changed : candidate)),
    result: gridApplied(command.commandId),
  };
}

/** The status a bulk action's id moves orders to, or `null` for an id the orders do not know. */
export function bulkStatusOf(actionId: string): OrderStatus | null {
  if (actionId === "mark-packed") {
    return "packed";
  }
  return actionId === "mark-shipped" ? "shipped" : null;
}

/** The fields the status filter and the search read, under the ids of the table's columns. */
export const ORDER_CATALOG: GridFieldCatalog<OrderRow> = createGridFieldCatalog<OrderRow>(
  [
    { id: "reference", kind: "text", label: "Order", read: (order): string => order.id },
    { id: "name", kind: "text", label: "Customer", read: (order): string => order.customer },
    { id: "status", kind: "enum", label: "Status", read: (order): string => order.status },
  ],
  consoleGridWarnings,
);

/** The orders after a bulk command: those the target names that are behind the status move to it. */
export function executeOrderBulk(
  orders: readonly OrderRow[],
  command: GridBulkActionCommand,
): { readonly orders: readonly OrderRow[]; readonly result: GridCommandResult } {
  const target = bulkStatusOf(command.actionId);
  if (target === null) {
    return { orders, result: gridRejected(command.commandId, "The orders have no such action.") };
  }
  const resolved = resolveBulkTarget(orders, command.target, ORDER_CATALOG, (order): string => order.id);
  if (!resolved.ok) {
    return { orders, result: gridRejected(command.commandId, resolved.reason) };
  }
  const chosen = new Set(resolved.ids);
  const next = orders.map((order): OrderRow => (chosen.has(order.id) ? moveOrderTo(order, target) : order));
  if (next.every((order, index): boolean => order === orders.at(index))) {
    return { orders, result: gridRejected(command.commandId, `None of these orders is waiting to be ${target}.`) };
  }
  return { orders: next, result: gridApplied(command.commandId) };
}

// ---------------------------------------------------------------------------------------------------------------------
// The table's rows: an order, or one of its line items under it.
// ---------------------------------------------------------------------------------------------------------------------

/** An order as the table shows it, with its line items as sub-rows. */
export interface OrderTableOrder {
  readonly kind: "order";
  readonly id: string;
  readonly reference: string;
  readonly name: string;
  readonly status: OrderStatus;
  readonly placedAt: number | null;
  readonly quantity: number;
  readonly amount: number;
  readonly order: OrderRow;
  readonly lines: readonly OrderTableLine[];
}

/** A line item under its order. It carries its order's status, so the status filter keeps an order's lines. */
export interface OrderTableLine {
  readonly kind: "line";
  readonly id: string;
  readonly reference: string;
  readonly name: string;
  readonly status: OrderStatus;
  readonly placedAt: number | null;
  readonly quantity: number;
  readonly amount: number;
}

/** A row of the table. */
export type OrderTableRow = OrderTableOrder | OrderTableLine;

/** The orders as table rows, each with its line items. */
export function orderTableRows(orders: readonly OrderRow[]): readonly OrderTableOrder[] {
  return orders.map((order): OrderTableOrder => ({
    kind: "order",
    id: order.id,
    reference: order.id,
    name: order.customer,
    status: order.status,
    placedAt: order.placedAt,
    quantity: order.itemCount,
    amount: order.total,
    order,
    lines: order.lineItems.map((item, index): OrderTableLine => ({
      kind: "line",
      id: `${order.id}-L${String(index + 1)}`,
      reference: item.sku,
      name: item.product,
      status: order.status,
      placedAt: null,
      quantity: item.quantity,
      amount: item.lineTotal,
    })),
  }));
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
  const cancelled = row.order.status === "cancelled";
  return row.order.fulfilment.map((step): StripTile => {
    if (step.at !== null) {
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
  { accessorKey: "reference", header: "Order" },
  { accessorKey: "name", header: "Customer or item", size: 260 },
  {
    accessorKey: "status",
    header: "Status",
    // A line item shares its order's status for the filter, but shows none of its own.
    cell: ({ row }): React.ReactNode =>
      row.original.kind === "line" ? null : (
        <StatusCell row={row.original} value={row.original.status} config={{ options: ORDER_STATUSES }} />
      ),
  },
  {
    id: "fulfilment",
    header: "Fulfilment",
    accessorFn: (row): number => (row.kind === "order" ? row.order.stepsDone : 0),
    cell: analyticsCell(cellRenderer<OrderTableRow, "strip">("strip", { tiles: fulfilmentTiles })),
  },
  {
    accessorKey: "placedAt",
    header: "Placed",
    cell: analyticsCell(cellRenderer<OrderTableRow, "date">("date", { style: "dateTime" })),
  },
  {
    accessorKey: "quantity",
    header: "Items",
    meta: { align: "end" },
    cell: analyticsCell(cellRenderer<OrderTableRow, "number">("number", {})),
  },
  {
    accessorKey: "amount",
    header: "Total",
    meta: { align: "end" },
    cell: analyticsCell(cellRenderer<OrderTableRow, "currency">("currency", { currency: SAMPLE_CURRENCY })),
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

/**
 * The table's features: the records preset with the order actions, the line items under each order, the status
 * presets over the filter builder, and the packing list, saved to `exportSink` when one is given.
 */
function featuresFor(
  store: ScenarioStore<readonly OrderRow[]>,
  exportSink: ExampleExportProps["exportSink"],
): readonly DataTableFeature[] {
  const rowPort: GridCommandPort<GridRowActionCommand> = {
    execute: (command): Promise<GridCommandResult> => {
      const outcome = executeOrderAction(store.get(), command);
      store.set(outcome.orders);
      return Promise.resolve(outcome.result);
    },
  };
  const bulkPort: GridCommandPort<GridBulkActionCommand> = {
    execute: (command): Promise<GridCommandResult> => {
      const outcome = executeOrderBulk(store.get(), command);
      store.set(outcome.orders);
      return Promise.resolve(outcome.result);
    },
  };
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
    filterBuilder({ columns: { status: { kind: "enum", options: ORDER_STATUSES }, name: { kind: "text", label: "Customer" } } }),
    quickFilters({ presets: ORDER_PRESETS, labels: { presets: "Order status" } }),
    // TODO(#51 follow-up): with an order open to its line items, the export fails: exporting() finds row ids among the
    // core model's top-level rows only (`getCoreRowModel().rows`, not `flatRows`), so each open line reads "undefined".
    exportingTo(exportSink, { title: "Packing list", formats: ["pdf"] }),
  ];
}

/** Extra scenario E2: orders with their line items and fulfilment, moved on one at a time or in bulk. */
export function DataTableExtraE02Example({ exportSink }: ExampleExportProps = {}): React.JSX.Element {
  const [store] = React.useState((): ScenarioStore<readonly OrderRow[]> =>
    createScenarioStore<readonly OrderRow[]>(orderManagementDataset.rows().toArray()),
  );
  const [features] = React.useState((): readonly DataTableFeature[] => featuresFor(store, exportSink));
  const orders = useScenarioStore(store);
  const rows = React.useMemo((): readonly OrderTableRow[] => orderTableRows(orders), [orders]);
  return (
    <ExtraScenario kpis={orderManagementDataset.kpis(orders)} kpiLabel="Key figures of the orders">
      <DataTable
        data={rows}
        columns={COLUMNS}
        getRowId={(row): string => row.id}
        getSubRows={linesOf}
        aria-label="Orders"
        features={features}
      />
    </ExtraScenario>
  );
}
