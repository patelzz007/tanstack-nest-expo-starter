import type { GridFilterGroup } from "@repo/contracts";
import { MobileEmployeeRowSchema } from "@repo/contracts/showcase/mobile";
import { DataGrid, DataGridContainer, DataGridTable } from "@repo/ui-native/components/data-grid";
import { DataGridColumnHeader, DataGridPagination } from "@repo/ui-native/components/data-grid-parts";
import { DropdownMenu, type DropdownMenuItemData } from "@repo/ui-native/components/dropdown-menu";
import { Input } from "@repo/ui-native/components/input";
import { dataGridQueryOf } from "@repo/ui-native/lib/data-grid-source";
import * as React from "react";
import { Text, View } from "react-native";

import { useShowcaseDatasetSource } from "../../application/showcase-datasets";
import { EmployeeBalanceCell, EmployeeCell, EmployeeStatusCell, useServerGrid, type EmployeeColumns } from "./data-grid-sample";
import { EMPLOYEE_STATUSES, EMPLOYEES_DATASET, employeeId, type EmployeeStatus } from "./data-grid-sample-records";

const WIDTH = { person: 200, status: 110, balance: 120 } satisfies Record<string, number>;
const PAGE_SIZE = 5;
const ALL = "all";

const COLUMNS: EmployeeColumns = [
  {
    accessorKey: "name",
    header: ({ column }) => <DataGridColumnHeader column={column} />,
    cell: EmployeeCell,
    size: WIDTH.person,
    meta: { headerTitle: "Name" },
  },
  { accessorKey: "status", header: "Status", cell: EmployeeStatusCell, size: WIDTH.status, enableSorting: false },
  {
    accessorKey: "balance",
    header: ({ column }) => <DataGridColumnHeader column={column} />,
    cell: EmployeeBalanceCell,
    size: WIDTH.balance,
    meta: { headerTitle: "Balance", align: "end" },
  },
];

/** The employees with one status, or every employee for none. */
export function statusFilter(status: EmployeeStatus | null): GridFilterGroup | null {
  return status === null
    ? null
    : { kind: "group", combinator: "and", children: [{ kind: "condition", field: "status", operator: "eq", value: status }] };
}

// The server pages, sorts, searches and filters: the grid sends what is asked (shown under it) and shows the page that
// comes back.
export function DataGrid34Example(): React.JSX.Element {
  const [search, setSearch] = React.useState("");
  const [status, setStatus] = React.useState<EmployeeStatus | null>(null);
  const filter = statusFilter(status);
  const source = useShowcaseDatasetSource(EMPLOYEES_DATASET, MobileEmployeeRowSchema);
  const grid = useServerGrid({ source, columns: COLUMNS, getRowId: employeeId, pageSize: PAGE_SIZE, search, filter });
  const { sorting, pagination } = grid;
  const queryText = JSON.stringify(dataGridQueryOf({ sorting, pagination, globalFilter: search, filter }));
  const items = React.useMemo(
    (): readonly DropdownMenuItemData<string>[] => [
      { value: ALL, label: "All statuses", kind: "radio", checked: status === null },
      ...EMPLOYEE_STATUSES.map((option: EmployeeStatus): DropdownMenuItemData<string> => ({
        value: option,
        label: option,
        kind: "radio",
        checked: status === option,
      })),
    ],
    [status],
  );
  const changeStatus = React.useCallback((value: string): void => {
    setStatus(EMPLOYEE_STATUSES.find((option: EmployeeStatus): boolean => option === value) ?? null);
  }, []);
  return (
    <DataGrid
      table={grid.table}
      recordCount={grid.recordCount}
      isLoading={grid.isLoading || grid.page.status === "refreshing"}
      loadingMode="spinner"
      emptyMessage={grid.page.error ?? "No records match."}
    >
      <View className="w-full gap-2.5">
        <View className="flex-row items-center gap-2">
          <View className="flex-1">
            <Input
              value={search}
              onChange={setSearch}
              placeholder="Search the server"
              accessibilityLabel="Search the server"
              size="sm"
            />
          </View>
          <DropdownMenu
            label={status ?? "All"}
            title="Status"
            items={items}
            onSelect={changeStatus}
            size="sm"
            variant="outline"
          />
        </View>
        <DataGridContainer>
          <DataGridTable />
        </DataGridContainer>
        <DataGridPagination />
        <Text numberOfLines={3} className="text-caption font-mono text-muted-foreground">
          {queryText}
        </Text>
      </View>
    </DataGrid>
  );
}
