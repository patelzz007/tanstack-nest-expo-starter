import { MobileEmployeeRowSchema } from "@repo/contracts/showcase/mobile";
import { Button } from "@repo/ui-native/components/button";
import { DataGrid, DataGridContainer, DataGridTable } from "@repo/ui-native/components/data-grid";
import { DataGridPagination, DataGridRowPin } from "@repo/ui-native/components/data-grid-parts";
import type { DataGridTableLayout } from "@repo/ui-native/lib/data-grid";
import type { RowPinningState } from "@tanstack/react-table";
import * as React from "react";
import { Text, View } from "react-native";

import { useShowcaseDatasetSource } from "../../application/showcase-datasets";
import { EmployeeBalanceCell, EmployeeCell, EmployeeStatusCell, useServerGrid, type EmployeeColumns } from "./data-grid-sample";
import { EMPLOYEES_12_DATASET, employeeId } from "./data-grid-sample-records";

const WIDTH = { pin: 44, person: 200, status: 110, balance: 120 } satisfies Record<string, number>;
const PAGE_SIZE = 5;
const NO_PINS: RowPinningState = { top: [], bottom: [] };

const COLUMNS: EmployeeColumns = [
  { id: "pin", header: "", cell: ({ row }) => <DataGridRowPin row={row} />, size: WIDTH.pin, enableSorting: false },
  { accessorKey: "name", header: "Employee", cell: EmployeeCell, size: WIDTH.person },
  { accessorKey: "status", header: "Status", cell: EmployeeStatusCell, size: WIDTH.status },
  { accessorKey: "balance", header: "Balance", cell: EmployeeBalanceCell, size: WIDTH.balance, meta: { align: "end" } },
];

const LAYOUT: DataGridTableLayout = { rowsPinnable: true };

// Pin rows above the rest from the pin column, with a count and Unpin all. The API pages the rows, so a pin holds the
// row's id and the row sits above its page whenever that page is on screen (the phone holds no other page's rows).
export function DataGrid29Example(): React.JSX.Element {
  const [rowPinning, setRowPinning] = React.useState<RowPinningState>(NO_PINS);
  const source = useShowcaseDatasetSource(EMPLOYEES_12_DATASET, MobileEmployeeRowSchema);
  const options = React.useMemo(
    () => ({ keepPinnedRows: false, state: { rowPinning }, onRowPinningChange: setRowPinning }),
    [rowPinning],
  );
  const grid = useServerGrid({ source, columns: COLUMNS, getRowId: employeeId, pageSize: PAGE_SIZE, options });
  const pinned = rowPinning.top.length;
  const unpinAll = React.useCallback((): void => {
    setRowPinning(NO_PINS);
  }, []);
  return (
    <DataGrid table={grid.table} recordCount={grid.recordCount} isLoading={grid.isLoading} tableLayout={LAYOUT}>
      <View className="w-full gap-2.5">
        <View className="flex-row items-center justify-between gap-2">
          <Text className="text-caption font-sans text-muted-foreground">
            {pinned === 0 ? "No rows pinned" : `${String(pinned)} pinned`}
          </Text>
          <Button label="Unpin all" variant="ghost" size="xs" onPress={unpinAll} disabled={pinned === 0} />
        </View>
        <DataGridContainer>
          <DataGridTable />
        </DataGridContainer>
        <DataGridPagination />
      </View>
    </DataGrid>
  );
}
