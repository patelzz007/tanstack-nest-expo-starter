// A DataTable over a fake server (#51, round 2): the rows a test holds are served through `fakeGrid`, so every sort,
// filter, search and page is answered the way the API would answer it. The fake is made once per rows: a re-render
// with the same rows reads the same fake, and new rows (an edit the test made) are a new server answer.
//
// The fake keeps the rows in the order the test gives them when the grid asks for none, as a dataset with a manual
// order reads. A table without a pager asks for one page of as many rows as a page can hold, the way a screen that lists a whole, small set
// does; a table with a pager, infinite loading or its own pagination state asks for what it says.

import { GRID_MAX_PAGE_SIZE } from "@repo/contracts";
import type { GridQueryPort } from "@repo/ui-kit-logic";
import { DataTable, type DataTableFeature, type DataTableProps } from "@repo/ui/components/data-table";
import type { GridState } from "@repo/ui/internal/data-grid";
import type * as React from "react";
import { useMemo, useState } from "react";

import { fakeGrid, type FakeGridOptions } from "./grid-fake";

/** The props of {@link ServedDataTable}: a DataTable's, with the rows its fake server holds. */
export type ServedDataTableProps<TData extends object> = Omit<DataTableProps<TData>, "source"> & {
  /** The rows the fake server holds. */
  readonly rows: readonly TData[];
  /** How the fake server reads them; it keeps their order unless told otherwise. */
  readonly served?: FakeGridOptions;
};

/** The features that page the rows themselves. */
const PAGING_FEATURES: ReadonlySet<string> = new Set(["pagination", "infiniteScroll"]);

/** Where the table's state starts: on one page of every row when nothing else pages them. */
function initialStateOf<TData extends object>(props: ServedDataTableProps<TData>): Partial<GridState> | undefined {
  const paged =
    props.pagination !== undefined ||
    props.state?.pagination !== undefined ||
    props.initialState?.pagination !== undefined ||
    (props.features ?? []).some((feature: DataTableFeature): boolean => PAGING_FEATURES.has(feature.id));
  if (paged) return props.initialState;
  return { ...props.initialState, pagination: { kind: "offset", pageIndex: 0, pageSize: GRID_MAX_PAGE_SIZE } };
}

/** A DataTable whose rows come from a fake server over `rows`. */
export function ServedDataTable<TData extends object>(props: ServedDataTableProps<TData>): React.JSX.Element {
  const { rows, served, initialState: _initialState, ...table } = props;
  // How the server reads the rows is read once, as a server is set up once.
  const [options] = useState((): FakeGridOptions => ({ ...served, keepOrder: served?.keepOrder ?? true }));
  const source = useMemo((): GridQueryPort<TData> => fakeGrid(rows, options).source, [rows, options]);
  const initialState = initialStateOf(props);
  return <DataTable<TData> {...table} {...(initialState === undefined ? {} : { initialState })} source={source} />;
}
