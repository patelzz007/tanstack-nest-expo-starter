// What the native tables ask a server for (#51, the owner's decision that sorting, filtering and search always run on
// the server, on every platform): the table's sort, choice filters, search and page, in the wire contract's
// `GridQuery`, and the facet request that counts each filter's options among the matching rows. The server owns the
// semantics (how text compares, where empty values sort, what the search looks in); the phone only says what it wants.
//
// A part the contract would refuse (a field name it does not allow, a search past its length, more sorts than it
// carries) is left out here, so a load is never refused for the table's own state.

import {
  GRID_MAX_FACET_FIELDS,
  GRID_MAX_SEARCH_LENGTH,
  GRID_MAX_SORTS,
  GridFieldSchema,
  GridFilterConditionSchema,
  GridFilterGroupSchema,
  GridSortSchema,
  type GridFacetRequest,
  type GridFilterCondition,
  type GridFilterGroup,
  type GridPagination,
  type GridQuery,
  type GridSort,
} from "@repo/contracts";
import { gridQueryKey, type DataTableSorting } from "@repo/ui-kit-logic";

/** How a table pages: numbered pages, or one list that grows by a page at its end. */
export type DataTablePaging = "pages" | "infinite";

/** The parts of a table's state a query is made of. */
export interface DataTableQueryState {
  readonly sorting: DataTableSorting;
  /** Each choice filter's picked value by field; a filter with nothing picked is not in it. */
  readonly filters: ReadonlyMap<string, string>;
  /** The caller's own filter (a filter bar beside the table, a tree's branch), joined with the choices by AND. */
  readonly baseFilter: GridFilterGroup | null;
  readonly search: string;
  readonly paging: DataTablePaging;
  readonly pageIndex: number;
  readonly pageSize: number;
  /** The cursor of the page to read next in an infinite list; `null` for its first page. */
  readonly cursor: string | null;
}

/** The server's field of a column, by the column's id: a column may read another field than its id. */
export type DataTableFieldOf = (columnId: string) => string;

/** The wire sort, each column with empty values last in either direction, as the grid contract states it. */
export function dataTableSortsOf(sorting: DataTableSorting, fieldOf: DataTableFieldOf): GridSort[] {
  return sorting
    .flatMap((sort): GridSort[] => {
      const parsed = GridSortSchema.safeParse({ field: fieldOf(sort.id), direction: sort.desc ? "desc" : "asc", nulls: "last" });
      return parsed.success ? [parsed.data] : [];
    })
    .slice(0, GRID_MAX_SORTS);
}

/**
 * The picked choices as one `and` group of equality tests, joined by AND with the caller's own filter, or `null` when
 * there is neither. A join past the contract's bounds (too many children, too deep) sends the choices alone, so the
 * server never refuses the query for the table's own state.
 */
export function dataTableFilterOf(
  filters: ReadonlyMap<string, string>,
  base: GridFilterGroup | null = null,
): GridFilterGroup | null {
  const children = [...filters].flatMap(([field, value]): GridFilterCondition[] => {
    const parsed = GridFilterConditionSchema.safeParse({ kind: "condition", field, operator: "eq", value });
    return parsed.success ? [parsed.data] : [];
  });
  if (children.length === 0) {
    return base;
  }
  const choices: GridFilterGroup = { kind: "group", combinator: "and", children };
  if (base === null) {
    return choices;
  }
  const joined = GridFilterGroupSchema.safeParse({ kind: "group", combinator: "and", children: [...children, base] });
  return joined.success ? joined.data : choices;
}

/** The search as the wire carries it: trimmed, and cut on a whole character to the contract's length. */
export function dataTableSearchOf(text: string): string {
  let kept = "";
  for (const character of text.trim()) {
    if (kept.length + character.length > GRID_MAX_SEARCH_LENGTH) {
      break;
    }
    kept += character;
  }
  return kept;
}

/** The page part of the query: an offset page, or a cursor for an infinite list. */
function paginationOf(state: DataTableQueryState): GridPagination {
  return state.paging === "infinite"
    ? { kind: "cursor", cursor: state.cursor, pageSize: state.pageSize }
    : { kind: "offset", pageIndex: state.pageIndex, pageSize: state.pageSize };
}

/** The query a native table sends for its state. It never groups: a phone table shows rows. */
export function dataTableQueryOf(state: DataTableQueryState, fieldOf: DataTableFieldOf): GridQuery {
  return {
    sorting: dataTableSortsOf(state.sorting, fieldOf),
    filter: dataTableFilterOf(state.filters, state.baseFilter),
    search: dataTableSearchOf(state.search),
    pagination: paginationOf(state),
    grouping: [],
  };
}

/**
 * The identity of the rows a query matches: its filter and search, not its sort or page. A selection of "every
 * matching row" belongs to it, and ends when it changes.
 */
export function dataTableMatchKeyOf(query: GridQuery): string {
  return gridQueryKey(query);
}

/**
 * The facet request that counts each filter's options among the rows the query matches. Each field is counted without
 * its own choice (the server leaves a field's own conditions out), so the other options of a picked filter still show
 * their counts. `null` when there is nothing to count.
 */
export function dataTableFacetRequestOf(query: GridQuery, fields: readonly string[]): GridFacetRequest | null {
  const counted = [...new Set(fields)].filter((field): boolean => GridFieldSchema.safeParse(field).success);
  if (counted.length === 0) {
    return null;
  }
  return { match: { filter: query.filter, search: query.search }, fields: counted.slice(0, GRID_MAX_FACET_FIELDS) };
}
