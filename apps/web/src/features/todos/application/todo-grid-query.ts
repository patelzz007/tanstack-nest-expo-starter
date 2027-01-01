// The todos grid's first query, and its bulk targets in the API's terms (#51). The table's status filter is a select
// that holds a boolean (`valueType: "boolean"`), so it sends "done eq true/false" as the API's `done` field takes it,
// and every read, count, export and bulk change goes to the API as the grid says it.

import type { GridFacetRequest, GridQuery, GridSelectionScope } from "@repo/contracts";
import type { GridRecordTarget } from "@repo/query";

/** The field of the status filter, and the text of its two choices. */
export const TODO_STATUS = { field: "done", done: "true", toDo: "false" };

/** The page the grid opens on: ten todos, in the API's own order. */
export const FIRST_TODO_GRID_PAGE = { kind: "offset", pageIndex: 0, pageSize: 10 } satisfies GridQuery["pagination"];

/** The query the grid sends when its address says nothing: what a route prefetches. */
export const FIRST_TODO_GRID_QUERY: GridQuery = {
  sorting: [],
  filter: null,
  search: "",
  pagination: FIRST_TODO_GRID_PAGE,
  grouping: [],
};

/** The counts the status filter asks for first: of each status, among all todos. */
export const FIRST_TODO_FACETS: GridFacetRequest = { match: { filter: null, search: "" }, fields: [TODO_STATUS.field] };

/** The todos a bulk action is for, as the API's selection scope. */
export function toSelectionScope(target: GridRecordTarget): GridSelectionScope {
  if (target.kind === "rows") return { kind: "explicit", ids: [...target.rowIds] };
  return {
    kind: "all-matching",
    match: { filter: target.filter, search: target.search },
    excluded: [...target.excludedRowIds],
    expectedCount: target.count ?? 0,
  };
}
