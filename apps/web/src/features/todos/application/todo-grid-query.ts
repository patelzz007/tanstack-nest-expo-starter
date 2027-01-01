// The todos grid's queries in the API's terms (#51). The table's status filter is a select, which keeps its choice as
// a list of text ("in" ["true"]); the API's `done` field is a boolean, which takes "eq" true or false. This is where
// one becomes the other, for every read, count, export and bulk change, so the rest of the app speaks the table's terms.

import type { GridFacetRequest, GridFilterGroup, GridFilterNode, GridQuery, GridSelectionScope } from "@repo/contracts";

/**
 * What a bulk action of the table acts on: picked rows, or every row a query matches but the ones unticked, with the
 * count the person confirmed. The grid's own `GridRecordTarget`, spelled out here because this layer knows only the
 * API's terms.
 */
export type TodoGridTarget =
  | { readonly kind: "rows"; readonly rowIds: readonly string[] }
  | {
      readonly kind: "all-matching";
      readonly queryKey: string;
      readonly filter: GridFilterGroup | null;
      readonly search: string;
      readonly excludedRowIds: readonly string[];
      readonly count: number | null;
    };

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

/** A node in the API's terms: a status choice as "done is true/false", or nothing when it chooses both or neither. */
function toApiNode(node: GridFilterNode): GridFilterNode | null {
  if (node.kind === "group") return toApiFilter(node);
  if (node.field !== TODO_STATUS.field || node.operator !== "in") return node;
  const chosen = new Set(node.values.map(String));
  const done = chosen.has(TODO_STATUS.done);
  if (done === chosen.has(TODO_STATUS.toDo)) return null;
  return { kind: "condition", field: TODO_STATUS.field, operator: "eq", value: done };
}

/** A filter in the API's terms; a group left empty goes, as it constrains nothing. */
export function toApiFilter(filter: GridFilterGroup | null): GridFilterGroup | null {
  if (filter === null) return null;
  const children = filter.children.flatMap((child: GridFilterNode): GridFilterNode[] => {
    const next = toApiNode(child);
    return next === null ? [] : [next];
  });
  return children.length === 0 ? null : { ...filter, children };
}

/** A grid query in the API's terms. */
export function toApiQuery(query: GridQuery): GridQuery {
  return { ...query, filter: toApiFilter(query.filter) };
}

/** The todos a bulk action is for, as the API's selection scope. */
export function toSelectionScope(target: TodoGridTarget): GridSelectionScope {
  if (target.kind === "rows") return { kind: "explicit", ids: [...target.rowIds] };
  return {
    kind: "all-matching",
    match: { filter: toApiFilter(target.filter), search: target.search },
    excluded: [...target.excludedRowIds],
    expectedCount: target.count ?? 0,
  };
}
