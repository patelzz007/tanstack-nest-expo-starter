// Faceting (#51, FIL-010, FIL-011; spec §5.2 "server faceting"). A facet lists the distinct values of a field among the
// rows the other filters match, with how many rows hold each: the counts beside a multi-select's options. The facet of
// a field leaves out that field's own conditions, so picking "Active" does not hide "Paused" from the same list. The
// request and the answer are the wire's (`GridFacetRequest`, `GridFacets`), and so is the order: the most frequent
// value first, equal counts by value as the API orders them, the empty value last, at most `GRID_MAX_FACET_VALUES`
// listed and `otherCount` counting the rows of the values left out. A local grid computes them here; a server grid
// asks its endpoint through a `GridFacetPort`.

import {
  GRID_MAX_FACET_VALUES,
  type GridFacet,
  type GridFacetRequest,
  type GridFacets,
  type GridFacetValue,
  type GridFilterGroup,
  type GridFilterNode,
} from "@repo/contracts";

import type { GridWarnings } from "../ports/grid-ports";
import { matchGridRows } from "../query/grid-query-run";
import { gridWarning } from "../types/grid-warning";
import { type GridCatalogField, type GridCell, type GridFieldCatalog, readGridCell } from "./grid-field";

type BucketValue = GridFacetValue["value"];

/** The API's order of facet values with equal counts: as text, numbers by their value, case and accents aside. */
const { compare: collate } = new Intl.Collator("en", { numeric: true, sensitivity: "base" });

/** A group without the conditions on `field`, or `null` when nothing is left. Emptied groups go too. */
function groupWithout(group: GridFilterGroup, field: string): GridFilterGroup | null {
  const children = group.children.flatMap((child: GridFilterNode): GridFilterNode[] => {
    if (child.kind === "condition") return child.field === field ? [] : [child];
    const kept = groupWithout(child, field);
    return kept === null ? [] : [kept];
  });
  return children.length === 0 ? null : { kind: "group", combinator: group.combinator, children };
}

/**
 * The filter without any condition on `field`: what the facet of `field` counts over. Groups left empty are removed,
 * which is what an empty group means anyway (it constrains nothing).
 */
export function withoutGridField(filter: GridFilterGroup | null, field: string): GridFilterGroup | null {
  return filter === null ? null : groupWithout(filter, field);
}

/** The values a cell adds to its field's buckets: each distinct value of a list once, `null` for an empty cell. */
function bucketValues(cell: GridCell): readonly BucketValue[] {
  switch (cell.kind) {
    case "empty":
      return [null];
    case "list":
      return [...new Set(cell.values)];
    case "text":
    case "number":
    case "boolean":
    case "date":
    case "key":
      return [cell.value];
  }
}

/** The most frequent value first; equal counts in the API's order of values, the empty value last. */
function compareValues(left: GridFacetValue, right: GridFacetValue): number {
  if (left.count !== right.count) return right.count - left.count;
  if (left.value === null || right.value === null) return Number(left.value === null) - Number(right.value === null);
  return collate(String(left.value), String(right.value));
}

/** The facet of one field over `rows`: at most `limit` values, and the count of the rows of the others. */
function facetOf<TRow>(rows: readonly TRow[], field: GridCatalogField<TRow>, limit: number): GridFacet {
  const counts = new Map<BucketValue, number>();
  for (const row of rows) {
    for (const value of bucketValues(readGridCell(field, row))) counts.set(value, (counts.get(value) ?? 0) + 1);
  }
  const values = [...counts].map(([value, count]): GridFacetValue => ({ value, count }));
  values.sort(compareValues);
  const otherCount = values.slice(limit).reduce((sum: number, { count }: GridFacetValue): number => sum + count, 0);
  return { field: field.id, values: values.slice(0, limit), otherCount };
}

/**
 * The facets a request asks for, over rows held in memory. Each field's facet counts the rows that match the search
 * and the filter without that field's conditions. A field the catalogue lacks is left out with a warning. `limit`
 * lists fewer values than the wire allows, never more.
 */
export function computeGridFacets<TRow>(
  rows: readonly TRow[],
  request: GridFacetRequest,
  catalog: GridFieldCatalog<TRow>,
  warnings: GridWarnings,
  limit: number = GRID_MAX_FACET_VALUES,
): GridFacets {
  const listed = Math.max(0, Math.min(limit, GRID_MAX_FACET_VALUES));
  const facets = request.fields.flatMap((id: string): GridFacet[] => {
    const field = catalog.get(id);
    if (field === undefined) {
      warnings.warn(gridWarning("filter-without-column", id, `No column "${id}" can be faceted; its facet is left out`));
      return [];
    }
    const filter = withoutGridField(request.match.filter, id);
    const matched = matchGridRows(rows, { filter, search: request.match.search, sorting: [] }, catalog);
    if (!matched.ok) {
      warnings.warn(gridWarning("query-invalid", id, `The facet of "${id}" cannot be counted: ${matched.error.message}`));
      return [];
    }
    return [facetOf(matched.value, field, listed)];
  });
  return { facets };
}
