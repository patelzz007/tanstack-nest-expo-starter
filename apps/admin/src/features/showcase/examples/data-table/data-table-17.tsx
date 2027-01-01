import { type StoreWeeklySalesRow, StoreWeeklySalesRowSchema } from "@repo/contracts/showcase";
import { itemAt } from "@repo/ui-kit-logic";
import {
  columnPinning,
  DataTable,
  virtualization,
  type DataTableColumnDef,
  type GridState,
} from "@repo/ui/components/data-table";
import type * as React from "react";

import { useShowcaseDatasetSource } from "@/features/showcase/application/showcase-dataset-source";

import { DataTableFrame } from "./data-table-frame";
import { NUMERIC_META } from "./data-table-sample";

/** One store's sales for a year, week by week: the API's `store-weekly-sales` dataset, 40 stores by 52 weeks. */
type StoreSales = StoreWeeklySalesRow;

/** The API's dataset of the forty stores. */
const STORES_DATASET = "store-weekly-sales";
const STORE_COUNT = 40;
const WEEK_COUNT = 52;

/** A store's stable id. */
export function getStoreId(row: StoreSales): string {
  return row.id;
}

const sales = new Intl.NumberFormat("en-MY");

/** The store, then one column per week: 53 columns, too many to mount at once. */
export const STORE_SALES_COLUMNS: readonly DataTableColumnDef<StoreSales>[] = [
  { accessorKey: "store", header: "Store", size: 140, enableHiding: false },
  ...Array.from({ length: WEEK_COUNT }, (_week, week): DataTableColumnDef<StoreSales> => ({
    id: `week-${String(week + 1)}`,
    header: `W${String(week + 1)}`,
    accessorFn: (row: StoreSales): number => itemAt(row.weeks, week, 0),
    cell: ({ getValue }): string => sales.format(Number(getValue())),
    size: 96,
    meta: { ...NUMERIC_META, label: `Week ${String(week + 1)}` },
  })),
];

const MAX_BODY_HEIGHT = 420;

/** Rows and columns both windowed; the store column pinned, so it stays while the weeks scroll past. */
const FEATURES = [columnPinning(), virtualization({ rows: true, columns: true })];

/** Compact rows, the store pinned to the start, and every store in one read (the table has no pager). */
const INITIAL_STATE: Partial<GridState> = {
  density: "compact",
  columnPinning: { start: ["store"], end: [] },
  pagination: { kind: "offset", pageIndex: 0, pageSize: STORE_COUNT },
};

/** Rows and columns are both drawn only while in view: 53 columns by 40 rows, with a few dozen cells in the page. */
export function DataTable17Example(): React.JSX.Element {
  const source = useShowcaseDatasetSource(STORES_DATASET, StoreWeeklySalesRowSchema);
  return (
    <DataTableFrame title="Weekly sales by store" description="A year of weeks for 40 stores; only the cells in view are drawn.">
      <DataTable
        source={source}
        columns={STORE_SALES_COLUMNS}
        getRowId={getStoreId}
        aria-label="Weekly sales by store"
        features={FEATURES}
        maxHeight={MAX_BODY_HEIGHT}
        initialState={INITIAL_STATE}
      />
    </DataTableFrame>
  );
}
