// Benchmarks of the filter model (answer 46, spec §5.11): normalising a query from outside the code (the address bar, a
// saved view) against a 500-column catalogue, and simplifying a filter tree. The API counts facets (`@repo/grid-engine`).
// Results in packages/ui/docs/data-grid/PERFORMANCE.md.

import { GRID_FILTER_MAX_CONDITIONS, type GridFilterCondition, type GridFilterGroup } from "@repo/contracts";
import { describe } from "vite-plus/test";

import { benchmark, benchQuery, wideCatalog, wideColumnId } from "../../../../test/data-grid/bench-fixtures";
import { createMemoryGridWarnings } from "../../adapters/grid-adapters";
import { normalizeGridQuery } from "../../query/grid-query-normalize";
import { simplifyGridFilter } from "../grid-filter-simplify";

/** A condition on column `index` of the wide catalogue. */
function wideCondition(index: number): GridFilterCondition {
  return { kind: "condition", field: wideColumnId(index), operator: "gt", value: index };
}

/**
 * The largest filter the wire allows, `GRID_FILTER_MAX_CONDITIONS` conditions in groups of ten, every other one a
 * duplicate of its neighbour, so simplifying has work to do.
 */
function largeFilter(): GridFilterGroup {
  const groups = Array.from({ length: GRID_FILTER_MAX_CONDITIONS / 10 }, (_, group: number): GridFilterGroup => ({
    kind: "group",
    combinator: group % 2 === 0 ? "and" : "or",
    children: Array.from({ length: 10 }, (_child, child: number): GridFilterCondition =>
      wideCondition(group * 5 + Math.floor(child / 2)),
    ),
  }));
  return { kind: "group", combinator: "and", children: groups };
}

describe("filter model, 500 columns", () => {
  const wide = wideCatalog(500);
  const filter = largeFilter();
  const input = { ...benchQuery(), filter, sorting: [{ field: wideColumnId(499), direction: "asc", nulls: "last" }] };
  const defaults = benchQuery();

  benchmark(
    "normalise a query with 100 conditions",
    () => void normalizeGridQuery(input, wide, defaults, createMemoryGridWarnings()),
    1000,
  );
  benchmark("simplify a filter of 100 conditions", () => void simplifyGridFilter(filter), 1000);
});
