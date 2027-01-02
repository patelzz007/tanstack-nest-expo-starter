// What the DataGrid examples share: the sample people's cells (a person with an avatar and a presence dot, an email,
// a flag and a country, a balance, a status badge), a hook that builds a grid over a dataset of the API (which sorts,
// filters, searches and pages the rows, #51: the phone computes no row), and a grid in its frame with a pager below
// (most of the basic examples are only a column set and a layout).

import type { GridFilterGroup } from "@repo/contracts";
import { MobilePersonRowSchema } from "@repo/contracts/showcase/mobile";
import type { GridQueryPort } from "@repo/ui-kit-logic";
import { Avatar } from "@repo/ui-native/components/avatar";
import { Badge } from "@repo/ui-native/components/badge";
import { DataGrid, DataGridContainer, DataGridTable, type DataGridTableProps } from "@repo/ui-native/components/data-grid";
import { DataGridPagination } from "@repo/ui-native/components/data-grid-parts";
import {
  dataGridFeatures,
  type DataGridFeatures,
  type DataGridTableInstance,
  type DataGridTableLayout,
} from "@repo/ui-native/lib/data-grid";
import { useDataGridSource } from "@repo/ui-native/lib/data-grid-source";
import type { GridSourceResult } from "@repo/ui-native/lib/grid-source";
import {
  useTable,
  type CellContext,
  type ColumnDef,
  type PaginationState,
  type RowData,
  type SortingState,
  type TableOptions,
  type Updater,
} from "@tanstack/react-table";
import * as React from "react";
import { Text, View } from "react-native";

import { useShowcaseDatasetSource } from "../../application/showcase-datasets";
import {
  DATA_GRID_SAMPLE_AVAILABILITY_CLASS_NAMES,
  DATA_GRID_SAMPLE_FLAGS,
  DATA_GRID_SAMPLE_PAGE_SIZE,
  DATA_GRID_SAMPLE_PEOPLE_DATASET,
  formatDataGridSampleBalance,
  getDataGridSamplePersonId,
  type DataGridSamplePerson,
} from "./data-grid-sample-people";
import { formatUsd, type Employee, type EmployeeStatus } from "./data-grid-sample-records";

export const COLUMN_WIDTH = {
  person: 200,
  name: 150,
  email: 190,
  location: 170,
  balance: 120,
  status: 110,
  short: 130,
} satisfies Record<string, number>;

/** The name column every basic example sorts by, newest first as on the web. */
export const INITIAL_SORTING: SortingState = [{ id: "name", desc: true }];

/** What a grid over a dataset is made of: where its rows come from, its columns, and how it starts. */
export interface ServerGridOptions<TRow extends RowData> {
  readonly source: GridQueryPort<TRow>;
  readonly columns: ColumnDef<DataGridFeatures, TRow>[];
  readonly getRowId: (row: TRow) => string;
  /** Rows a page. Default the sample's five. */
  readonly pageSize?: number | undefined;
  /** The sort it starts with. Default none (the server's order). */
  readonly sorting?: SortingState | undefined;
  /** What the reader searched for: the server searches its searchable fields. */
  readonly search?: string | undefined;
  /** The caller's filter, as the wire's filter tree. */
  readonly filter?: GridFilterGroup | null | undefined;
  /** More of TanStack's options (selection, pinning, expanding); its `state` joins the grid's own. */
  readonly options?: Partial<TableOptions<DataGridFeatures, TRow>> | undefined;
}

/** A grid over a dataset: the table for `DataGrid`, the server's count for its pager, and the read itself. */
export interface ServerGrid<TRow extends RowData> {
  readonly table: DataGridTableInstance<TRow>;
  /** Every matching row, as the server counts them (the page's rows when it does not). */
  readonly recordCount: number;
  /** The first page is on its way: the grid draws its skeleton rows. */
  readonly isLoading: boolean;
  readonly page: GridSourceResult<TRow>;
  /** The sort and the page the query asks for. */
  readonly sorting: SortingState;
  readonly pagination: PaginationState;
}

/** No sort: the rows come in the server's order. */
const NO_SORTING: SortingState = [];

/**
 * A table whose rows are one page of a dataset: its sort and page (and the caller's search and filter) are the query
 * the API answers, so TanStack's own sorting, filtering and paging are off (`manual…`). A new sort, search or filter
 * goes back to the first page.
 */
export function useServerGrid<TRow extends RowData>({
  source,
  columns,
  getRowId,
  pageSize = DATA_GRID_SAMPLE_PAGE_SIZE,
  sorting: initialSorting = NO_SORTING,
  search = "",
  filter = null,
  options,
}: ServerGridOptions<TRow>): ServerGrid<TRow> {
  const [pagination, setPagination] = React.useState<PaginationState>({ pageIndex: 0, pageSize });
  const [sorting, setSorting] = React.useState<SortingState>(initialSorting);
  // A new search or filter is a new set of rows: back to its first page (adjusted while rendering, as state from props).
  const matchKey = JSON.stringify([search, filter]);
  const [seenMatch, setSeenMatch] = React.useState(matchKey);
  if (seenMatch !== matchKey) {
    setSeenMatch(matchKey);
    setPagination((current: PaginationState): PaginationState => ({ ...current, pageIndex: 0 }));
  }
  const changeSorting = React.useCallback((updater: Updater<SortingState>): void => {
    setSorting(updater);
    setPagination((current: PaginationState): PaginationState => ({ ...current, pageIndex: 0 }));
  }, []);
  const page = useDataGridSource(source, { sorting, pagination, globalFilter: search, filter });
  const recordCount = page.total ?? page.rows.length;
  const table = useTable({
    features: dataGridFeatures,
    columns,
    data: page.rows,
    getRowId,
    manualSorting: true,
    manualFiltering: true,
    manualPagination: true,
    rowCount: recordCount,
    onPaginationChange: setPagination,
    onSortingChange: changeSorting,
    ...options,
    state: { pagination, sorting, ...options?.state },
  });
  return { table, recordCount, isLoading: page.status === "loading", page, sorting, pagination };
}

export interface PeopleTableOptions {
  readonly columns: PersonColumns;
  readonly pageSize?: number | undefined;
  readonly sorting?: SortingState | undefined;
  readonly options?: Partial<TableOptions<DataGridFeatures, DataGridSamplePerson>> | undefined;
}

/** A grid over the sample people (`mobile-people`), paged and sorted by the API. */
export function usePeopleTable({
  columns,
  pageSize,
  sorting = INITIAL_SORTING,
  options,
}: PeopleTableOptions): ServerGrid<DataGridSamplePerson> {
  const source = useShowcaseDatasetSource(DATA_GRID_SAMPLE_PEOPLE_DATASET, MobilePersonRowSchema);
  return useServerGrid({ source, columns, getRowId: getDataGridSamplePersonId, pageSize, sorting, options });
}

export interface PeopleGridProps extends PeopleTableOptions {
  readonly layout?: DataGridTableLayout | undefined;
  readonly tableProps?: DataGridTableProps | undefined;
  /** The grid's frame (a rounded border). Default `true`. */
  readonly border?: boolean | undefined;
}

/** The basic examples' grid: the people in a frame, with the pager below. */
export function PeopleGrid({ layout, tableProps, border, ...table }: PeopleGridProps): React.JSX.Element {
  const grid = usePeopleTable(table);
  return (
    <DataGrid table={grid.table} recordCount={grid.recordCount} isLoading={grid.isLoading} tableLayout={layout}>
      <View className="w-full gap-2.5">
        <DataGridContainer border={border}>
          <DataGridTable {...tableProps} />
        </DataGridContainer>
        <DataGridPagination />
      </View>
    </DataGrid>
  );
}

export type PersonCellProps = CellContext<DataGridFeatures, DataGridSamplePerson>;
export type PersonColumns = ColumnDef<DataGridFeatures, DataGridSamplePerson>[];

/** A person: their avatar with a presence dot, their name, and (with `withEmail`) their email under it. */
export function PersonSummary({
  person,
  withEmail = false,
}: {
  readonly person: DataGridSamplePerson;
  readonly withEmail?: boolean;
}): React.JSX.Element {
  return (
    <View className="flex-row items-center gap-2.5">
      <View>
        <Avatar name={person.name} imageUrl={person.avatar} size="sm" />
        <View
          className={`absolute -right-0.5 -bottom-0.5 size-2.5 rounded-full border-2 border-background ${DATA_GRID_SAMPLE_AVAILABILITY_CLASS_NAMES[person.availability]}`}
        />
      </View>
      <View className="min-w-0 flex-1">
        <Text numberOfLines={1} className="text-label font-sans-medium text-foreground">
          {person.name}
        </Text>
        {withEmail ? (
          <Text numberOfLines={1} className="text-caption font-sans text-muted-foreground">
            {person.email}
          </Text>
        ) : null}
      </View>
    </View>
  );
}

export function PersonCell({ row }: PersonCellProps): React.JSX.Element {
  return <PersonSummary person={row.original} withEmail />;
}

export function NameCell({ row }: PersonCellProps): React.JSX.Element {
  return (
    <Text numberOfLines={1} className="text-label font-sans-medium text-foreground">
      {row.original.name}
    </Text>
  );
}

export function EmailCell({ row }: PersonCellProps): React.JSX.Element {
  return (
    <Text numberOfLines={1} className="text-label font-sans text-muted-foreground">
      {row.original.email}
    </Text>
  );
}

export function LocationCell({ row }: PersonCellProps): React.JSX.Element {
  return (
    <View className="flex-row items-center gap-1.5">
      <Text accessibilityLabel={row.original.location}>{DATA_GRID_SAMPLE_FLAGS[row.original.flag]}</Text>
      <Text numberOfLines={1} className="text-label font-sans text-foreground">
        {row.original.location}
      </Text>
    </View>
  );
}

export function BalanceCell({ row }: PersonCellProps): React.JSX.Element {
  return (
    <Text className="text-label font-sans-medium text-foreground tabular-nums">
      {formatDataGridSampleBalance(row.original.balance)}
    </Text>
  );
}

export function StatusCell({ row }: PersonCellProps): React.JSX.Element {
  return row.original.status === "active" ? (
    <Badge label="Active" tone="success" variant="light" size="sm" />
  ) : (
    <Badge label="Inactive" tone="neutral" variant="light" size="sm" />
  );
}

// ── Employees ──────────────────────────────────────────────────────────────

export type EmployeeCellProps = CellContext<DataGridFeatures, Employee>;
export type EmployeeColumns = ColumnDef<DataGridFeatures, Employee>[];

const EMPLOYEE_TONES: Readonly<Record<EmployeeStatus, "success" | "neutral" | "warning" | "destructive">> = {
  Active: "success",
  Inactive: "neutral",
  Pending: "warning",
  Blocked: "destructive",
};

export function EmployeeStatusBadge({ status }: { readonly status: EmployeeStatus }): React.JSX.Element {
  return <Badge label={status} tone={EMPLOYEE_TONES[status]} variant="outline" size="sm" />;
}

export function EmployeeCell({ row }: EmployeeCellProps): React.JSX.Element {
  return (
    <View className="flex-row items-center gap-2.5">
      <Avatar name={row.original.name} imageUrl={null} size="sm" />
      <View className="min-w-0 flex-1">
        <Text numberOfLines={1} className="text-label font-sans-medium text-foreground">
          {row.original.name}
        </Text>
        <Text numberOfLines={1} className="text-caption font-sans text-muted-foreground">
          {row.original.role}
        </Text>
      </View>
    </View>
  );
}

export function EmployeeStatusCell({ row }: EmployeeCellProps): React.JSX.Element {
  return <EmployeeStatusBadge status={row.original.status} />;
}

export function EmployeeBalanceCell({ row }: EmployeeCellProps): React.JSX.Element {
  return <Text className="text-label font-sans-medium text-foreground tabular-nums">{formatUsd(row.original.balance)}</Text>;
}
