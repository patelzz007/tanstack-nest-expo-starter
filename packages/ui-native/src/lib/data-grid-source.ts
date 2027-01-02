// A native `DataGrid` over a server (#51: sorting, filtering, search and paging always run on the server). The grid
// is low level: the caller owns its TanStack table. This is the read side that table needs, from the table's own
// state: its sort, its page, its search and any filter become one `GridQuery`, the port answers with a page, and the
// caller hands that page to `useTable` with `manualSorting`, `manualFiltering` and `manualPagination` on, and its
// total to the grid's `recordCount`. The grid then computes no row.

import type { GridFilterGroup, GridQuery } from "@repo/contracts";
import type { DataTableSorting, GridQueryPort } from "@repo/ui-kit-logic";
import * as React from "react";

import { dataTableSearchOf, dataTableSortsOf, type DataTableFieldOf } from "./data-table-query";
import { useGridSource, type GridSourceResult } from "./grid-source";

/** The parts of a grid's TanStack state a query is made of. */
export interface DataGridServerState {
  readonly sorting: DataTableSorting;
  /** A numbered page; or, with `cursor`, a list that grows (`accumulate`). */
  readonly pagination: { readonly pageIndex: number; readonly pageSize: number };
  /** The grid's search (TanStack's `globalFilter`). */
  readonly globalFilter?: string | undefined;
  /** What the caller's filter controls ask for, as the wire's filter tree. */
  readonly filter?: GridFilterGroup | null | undefined;
  /** The next page of a growing list; `null` for its first page. Leave it out for numbered pages. */
  readonly cursor?: string | null | undefined;
}

/** A column's server field is its id, unless the caller maps it. */
function sameField(columnId: string): string {
  return columnId;
}

/** The query a grid's state asks for, empty values last in every sort. */
export function dataGridQueryOf(state: DataGridServerState, fieldOf: DataTableFieldOf = sameField): GridQuery {
  const { pagination, cursor } = state;
  return {
    sorting: dataTableSortsOf(state.sorting, fieldOf),
    filter: state.filter ?? null,
    search: dataTableSearchOf(state.globalFilter ?? ""),
    pagination:
      cursor === undefined
        ? { kind: "offset", pageIndex: pagination.pageIndex, pageSize: pagination.pageSize }
        : { kind: "cursor", cursor, pageSize: pagination.pageSize },
    grouping: [],
  };
}

/**
 * The page a grid's state asks for, read through `source` (latest query wins; a growing list appends each cursor
 * page). Pass `rows` as the table's `data`, and `total` as the grid's `recordCount`.
 */
export function useDataGridSource<TRow>(
  source: GridQueryPort<TRow>,
  state: DataGridServerState,
  fieldOf: DataTableFieldOf = sameField,
): GridSourceResult<TRow> {
  const next = dataGridQueryOf(state, fieldOf);
  const key = JSON.stringify(next);
  // The same query object while its content is the same (adjusted during render), so a render does not load again.
  const [held, setHeld] = React.useState({ key, query: next });
  if (held.key !== key) {
    setHeld({ key, query: next });
  }
  const query = held.key === key ? held.query : next;
  return useGridSource(source, query, { accumulate: state.cursor !== undefined });
}
