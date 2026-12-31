// A whole grid query from outside the code (a URL, saved preferences, a caller), normalised (#51, spec §5.2, FIL-022,
// Phase 0 answer 7). Each part is read on its own, so one bad part never costs the others: a part that cannot be read
// takes the grid's default with a `query-invalid` warning, and what a part names that the grid lacks is dropped with
// a warning (`sort-without-column`, `grouping-without-column`, the filter's codes). Bounds are kept by dropping what
// goes past them, with `query-limit-exceeded`. The result always parses with `GridQuerySchema` and always plans
// against the catalogue's policies.

import {
  GRID_MAX_GROUPING,
  GRID_MAX_PAGE_SIZE,
  GRID_MAX_SEARCH_LENGTH,
  GRID_MAX_SORTS,
  type GridFilterGroup,
  type GridPagination,
  GridPaginationSchema,
  type GridQuery,
  type GridSort,
  GridSortSchema,
} from "@repo/contracts";
import { z } from "zod";

import type { GridFieldCatalog } from "../filtering/grid-field";
import { normalizeGridFilter } from "../filtering/grid-filter-normalize";
import type { GridWarnings } from "../ports/grid-ports";
import { gridWarning } from "../types/grid-warning";

/** A query's parts as they arrive: each one may be missing, and anything that is there is read later. */
const PartsSchema = z.object({
  sorting: z.array(z.looseObject({}).nullable().catch(null)).optional().catch(undefined),
  filter: z.looseObject({}).nullable().optional().catch(undefined),
  search: z.string().optional().catch(undefined),
  pagination: z.looseObject({}).optional().catch(undefined),
  grouping: z.array(z.string().nullable().catch(null)).optional().catch(undefined),
});
const PageSizeSchema = z.looseObject({ pageSize: z.number().int().min(1) });

/** Warns that `part` of a query could not be read and takes the default. */
function unreadable(warnings: GridWarnings, part: string): void {
  warnings.warn(gridWarning("query-invalid", part, `The query's ${part} cannot be read; the default is used`));
}

/** The sorts that name a sortable field of the catalogue, each field once, at most `GRID_MAX_SORTS`. */
function normalizeSorting<TRow>(
  input: readonly (object | null)[],
  catalog: GridFieldCatalog<TRow>,
  warnings: GridWarnings,
): GridSort[] {
  const kept: GridSort[] = [];
  for (const [index, entry] of input.entries()) {
    const sort = GridSortSchema.safeParse(entry);
    if (!sort.success) {
      warnings.warn(gridWarning("query-invalid", `sorting.${index}`, "A sort needs a field, a direction and a null order"));
      continue;
    }
    const { field } = sort.data;
    if (catalog.get(field)?.sortable !== true) {
      warnings.warn(gridWarning("sort-without-column", field, `No column "${field}" can be sorted; the sort is dropped`));
    } else if (kept.some((other: GridSort): boolean => other.field === field)) {
      warnings.warn(gridWarning("sort-without-column", field, `"${field}" is sorted twice; the first sort is kept`));
    } else if (kept.length === GRID_MAX_SORTS) {
      warnings.warn(gridWarning("query-limit-exceeded", field, `A query sorts by at most ${GRID_MAX_SORTS} columns`));
    } else {
      kept.push(sort.data);
    }
  }
  return kept;
}

/** The grouping fields the catalogue has, each once, at most `GRID_MAX_GROUPING`. */
function normalizeGrouping<TRow>(
  input: readonly (string | null)[],
  catalog: GridFieldCatalog<TRow>,
  warnings: GridWarnings,
): string[] {
  const kept: string[] = [];
  for (const [index, field] of input.entries()) {
    if (field === null || catalog.get(field) === undefined) {
      const subject = field ?? `grouping.${index}`;
      warnings.warn(gridWarning("grouping-without-column", subject, `No column "${subject}" can group rows; it is dropped`));
    } else if (kept.includes(field)) {
      warnings.warn(gridWarning("grouping-without-column", field, `"${field}" groups rows twice; the first is kept`));
    } else if (kept.length === GRID_MAX_GROUPING) {
      warnings.warn(gridWarning("query-limit-exceeded", field, `A query groups by at most ${GRID_MAX_GROUPING} columns`));
    } else {
      kept.push(field);
    }
  }
  return kept;
}

/** The search, cut to its bound. */
function normalizeSearch(search: string, warnings: GridWarnings): string {
  if (search.length <= GRID_MAX_SEARCH_LENGTH) return search;
  warnings.warn(
    gridWarning(
      "query-limit-exceeded",
      "search",
      `A search has at most ${GRID_MAX_SEARCH_LENGTH} characters; the rest is dropped`,
    ),
  );
  return search.slice(0, GRID_MAX_SEARCH_LENGTH);
}

/** The pagination, of the kind the grid pages by, with a page size cut to its bound. */
function normalizePagination(input: object, fallback: GridPagination, warnings: GridWarnings): GridPagination {
  const size = PageSizeSchema.safeParse(input);
  const tooLarge = size.success && size.data.pageSize > GRID_MAX_PAGE_SIZE;
  if (tooLarge) {
    warnings.warn(gridWarning("query-limit-exceeded", "pagination", `A page holds at most ${GRID_MAX_PAGE_SIZE} rows`));
  }
  const parsed = GridPaginationSchema.safeParse(tooLarge ? { ...size.data, pageSize: GRID_MAX_PAGE_SIZE } : input);
  if (!parsed.success) {
    unreadable(warnings, "pagination");
    return fallback;
  }
  if (parsed.data.kind !== fallback.kind) {
    warnings.warn(gridWarning("query-invalid", "pagination", `This grid pages by ${fallback.kind}; the default page is used`));
    return fallback;
  }
  return parsed.data;
}

/**
 * The query `input` describes, as this grid can run it. A part that is missing takes `defaults`; a part that cannot be
 * read takes `defaults` with a warning; whatever names something the catalogue lacks, or goes past a bound, is dropped
 * with a warning. `defaults` must itself be a valid query of this grid.
 */
export function normalizeGridQuery<TRow>(
  input: object,
  catalog: GridFieldCatalog<TRow>,
  defaults: GridQuery,
  warnings: GridWarnings,
): GridQuery {
  const parts = PartsSchema.parse(input);
  for (const part of ["sorting", "filter", "search", "pagination", "grouping"]) {
    const given = new Map(Object.entries(input)).get(part);
    const read = new Map(Object.entries(parts)).get(part);
    if (given !== undefined && read === undefined) unreadable(warnings, part);
  }
  const filter: GridFilterGroup | null =
    parts.filter === undefined ? defaults.filter : normalizeGridFilter(parts.filter, catalog, warnings);
  return {
    sorting: parts.sorting === undefined ? defaults.sorting : normalizeSorting(parts.sorting, catalog, warnings),
    filter,
    search: parts.search === undefined ? defaults.search : normalizeSearch(parts.search, warnings),
    pagination:
      parts.pagination === undefined ? defaults.pagination : normalizePagination(parts.pagination, defaults.pagination, warnings),
    grouping: parts.grouping === undefined ? defaults.grouping : normalizeGrouping(parts.grouping, catalog, warnings),
  };
}
