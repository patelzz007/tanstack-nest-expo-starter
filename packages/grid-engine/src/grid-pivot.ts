// A grid's pivot, computed on the server (#51): the groups of a `GridAggregateRequest` over the matching rows, by their
// row path (`groupBy`) and their column path (`pivotBy`). The grid's pivot plan sends one such request per pair of row
// and column depths and draws the answers in its pivot table, so every cell is the aggregate of its own rows, never a
// sum of other cells. The groups go in the order the grid's in-memory source gives: depth-first, each level in its own
// order, the column levels by key. With `subtotals`, every level's groups are listed; without, only the deepest.
//
// Value filters leave out, first, the rows of the row groups whose aggregates fail them, and the answer counts those
// rows in `hidden`; a column scope then keeps only the rows of some column groups (the columns a grid shows past its
// limit, so the column that holds them is exact).
//
// Bounded (SECURITY.md): the answer holds at most `maxGroups` groups, over at most `GRID_MAX_PIVOT_COLUMNS` column
// paths. Groups left out are counted in `truncated`, never dropped in silence.
import {
  GRID_MAX_PIVOT_COLUMNS,
  type GridAnalyticsPivotRequest,
  type GridAnalyticsPivotResult,
  type GridGroupFilter,
  type GridGroupKey,
  type GridPivotColumnScope,
  type GridPivotGroup,
  type GridPivotMeasure,
  type GridPivotValueFilters,
} from "@repo/contracts";

import {
  aggregatesOf,
  type GridGroupOrderKey,
  type GridLevelPlan,
  type GridMeasurePlan,
  partitionRows,
  planLevels,
  planMeasures,
  refuseUnlessValid,
  sortGroups,
  sumsOf,
  wireAggregates,
} from "./grid-aggregate.js";
import type { GridCatalog } from "./grid-catalog.js";
import type { GridExactDecimal } from "./grid-decimal.js";
import { passesFilter } from "./grid-groups.js";
import { translateMatch } from "./grid-predicate.js";
import { matchTest } from "./grid-tree.js";
import { compilePredicate, orRefuse } from "./in-memory-grid.js";

/** The places an average rounds to, and how, when a pivot's measure does not say: the grid's own defaults. */
const DEFAULT_SCALE = 10;
const DEFAULT_ROUNDING = "half-even";

/** One level of the pivot, down or across, with its order. */
interface PivotLevel {
  readonly field: string;
  readonly sort: readonly GridGroupOrderKey[];
}

/** A group of the pivot, and its row count. */
interface PivotNode {
  readonly rowCount: number;
  readonly group: GridPivotGroup;
}

/** A level read only to split rows, in no order of its own. */
interface SplitLevel {
  readonly field: string;
}

/** The text of a path, to compare paths. */
function pathText(path: readonly GridGroupKey[]): string {
  return JSON.stringify(path);
}

/**
 * The rows left out by the value filters: of every group (by `levels`, depth-first) whose aggregates fail a filter of
 * its depth, all its rows. A group left out is not split further. Percentages of a parent read the parent group's sums.
 */
function screenedOut<TRow>(
  rows: readonly TRow[],
  levels: readonly GridLevelPlan<TRow, SplitLevel>[],
  filters: readonly GridGroupFilter[],
  measures: readonly GridMeasurePlan<TRow>[],
  grand: ReadonlyMap<string, GridExactDecimal>,
): ReadonlySet<TRow> {
  const out = new Set<TRow>();
  const deepest = Math.max(...filters.map((filter: GridGroupFilter): number => filter.depth));
  /** Splits `parent` at `depth`, leaving out each group that fails a filter there. */
  const screen = (parent: readonly TRow[], depth: number, parentSums: ReadonlyMap<string, GridExactDecimal>): void => {
    const level = levels.at(depth);
    if (level === undefined || depth > deepest) return;
    const own = filters.filter((filter: GridGroupFilter): boolean => filter.depth === depth);
    for (const bucket of partitionRows(parent, level.spec)) {
      const aggregates = own.length === 0 ? [] : aggregatesOf(bucket.rows, measures, { grand, parent: parentSums });
      if (own.every((filter: GridGroupFilter): boolean => passesFilter(aggregates, filter))) {
        screen(bucket.rows, depth + 1, sumsOf(bucket.rows, measures));
      } else {
        for (const row of bucket.rows) out.add(row);
      }
    }
  };
  screen(rows, 0, grand);
  return out;
}

/** The rows whose keys of the scope's fields start with one of its paths. */
function scopedRows<TRow>(
  rows: readonly TRow[],
  levels: readonly GridLevelPlan<TRow, SplitLevel>[],
  paths: GridPivotColumnScope["paths"],
): TRow[] {
  const wanted = new Set(paths.map(pathText));
  /** The rows of `parent` (at `path`) in a wanted group, splitting on down while a group may still be one. */
  const keep = (parent: readonly TRow[], depth: number, path: readonly GridGroupKey[]): TRow[] => {
    const level = levels.at(depth);
    if (level === undefined) return [];
    return partitionRows(parent, level.spec).flatMap((bucket): TRow[] => {
      const own = [...path, bucket.key];
      return wanted.has(pathText(own)) ? [...bucket.rows] : keep(bucket.rows, depth + 1, own);
    });
  };
  return keep(rows, 0, []);
}

/** The order of a dimension of the request, as the grouping core reads it. */
function orderOf(sort: GridAnalyticsPivotRequest["groupBy"][number]["sort"]): readonly GridGroupOrderKey[] {
  return sort.by === "key" ? [sort] : [{ ...sort, nulls: "last" }];
}

/**
 * The pivot's groups over `rows` (spec §5.6): every group of the row and column levels, with its row count and its
 * aggregates, and the grand total. Fails as invalid input, by field, for a field the catalog does not let the request
 * filter, group or aggregate.
 */
export function analysePivot<TRow>(
  rows: readonly TRow[],
  catalog: GridCatalog<TRow>,
  request: GridAnalyticsPivotRequest,
): GridAnalyticsPivotResult {
  const rowLevels: PivotLevel[] = request.groupBy.map(({ field, sort }) => ({ field, sort: orderOf(sort) }));
  const columnLevels: PivotLevel[] = request.pivotBy.map(({ field }) => ({ field, sort: [] }));
  const rowPlans = planLevels(rowLevels, catalog, "body.groupBy");
  const columnPlans = planLevels(columnLevels, catalog, "body.pivotBy");
  const valueFilters: GridPivotValueFilters | undefined = request.valueFilters;
  const filterPlans = planLevels(valueFilters?.levels ?? [], catalog, "body.valueFilters.levels");
  const scopePlans = planLevels(
    (request.columnScope?.fields ?? []).map((field: string): SplitLevel => ({ field })),
    catalog,
    "body.columnScope.fields",
  );
  const measurePlans = planMeasures(
    request.measures.map((measure: GridPivotMeasure) => ({
      id: measure.id,
      field: measure.field,
      weightField: measure.weightField,
      aggregations: measure.aggregations.map(({ aggregator, scale, rounding, percentOf }) => ({
        aggregator,
        scale: scale ?? DEFAULT_SCALE,
        rounding: rounding ?? DEFAULT_ROUNDING,
        percentOf,
      })),
    })),
    catalog,
    "body.measures",
  );
  const match = translateMatch(request.match, catalog, "body.match");
  refuseUnlessValid([rowPlans, columnPlans, filterPlans, scopePlans, measurePlans, match]);
  const levels = [...orRefuse(rowPlans), ...orRefuse(columnPlans)];
  const measures = orRefuse(measurePlans);
  const matched = rows.filter(matchTest(rows, catalog, compilePredicate(orRefuse(match), catalog), request.match.treeMatch));
  const out =
    valueFilters === undefined
      ? new Set<TRow>()
      : screenedOut(matched, orRefuse(filterPlans), valueFilters.filters, measures, sumsOf(matched, measures));
  const shown = matched.filter((row: TRow): boolean => !out.has(row));
  const scope = request.columnScope;
  const matching = scope === undefined ? shown : scopedRows(shown, orRefuse(scopePlans), scope.paths);
  const split = rowLevels.length;

  const grand = sumsOf(matching, measures);

  /**
   * The groups below a parent's rows, depth-first, each with its own aggregates. A percentage of the parent's total
   * divides by `parentSums`, the sums of the group one level up, rows then columns (the grand total's at the top).
   */
  const nodesOf = (
    parent: readonly TRow[],
    depth: number,
    path: readonly GridGroupKey[],
    parentSums: ReadonlyMap<string, GridExactDecimal>,
  ): PivotNode[] => {
    const level: GridLevelPlan<TRow, PivotLevel> | undefined = levels.at(depth);
    if (level === undefined) return [];
    const groups = partitionRows(parent, level.spec).map((bucket) => ({
      bucket,
      aggregates: aggregatesOf(bucket.rows, measures, { grand, parent: parentSums }),
    }));
    return sortGroups(groups, level.level.sort, level.spec).flatMap(({ bucket, aggregates }): PivotNode[] => {
      const own = [...path, bucket.key];
      const below = nodesOf(bucket.rows, depth + 1, own, sumsOf(bucket.rows, measures));
      const deepest = depth === levels.length - 1;
      const node: PivotNode = {
        rowCount: bucket.rows.length,
        group: {
          path: own.slice(0, split),
          columnPath: own.slice(split),
          rowCount: bucket.rows.length,
          aggregates: wireAggregates(aggregates),
        },
      };
      return request.totals.subtotals || deepest ? [node, ...below] : below;
    });
  };

  const all = nodesOf(matching, 0, [], grand);
  const columns = new Set<string>();
  const kept: PivotNode[] = [];
  const dropped: PivotNode[] = [];
  for (const node of all) {
    const column = JSON.stringify(node.group.columnPath);
    if (!columns.has(column) && columns.size < GRID_MAX_PIVOT_COLUMNS) columns.add(column);
    (columns.has(column) && kept.length < request.maxGroups ? kept : dropped).push(node);
  }

  return {
    kind: "pivot",
    groups: kept.map(({ group }: PivotNode): GridPivotGroup => group),
    total: request.totals.grand
      ? { rowCount: matching.length, aggregates: wireAggregates(aggregatesOf(matching, measures, { grand, parent: grand })) }
      : null,
    truncated:
      dropped.length === 0
        ? null
        : {
            hiddenGroups: dropped.length,
            hiddenRows: dropped.reduce((sum: number, { rowCount }: PivotNode): number => sum + rowCount, 0),
          },
    ...(valueFilters === undefined ? {} : { hidden: { rowCount: out.size } }),
  };
}
