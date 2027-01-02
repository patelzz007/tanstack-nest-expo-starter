// The grid query as a value object (ADR-0034): it is only ever made by parsing with the contract, so a `GridQuery` the
// domain holds always keeps the contract's invariants (bounded filter, explicit null order, each column sorted once).

import { type GridQuery, GridQuerySchema } from "@repo/contracts";

import { gridErr, gridOk, type GridResult } from "../types/grid-result";

/** One reason a query was refused: where (a dotted path) and why. */
export interface GridQueryIssue {
  readonly path: string;
  readonly message: string;
}

/** A query that breaks the contract. */
export interface GridQueryInvalid {
  readonly code: "invalid-query";
  readonly issues: readonly GridQueryIssue[];
}

/** A grid query from untrusted input (a URL, saved preferences, a caller): the query, or why it is refused. */
export function createGridQuery(input: object): GridResult<GridQuery, GridQueryInvalid> {
  const parsed = GridQuerySchema.safeParse(input);
  if (parsed.success) return gridOk(parsed.data);
  return gridErr({
    code: "invalid-query",
    issues: parsed.error.issues.map((issue): GridQueryIssue => ({
      path: issue.path.map((part): string => String(part)).join("."),
      message: issue.message,
    })),
  });
}

/** The first page of `pageSize` rows: unsorted, unfiltered, unsearched and ungrouped. */
export function emptyGridQuery(pageSize: number): GridQuery {
  return { sorting: [], filter: null, search: "", pagination: { kind: "offset", pageIndex: 0, pageSize }, grouping: [] };
}
