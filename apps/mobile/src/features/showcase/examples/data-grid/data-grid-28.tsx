import { MobileLogRowSchema } from "@repo/contracts/showcase/mobile";
import { DataGrid, DataGridContainer, DataGridTable } from "@repo/ui-native/components/data-grid";
import { dataGridFeatures, type DataGridFeatures, type DataGridTableLayout } from "@repo/ui-native/lib/data-grid";
import { useDataGridSource } from "@repo/ui-native/lib/data-grid-source";
import { useTable, type ColumnDef, type SortingState } from "@tanstack/react-table";
import * as React from "react";
import { Text } from "react-native";

import { useShowcaseDatasetSource } from "../../application/showcase-datasets";
import { FEED_DATASET, formatUsd, logRowId, type LogRow } from "./data-grid-sample-records";

const WIDTH = { index: 64, name: 160, email: 230, balance: 120 } satisfies Record<string, number>;
const PAGE_SIZE = 15;
const HEIGHT = 420;
/** The feed in the server's order. */
const NO_SORTING: SortingState = [];
const FIRST_PAGE = { pageIndex: 0, pageSize: PAGE_SIZE };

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

// A feed: the API's next page (by the cursor its last page gave) is fetched and appended as the reader reaches the
// end, until the server says there is no more.
export function DataGrid28Example(): React.JSX.Element {
  const source = useShowcaseDatasetSource(FEED_DATASET, MobileLogRowSchema);
  const [cursor, setCursor] = React.useState<string | null>(null);
  const page = useDataGridSource(source, { sorting: NO_SORTING, pagination: FIRST_PAGE, cursor });
  const { nextCursor } = page;
  // The grid only asks while `hasMore`, so there is always a next cursor to fetch from.
  const fetchMore = React.useCallback((): void => {
    setCursor(nextCursor);
  }, [nextCursor]);
  const table = useTable({
    features: dataGridFeatures,
    columns: COLUMNS,
    data: page.rows,
    getRowId: logRowId,
    manualSorting: true,
    manualFiltering: true,
    manualPagination: true,
  });
  return (
    <DataGrid
      table={table}
      recordCount={page.total ?? page.rows.length}
      isLoading={page.status === "loading"}
      tableLayout={LAYOUT}
    >
      <DataGridContainer>
        <DataGridTable
          virtualized
          height={HEIGHT}
          onFetchMore={fetchMore}
          isFetchingMore={page.status === "refreshing"}
          hasMore={nextCursor !== null}
          testID="feed"
        />
      </DataGridContainer>
    </DataGrid>
  );
}
