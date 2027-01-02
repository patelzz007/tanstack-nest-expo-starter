import { MobileLogRowSchema } from "@repo/contracts/showcase/mobile";
import { DataGrid, DataGridContainer, DataGridTable } from "@repo/ui-native/components/data-grid";
import type { DataGridFeatures, DataGridTableLayout } from "@repo/ui-native/lib/data-grid";
import type { ColumnDef } from "@tanstack/react-table";
import * as React from "react";
import { Text } from "react-native";

import { useShowcaseDatasetSource } from "../../application/showcase-datasets";
import { useServerGrid } from "./data-grid-sample";
import { formatUsd, LOG_ROWS_DATASET, logRowId, type LogRow } from "./data-grid-sample-records";

const WIDTH = { index: 64, name: 160, email: 230, balance: 120 } satisfies Record<string, number>;

const COLUMNS: ColumnDef<DataGridFeatures, LogRow>[] = [
  { accessorKey: "index", header: "#", size: WIDTH.index, meta: { align: "end" } },
  { accessorKey: "name", header: "Name", size: WIDTH.name },
  { accessorKey: "email", header: "Email", size: WIDTH.email },
  {
    accessorKey: "balance",
    header: "Balance",
    cell: ({ row }) => (
      <Text className="text-label font-sans text-foreground tabular-nums">{formatUsd(row.original.balance)}</Text>
    ),
    size: WIDTH.balance,
    meta: { align: "end" },
  },
];

const LAYOUT: DataGridTableLayout = { headerSticky: true, headerBackground: true, dense: true };
/** The list's window, in points. */
const HEIGHT = 480;
/** Every row in one page: two hundred, well inside the server's largest page. */
const PAGE_SIZE = 200;

// Two hundred rows in one page from the API, drawn only as they scroll into a 480-point window under a sticky header;
// no pager.
export function DataGrid27Example(): React.JSX.Element {
  const source = useShowcaseDatasetSource(LOG_ROWS_DATASET, MobileLogRowSchema);
  const grid = useServerGrid({ source, columns: COLUMNS, getRowId: logRowId, pageSize: PAGE_SIZE });
  return (
    <DataGrid table={grid.table} recordCount={grid.recordCount} isLoading={grid.isLoading} tableLayout={LAYOUT}>
      <DataGridContainer>
        <DataGridTable virtualized height={HEIGHT} />
      </DataGridContainer>
    </DataGrid>
  );
}
