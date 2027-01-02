// The two CRUD examples' shared admin list: a search, a status filter that counts each status, row checkboxes and a
// row menu (copy the email, block or unblock, remove), over the API's twelve employees (`mobile-employees-crud`, their
// own copy): the server searches, filters, sorts, pages and counts them; a block is a change sent to it, and a removal
// its remove command.

import type { GridFacets, GridFilterGroup } from "@repo/contracts";
import { MobileEmployeeRowSchema } from "@repo/contracts/showcase/mobile";
import type { GridFacetPort } from "@repo/ui-kit-logic";
import { Badge } from "@repo/ui-native/components/badge";
import { DataGrid, DataGridTable } from "@repo/ui-native/components/data-grid";
import {
  DataGridColumnHeader,
  DataGridPagination,
  DataGridRowSelect,
  DataGridRowSelectAll,
} from "@repo/ui-native/components/data-grid-parts";
import { DropdownMenu, type DropdownMenuItemData } from "@repo/ui-native/components/dropdown-menu";
import { Icon } from "@repo/ui-native/components/icon";
import { Input } from "@repo/ui-native/components/input";
import type { DataGridTableLayout } from "@repo/ui-native/lib/data-grid";
import type { RowSelectionState } from "@tanstack/react-table";
import * as Clipboard from "expo-clipboard";
import MoreHorizontalIcon from "lucide-react-native/icons/ellipsis";
import FunnelIcon from "lucide-react-native/icons/funnel";
import SearchIcon from "lucide-react-native/icons/search";
import * as React from "react";
import { Text, View } from "react-native";

import { useShowcaseWrite } from "../../application/showcase-datasets";
import { changeShowcaseRows, useShowcaseTable } from "../showcase-table-source";
import { EmployeeBalanceCell, EmployeeCell, EmployeeStatusCell, useServerGrid, type EmployeeColumns } from "./data-grid-sample";
import {
  EMPLOYEE_STATUSES,
  EMPLOYEES_CRUD_DATASET,
  employeeId,
  type Employee,
  type EmployeeStatus,
} from "./data-grid-sample-records";

const WIDTH = { select: 48, person: 200, status: 110, balance: 120, actions: 56 } satisfies Record<string, number>;
const PAGE_SIZE = 5;

/** The employees with one of `statuses`, or every employee for none: the filter the server is sent. */
export function statusesFilter(statuses: readonly EmployeeStatus[]): GridFilterGroup | null {
  return statuses.length === 0
    ? null
    : {
        kind: "group",
        combinator: "and",
        children: [{ kind: "condition", field: "status", operator: "in", values: [...statuses] }],
      };
}

/** How many matching people hold each status, as the server counted them (none it did not count). */
export function countStatuses(facets: GridFacets | null): Readonly<Record<EmployeeStatus, number>> {
  const counted = new Map(
    (facets?.facets.find((facet): boolean => facet.field === "status")?.values ?? []).map((entry): [string, number] => [
      String(entry.value),
      entry.count,
    ]),
  );
  return {
    Active: counted.get("Active") ?? 0,
    Inactive: counted.get("Inactive") ?? 0,
    Pending: counted.get("Pending") ?? 0,
    Blocked: counted.get("Blocked") ?? 0,
  };
}

/** The status counts, and how to read them again (after a change). */
interface StatusCounts {
  readonly counts: GridFacets | null;
  readonly refresh: () => void;
}

/** The status counts among the people the search matches (the status filter aside), read again as the search moves. */
function useStatusCounts(facets: GridFacetPort, search: string): StatusCounts {
  const [counts, setCounts] = React.useState<GridFacets | null>(null);
  const read = React.useCallback(
    (signal: AbortSignal): void => {
      facets.facets({ match: { filter: null, search }, fields: ["status"] }, { signal }).then(
        (result): void => {
          if (result.ok && !signal.aborted) {
            setCounts(result.value);
          }
        },
        // Counts that could not be read leave the last ones on the menu.
        (): void => undefined,
      );
    },
    [facets, search],
  );
  React.useEffect((): (() => void) => {
    const controller = new AbortController();
    read(controller.signal);
    return (): void => {
      controller.abort();
    };
  }, [read]);
  const refresh = React.useCallback((): void => {
    read(new AbortController().signal);
  }, [read]);
  return { counts, refresh };
}

type RowAction = "copy" | "block" | "remove";

interface RowMenuProps {
  readonly employee: Employee;
  readonly onAction: (employee: Employee, action: RowAction) => void;
}

function RowMenu({ employee, onAction }: RowMenuProps): React.JSX.Element {
  const items = React.useMemo(
    (): readonly DropdownMenuItemData<RowAction>[] => [
      { value: "copy", label: "Copy email" },
      { value: "block", label: employee.status === "Blocked" ? "Unblock" : "Block" },
      { value: "remove", label: "Remove", variant: "destructive" },
    ],
    [employee.status],
  );
  const select = React.useCallback(
    (action: RowAction): void => {
      onAction(employee, action);
    },
    [employee, onAction],
  );
  return (
    <DropdownMenu
      label={`Actions for ${employee.name}`}
      items={items}
      onSelect={select}
      icon={MoreHorizontalIcon}
      size="sm"
      variant="ghost"
      hideChevron
    />
  );
}

export interface CrudGridProps {
  readonly layout?: DataGridTableLayout | undefined;
  /** Draws the grid's chrome: the toolbar (search and filter) and the grid with its pager. */
  readonly frame: (parts: {
    readonly toolbar: React.ReactNode;
    readonly grid: React.ReactNode;
    readonly pager: React.ReactNode;
    readonly count: string;
  }) => React.JSX.Element;
}

/** The grid's columns; the row menu's actions go to `act`. */
function employeeColumns(act: RowMenuProps["onAction"]): EmployeeColumns {
  return [
    {
      id: "select",
      header: () => <DataGridRowSelectAll />,
      cell: ({ row }) => <DataGridRowSelect row={row} />,
      size: WIDTH.select,
      enableSorting: false,
    },
    {
      accessorKey: "name",
      header: ({ column }) => <DataGridColumnHeader column={column} />,
      cell: EmployeeCell,
      size: WIDTH.person,
      meta: { headerTitle: "Member" },
    },
    {
      accessorKey: "status",
      header: ({ column }) => <DataGridColumnHeader column={column} />,
      cell: EmployeeStatusCell,
      size: WIDTH.status,
      meta: { headerTitle: "Status" },
    },
    {
      accessorKey: "balance",
      header: ({ column }) => <DataGridColumnHeader column={column} />,
      cell: EmployeeBalanceCell,
      size: WIDTH.balance,
      meta: { headerTitle: "Balance", align: "end" },
    },
    {
      id: "actions",
      header: "",
      cell: ({ row }) => <RowMenu employee={row.original} onAction={act} />,
      size: WIDTH.actions,
      enableSorting: false,
    },
  ];
}

/** The admin list: its own rows, search, status filter, selection and row actions; `frame` lays them out. */
export function CrudGrid({ layout, frame }: CrudGridProps): React.JSX.Element {
  const { source, facets, commands } = useShowcaseTable(EMPLOYEES_CRUD_DATASET, MobileEmployeeRowSchema);
  const write = useShowcaseWrite();
  const [search, setSearch] = React.useState("");
  const [statuses, setStatuses] = React.useState<readonly EmployeeStatus[]>([]);
  const [rowSelection, setRowSelection] = React.useState<RowSelectionState>({});
  const [notice, setNotice] = React.useState("");
  const statusCounts = useStatusCounts(facets, search.trim());
  const counts = countStatuses(statusCounts.counts);
  const { refresh } = statusCounts;

  const act = React.useCallback(
    (employee: Employee, action: RowAction): void => {
      if (action === "copy") {
        Clipboard.setStringAsync(employee.email)
          .then((): void => {
            setNotice(`Copied ${employee.email}`);
          })
          // A clipboard that refuses the copy leaves nothing to undo: the notice simply does not change.
          .catch((): void => undefined);
        return;
      }
      if (action === "remove") {
        void write([{ kind: "remove", datasetId: EMPLOYEES_CRUD_DATASET, rowId: employee.id, version: null }]).then(
          (result): void => {
            setNotice(
              result.kind === "applied" ? `Removed ${employee.name}` : `${employee.name} was not removed: ${result.reason}`,
            );
            refresh();
          },
        );
        return;
      }
      const status: EmployeeStatus = employee.status === "Blocked" ? "Active" : "Blocked";
      // It never rejects: a change that was not applied is `false`.
      void changeShowcaseRows(commands, [employee.id], { status }).then((applied: boolean): void => {
        setNotice(applied ? `${employee.name} is ${status}` : `${employee.name} could not be changed`);
        // The counts move with the change.
        refresh();
      });
    },
    [commands, refresh, write],
  );

  const columns = React.useMemo((): EmployeeColumns => employeeColumns(act), [act]);
  const options = React.useMemo(
    () => ({ enableRowSelection: true, state: { rowSelection }, onRowSelectionChange: setRowSelection }),
    [rowSelection],
  );
  const grid = useServerGrid({
    source,
    columns,
    getRowId: employeeId,
    pageSize: PAGE_SIZE,
    search: search.trim(),
    filter: statusesFilter(statuses),
    options,
  });

  const filterItems = React.useMemo(
    (): readonly DropdownMenuItemData<EmployeeStatus>[] =>
      EMPLOYEE_STATUSES.map((status: EmployeeStatus): DropdownMenuItemData<EmployeeStatus> => ({
        value: status,
        label: status,
        kind: "checkbox",
        checked: statuses.includes(status),
        trailing: String(counts[status]),
      })),
    [counts, statuses],
  );
  const toggleStatus = React.useCallback((status: EmployeeStatus): void => {
    setStatuses((current) =>
      current.includes(status)
        ? current.filter((candidate: EmployeeStatus): boolean => candidate !== status)
        : [...current, status],
    );
  }, []);
  const selected = Object.values(rowSelection).filter(Boolean).length;

  const toolbar = (
    <View className="gap-2">
      <View className="flex-row items-center gap-2">
        <View className="flex-1">
          <Input
            value={search}
            onChange={setSearch}
            placeholder="Search members"
            accessibilityLabel="Search members"
            leading={<Icon icon={SearchIcon} size="sm" colorClassName="accent-muted-foreground" />}
            size="sm"
          />
        </View>
        <DropdownMenu
          label="Status"
          title="Filter by status"
          items={filterItems}
          onSelect={toggleStatus}
          icon={FunnelIcon}
          size="sm"
          variant="outline"
        />
      </View>
      {statuses.length === 0 && notice === "" ? null : (
        <View className="flex-row flex-wrap items-center gap-1.5">
          {statuses.map((status: EmployeeStatus): React.JSX.Element => (
            <Badge key={status} label={status} variant="light" tone="primary" size="sm" />
          ))}
          {notice === "" ? null : <Text className="text-caption font-sans text-muted-foreground">{notice}</Text>}
        </View>
      )}
    </View>
  );
  return (
    <DataGrid
      table={grid.table}
      recordCount={grid.recordCount}
      isLoading={grid.isLoading}
      tableLayout={layout}
      emptyMessage="No members match."
    >
      {frame({
        toolbar,
        grid: <DataGridTable />,
        pager: <DataGridPagination />,
        count: selected === 0 ? `${String(grid.recordCount)} members` : `${String(selected)} selected`,
      })}
    </DataGrid>
  );
}
