// The todos grid's query in the address (#51): what a route reads from a shared link to prefetch the page the grid
// shows first, so the server renders the link's rows and the browser loads nothing again.

import type { GridQuery } from "@repo/contracts";
import {
  createGridFieldCatalog,
  decodeGridQueryParams,
  type GridFieldDefinition,
  type GridUrlParams,
  type GridWarnings,
} from "@repo/ui-kit-logic";

import { FIRST_TODO_GRID_QUERY, TODO_STATUS } from "../application/todo-grid-query";

/** A field of the address reads no row: the address only names fields. */
function readNothing(): null {
  return null;
}

/**
 * The fields of the todos grid's address, as the table declares them: the title and the two times sort, and the status
 * sorts and filters as a boolean. Keep them in step with the table's columns and its filter bar.
 */
export const TODO_GRID_FIELDS: readonly GridFieldDefinition<null>[] = [
  { id: "title", label: "Title", kind: "text", read: readNothing, sortable: true, searchable: false },
  { id: TODO_STATUS.field, label: "Status", kind: "boolean", read: readNothing, filterable: true, sortable: true },
  { id: "createdAt", label: "Added", kind: "text", read: readNothing, sortable: true, searchable: false },
  { id: "updatedAt", label: "Last changed", kind: "text", read: readNothing, sortable: true, searchable: false },
];

/** Reports nothing: what the address gets wrong, the grid reports itself when it reads it. */
const SILENT: GridWarnings = { warn: (): void => undefined };

/**
 * The query the grid sends first for the grid's parameters of an address, so a route can prefetch what a shared link
 * shows: the query the table reads from the address, with empty values last, as the table sorts them.
 */
export function todoGridQueryOf(params: GridUrlParams): GridQuery {
  const catalog = createGridFieldCatalog(TODO_GRID_FIELDS, SILENT);
  const query = decodeGridQueryParams(params, catalog, FIRST_TODO_GRID_QUERY, SILENT);
  return {
    ...query,
    search: query.search.trim(),
    sorting: query.sorting.map((sort) => ({ ...sort, nulls: "last" })),
  };
}
