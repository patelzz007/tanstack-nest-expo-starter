import { MobileOrderRowSchema } from "@repo/contracts/showcase/mobile";
import { Badge } from "@repo/ui-native/components/badge";
import { DataGrid, DataGridContainer, DataGridTable } from "@repo/ui-native/components/data-grid";
import { DataGridColumnHeader, DataGridPagination, DataGridRowExpand } from "@repo/ui-native/components/data-grid-parts";
import { dataGridFeatures, type DataGridFeatures } from "@repo/ui-native/lib/data-grid";
import { useTable, type ColumnDef } from "@tanstack/react-table";
import * as React from "react";
import { Text, View } from "react-native";

import { useShowcaseDatasetSource } from "../../application/showcase-datasets";
import { useServerGrid } from "./data-grid-sample";
import { formatUsd, ORDERS_DATASET, type Order, type OrderItem, type OrderStatus } from "./data-grid-sample-records";

const STATUS_TONES: Readonly<Record<OrderStatus, "success" | "info" | "warning" | "neutral">> = {
  Paid: "success",
  Shipped: "info",
  Pending: "warning",
  Refunded: "neutral",
};
const ORDERS_PAGE_SIZE = 5;
const WIDTH = {
  expand: 44,
  number: 100,
  customer: 160,
  items: 80,
  total: 110,
  status: 110,
  product: 170,
  category: 120,
  price: 90,
  quantity: 64,
} satisfies Record<string, number>;

const ITEM_COLUMNS: ColumnDef<DataGridFeatures, OrderItem>[] = [
  {
    accessorKey: "product",
    header: "Product",
    size: WIDTH.product,
  },
  {
    accessorKey: "category",
    header: "Category",
    size: WIDTH.category,
  },
  {
    accessorKey: "price",
    header: "Price",
    cell: ({ row }) => <Text className="text-label font-sans text-foreground tabular-nums">{formatUsd(row.original.price)}</Text>,
    size: WIDTH.price,
    meta: { align: "end" },
  },
  {
    accessorKey: "quantity",
    header: "Qty",
    size: WIDTH.quantity,
    meta: { align: "end" },
  },
];

/** An order's id, which the grid tracks rows by. */
function orderId(order: Order): string {
  return order.id;
}

/** A line item's id. */
function itemId(item: OrderItem): string {
  return item.id;
}

/**
 * An order's line items, in the order the server keeps them: a handful that came with the order, so a grid of their
 * own with no sort and no pager (the phone sorts no row).
 */
function ItemsGrid({ order }: { readonly order: Order }): React.JSX.Element {
  const table = useTable({
    features: dataGridFeatures,
    columns: ITEM_COLUMNS,
    data: order.items,
    getRowId: itemId,
    enableSorting: false,
    manualSorting: true,
    manualFiltering: true,
    manualPagination: true,
  });
  return (
    <DataGrid table={table} recordCount={order.items.length} tableLayout={{ dense: true }}>
      <View className="gap-2 p-3">
        <DataGridContainer>
          <DataGridTable />
        </DataGridContainer>
      </View>
    </DataGrid>
  );
}

const COLUMNS: ColumnDef<DataGridFeatures, Order>[] = [
  {
    id: "expand",
    header: "",
    cell: ({ row }) => <DataGridRowExpand row={row} />,
    size: WIDTH.expand,
    enableSorting: false,
    meta: { expandedContent: (order: Order): React.JSX.Element => <ItemsGrid order={order} /> },
  },
  { accessorKey: "number", header: ({ column }) => <DataGridColumnHeader column={column} title="Order" />, size: WIDTH.number },
  {
    accessorKey: "customer",
    header: ({ column }) => <DataGridColumnHeader column={column} title="Customer" />,
    size: WIDTH.customer,
  },
  {
    id: "items",
    accessorFn: (order: Order): number => order.items.length,
    header: "Items",
    // A count of what came with the row, not a field the server sorts by.
    enableSorting: false,
    size: WIDTH.items,
    meta: { align: "end" },
  },
  {
    accessorKey: "total",
    header: ({ column }) => <DataGridColumnHeader column={column} title="Total" />,
    cell: ({ row }) => (
      <Text className="text-label font-sans-medium text-foreground tabular-nums">{formatUsd(row.original.total)}</Text>
    ),
    size: WIDTH.total,
    meta: { align: "end" },
  },
  {
    accessorKey: "status",
    header: ({ column }) => <DataGridColumnHeader column={column} title="Status" />,
    cell: ({ row }) => <Badge label={row.original.status} tone={STATUS_TONES[row.original.status]} variant="light" size="sm" />,
    size: WIDTH.status,
  },
];

const OPTIONS = { getRowCanExpand: (): boolean => true };

// Orders from the API (sorted and paged there), each opening into a grid of the line items that came with it.
export function DataGrid9Example(): React.JSX.Element {
  const source = useShowcaseDatasetSource(ORDERS_DATASET, MobileOrderRowSchema);
  const grid = useServerGrid({ source, columns: COLUMNS, getRowId: orderId, pageSize: ORDERS_PAGE_SIZE, options: OPTIONS });
  return (
    <DataGrid table={grid.table} recordCount={grid.recordCount} isLoading={grid.isLoading}>
      <View className="w-full gap-2.5">
        <DataGridContainer>
          <DataGridTable />
        </DataGridContainer>
        <DataGridPagination />
      </View>
    </DataGrid>
  );
}
