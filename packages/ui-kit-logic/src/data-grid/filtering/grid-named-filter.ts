// A named filter (#51, FIL-015): the value object a person saves ("My open deals") and the preferences track stores.
// It holds only what decides the rows that match, the filter and the search, never the order or the page, so applying
// one keeps how the grid is sorted. Its filter is kept simplified, and two named filters that match the same rows are
// the same filter whatever their names. Storing, listing and sharing them belong to the preferences store.

import { GRID_MAX_SEARCH_LENGTH, GridFilterGroupSchema, type GridQuery } from "@repo/contracts";
import { z } from "zod";

import { type GridQueryInvalid, type GridQueryIssue } from "../query/grid-query";
import { gridMatchKey } from "../query/grid-query-key";
import { gridErr, gridOk, type GridResult } from "../types/grid-result";
import type { GridFilterPreset } from "./grid-filter-commands";
import { simplifyGridFilter } from "./grid-filter-simplify";

/** The longest name a named filter may have. */
export const GRID_NAMED_FILTER_MAX_NAME = 80;

/** A named filter on the wire or in storage. The name is trimmed and never empty. */
export const GridNamedFilterSchema = z.strictObject({
  name: z.string().trim().min(1, { error: "A filter needs a name" }).max(GRID_NAMED_FILTER_MAX_NAME),
  filter: GridFilterGroupSchema.nullable(),
  search: z.string().max(GRID_MAX_SEARCH_LENGTH),
});
export type GridNamedFilter = z.infer<typeof GridNamedFilterSchema>;

/** A named filter from untrusted input (storage, a form): the value, with its filter simplified, or why it is refused. */
export function createGridNamedFilter(input: object): GridResult<GridNamedFilter, GridQueryInvalid> {
  const parsed = GridNamedFilterSchema.safeParse(input);
  if (parsed.success) return gridOk({ ...parsed.data, filter: simplifyGridFilter(parsed.data.filter) });
  return gridErr({
    code: "invalid-query",
    issues: parsed.error.issues.map((issue): GridQueryIssue => ({
      path: issue.path.map((part): string => String(part)).join("."),
      message: issue.message,
    })),
  });
}

/** The named filter of what a query matches now, under `name`: what "Save this filter" stores. */
export function nameGridFilter(
  name: string,
  query: Pick<GridQuery, "filter" | "search">,
): GridResult<GridNamedFilter, GridQueryInvalid> {
  return createGridNamedFilter({ name, filter: query.filter, search: query.search });
}

/** Whether two named filters match the same rows, whatever their names and however their filters are written. */
export function isSameGridNamedFilter(left: GridNamedFilter, right: GridNamedFilter): boolean {
  return gridMatchKey(left) === gridMatchKey(right);
}

/** A named filter as a preset the toolbar can apply and mark as on (`applyGridFilterCommand`, `isGridPresetOn`). */
export function gridNamedFilterPreset(id: string, named: GridNamedFilter): GridFilterPreset {
  return { id, label: named.name, filter: named.filter, search: named.search };
}
