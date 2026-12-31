// A grid query run over rows held in memory (#51, spec §5.2 "static local arrays", "controlled data"). It plans the
// query against the catalogue's policies, exactly as a server would, then filters, searches, sorts and pages, so a
// local grid and a server grid answer the same query with the same rows. Grouping is left to the engine, which groups
// the rows of the page it is given.

import { type GridPage, type GridPagination, type GridQuery, planGridQuery } from "@repo/contracts";

import type { GridFieldCatalog } from "../filtering/grid-field";
import { compileGridPredicate } from "../filtering/grid-predicate";
import type { GridLoadError } from "../ports/grid-ports";
import { gridErr, gridOk, type GridResult } from "../types/grid-result";
import { type GridSortOptions, sortGridRows } from "./grid-sort";

/** The index of the first row a cursor this module gave out points at, or `null` for any other text. */
function cursorOffset(cursor: string, rowCount: number): number | null {
  const offset = Number(cursor);
  return /^\d+$/u.test(cursor) && offset <= rowCount ? offset : null;
}

/**
 * One page of `rows`. Offset pages are counted from 0; cursors are row offsets as text, so a cursor stays valid while
 * the rows before it do not change. `total` is the number of rows.
 */
export function paginateGridRows<TRow>(
  rows: readonly TRow[],
  pagination: GridPagination,
): GridResult<GridPage<TRow>, GridLoadError> {
  const start =
    pagination.kind === "offset"
      ? pagination.pageIndex * pagination.pageSize
      : cursorOffset(pagination.cursor ?? "0", rows.length);
  if (start === null) return gridErr({ code: "invalid-query", message: "Unknown cursor" });
  const end = start + pagination.pageSize;
  const nextCursor = pagination.kind === "cursor" && end < rows.length ? String(end) : null;
  return gridOk({ rows: rows.slice(start, end), total: rows.length, nextCursor });
}

/** The rows of `rows` that a query's filter and search match, in its order: every page of the query, unpaged. */
export function matchGridRows<TRow>(
  rows: readonly TRow[],
  query: Pick<GridQuery, "filter" | "search" | "sorting">,
  catalog: GridFieldCatalog<TRow>,
  options: GridSortOptions = {},
): GridResult<TRow[], GridLoadError> {
  const planned = planGridQuery(
    { ...query, pagination: { kind: "offset", pageIndex: 0, pageSize: 1 }, grouping: [] },
    catalog.policies,
  );
  if (!planned.ok) {
    const message = planned.issues.map((issue): string => `${issue.path}: ${issue.message}`).join("; ");
    return gridErr({ code: "invalid-query", message });
  }
  const matches = compileGridPredicate(planned.plan.where, catalog);
  return gridOk(sortGridRows(rows.filter(matches), planned.plan.orderBy, catalog, options));
}

/**
 * The page a query asks of `rows`, with the count of every row it matches. A query that names what the catalogue does
 * not allow is refused with `invalid-query`, as a server would refuse it; normalise a query from outside first.
 */
export function runGridQuery<TRow>(
  rows: readonly TRow[],
  query: GridQuery,
  catalog: GridFieldCatalog<TRow>,
  options: GridSortOptions = {},
): GridResult<GridPage<TRow>, GridLoadError> {
  const matched = matchGridRows(rows, query, catalog, options);
  return matched.ok ? paginateGridRows(matched.value, query.pagination) : matched;
}
