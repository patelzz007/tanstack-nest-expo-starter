// A pivot computed on the server, through the GridAggregateSource port, read into the same PivotResult a local pivot
// gives, so one pivot table draws either. Every cell is a server aggregate of its own records, never a sum of other
// cells: the plan asks for one grouping per (row depth, column depth), each without subtotals, so a collapsed row by
// a collapsed column is as exact as a leaf. Row dimensions are grouped with their sorts; column dimensions are sorted
// in the column-only requests, whose order then sets the column axis.
//
// What the server cannot apply is left out with a warning, never silently: record filters (the consumer's query
// filters the records on the server), value filters, and a percentage of a row or column total. Columns past the
// limit are counted in the truncation; their aggregates per row are not requested, so the overflow cell holds the
// record count only.

import { GRID_AGGREGATE_LIMITS, type GridAggregateRequest, type GridAggregateResponse } from "@repo/contracts";

import { itemAt } from "../../list/item-at";
import { computeAggregate } from "../aggregation/aggregate";
import { EMPTY_AGGREGATE, type AggregateValue } from "../aggregation/aggregate-value";
import { classifyMeasure, sampleMeasure, type MeasureSample } from "../aggregation/measure";
import type { AggregatorRegistry } from "../aggregation/registry";
import {
  readGridAggregateResponse,
  type ServerAggregateEntry,
  type ServerAggregateGroup,
  type ServerAggregateResult,
} from "../aggregation/server";
import { groupPathId, type GroupKey } from "../grouping/group-key";
import type { CurrencyMinorUnitLookup } from "../money/currency";
import type {
  PivotAxis,
  PivotAxisNode,
  PivotCell,
  PivotMeasureColumn,
  PivotResult,
  PivotTruncation,
  PivotWarning,
} from "./pivot";
import type { PivotConfig, PivotDimension } from "./pivot-config";

/** The pivot as the server is asked for it. */
export interface ServerPivotSource {
  /** One aggregation request; the consumer binds its query (filters, search) and its access rules. */
  readonly aggregate: (
    request: GridAggregateRequest,
    options: { readonly signal: AbortSignal },
  ) => Promise<GridAggregateResponse>;
}

/** One request of the plan: the depth of each axis it groups by, and the request. */
export interface ServerPivotRequest {
  readonly rowDepth: number;
  readonly columnDepth: number;
  readonly request: GridAggregateRequest;
}

/** One answer of the plan, read into the grid's model. */
export interface ServerPivotAnswer {
  readonly rowDepth: number;
  readonly columnDepth: number;
  readonly result: ServerAggregateResult;
}

/** A server pivot: the pivot, and how many groups the server left out past its group limit. */
export interface ServerPivotResult extends PivotResult {
  readonly serverTruncated: { readonly hiddenGroups: number; readonly hiddenRows: number } | null;
}

/** The outcome of loading a server pivot. */
export type ServerPivotLoadResult =
  | { readonly ok: true; readonly value: ServerPivotResult }
  | { readonly ok: false; readonly issues: readonly string[] };

/** The wire sort of a dimension: by key, or by one of a value's aggregates; first-seen is the server's order. */
function wireSort(dimension: PivotDimension): GridAggregateRequest["groupBy"][number]["sort"] {
  const { sort } = dimension;
  switch (sort.by) {
    case "key":
      return sort;
    case "value":
      return { by: "aggregate", measure: sort.value, aggregator: sort.aggregator, direction: sort.direction };
    case "first-seen":
      return { by: "key", direction: "asc", nulls: "last" };
  }
}

/** What the server cannot apply, as warnings. */
function unsupported(config: PivotConfig): PivotWarning[] {
  const warnings: PivotWarning[] = [];
  if (config.filters.length > 0) {
    warnings.push({
      code: "unknown-field",
      message: "Record filters are not sent to the server; the consumer's query filters the records there.",
    });
  }
  if (config.valueFilters.length > 0) {
    warnings.push({
      code: "unknown-value-filter",
      message: "Value filters are not applied to a server pivot; they are ignored.",
    });
  }
  for (const value of config.values.filter((item) => item.percentOf !== "grand")) {
    warnings.push({
      code: "unknown-aggregator",
      message: `The value "${value.id}" asks for a percentage of the ${value.percentOf} total, which a server pivot does not compute; it uses the grand total.`,
    });
  }
  const sortedColumns = config.columns.filter((dimension) => dimension.sort.by === "first-seen");
  for (const dimension of [...config.rows.filter((item) => item.sort.by === "first-seen"), ...sortedColumns]) {
    warnings.push({
      code: "unknown-sort-value",
      message: `The dimension "${dimension.field}" sorts in first-seen order, which a server cannot keep; it sorts by key.`,
    });
  }
  return warnings;
}

/**
 * The requests of a server pivot: one per row depth (0 to the number of row dimensions) by column depth, each
 * grouped by that many leading dimensions, without subtotals. The (0, 0) request carries the grand total. A
 * configuration without values needs none.
 */
export function planServerPivot(config: PivotConfig, maxGroups: number = GRID_AGGREGATE_LIMITS.maxGroups): ServerPivotRequest[] {
  if (config.values.length === 0) {
    return [];
  }
  const measures = config.values.map((value) => ({
    id: value.id,
    field: value.field,
    ...(value.weightField === undefined ? {} : { weightField: value.weightField }),
    aggregations: value.aggregations.map((aggregator) => ({ aggregator, scale: value.scale, rounding: value.rounding })),
  }));
  const plan: ServerPivotRequest[] = [];
  for (let rowDepth = 0; rowDepth <= config.rows.length; rowDepth += 1) {
    for (let columnDepth = 0; columnDepth <= config.columns.length; columnDepth += 1) {
      // A column-only request groups by the columns, so their sorts apply; otherwise the columns are pivoted.
      const grouped = rowDepth === 0 ? config.columns.slice(0, columnDepth) : config.rows.slice(0, rowDepth);
      plan.push({
        rowDepth,
        columnDepth,
        request: {
          groupBy: grouped.map((dimension) => ({ field: dimension.field, sort: wireSort(dimension) })),
          pivotBy: rowDepth === 0 ? [] : config.columns.slice(0, columnDepth).map((dimension) => ({ field: dimension.field })),
          measures,
          totals: { subtotals: false, grand: rowDepth === 0 && columnDepth === 0 },
          maxGroups,
        },
      });
    }
  }
  return plan;
}

/** A group's row path and column path, wherever the request put the columns. */
function pathsOf(
  answer: ServerPivotAnswer,
  group: ServerAggregateGroup,
): { readonly row: readonly GroupKey[]; readonly column: readonly GroupKey[] } {
  return answer.rowDepth === 0 ? { row: [], column: group.path } : { row: group.path, column: group.columnPath };
}

/** The key that stands in for a missing one (a group's path is never empty, so it is never read). */
const NULL_KEY: GroupKey = { kind: "null" };

/** The memo key of a cell. Group ids are JSON arrays, so `*` (every row or column) cannot clash. */
function cellKey(rowId: string | null, columnId: string | null): string {
  return `${rowId ?? "*"}\u0000${columnId ?? "*"}`;
}

/** The id of a path, or `null` (every row or column) for the empty path. */
function idOf(path: readonly GroupKey[]): string | null {
  return path.length === 0 ? null : groupPathId(path);
}

/** One axis from the answers that group by that axis alone, in the server's order, marking collapsed groups. */
function axisOf(
  groups: readonly { readonly path: readonly GroupKey[]; readonly rowCount: number }[],
  dimensions: readonly PivotDimension[],
  collapsed: ReadonlySet<string>,
): PivotAxis {
  /** The nodes under `prefix`, of the first of the `remaining` dimensions, and theirs below. */
  const build = (prefix: readonly GroupKey[], remaining: readonly PivotDimension[]): PivotAxisNode[] =>
    remaining.slice(0, 1).flatMap((dimension) => {
      const depth = prefix.length;
      const prefixId = groupPathId(prefix);
      return groups
        .filter((group) => group.path.length === depth + 1 && groupPathId(group.path.slice(0, depth)) === prefixId)
        .map((group) => ({
          id: groupPathId(group.path),
          field: dimension.field,
          key: itemAt(group.path, -1, NULL_KEY),
          path: group.path,
          depth,
          rowCount: group.rowCount,
          collapsed: collapsed.has(groupPathId(group.path)),
          children: build(group.path, remaining.slice(1)),
        }));
    });
  const nodes = build([], dimensions);
  /** The leaves in display order. */
  const leavesOf = (list: readonly PivotAxisNode[]): PivotAxisNode[] =>
    list.flatMap((node) => (node.collapsed || node.children.length === 0 ? [node] : leavesOf(node.children)));
  return { nodes, leaves: leavesOf(nodes) };
}

/** A sample with no records: what a cell the server returned no group for aggregates. */
const NO_RECORDS: MeasureSample = sampleMeasure(
  classifyMeasure([null], { kind: "decimal", read: (cell: null): null => cell }),
  [],
);

/**
 * Reads the answers of {@link planServerPivot} into a pivot. A cell the server returned no group for holds no
 * records, so its aggregates are those of an empty sample (a count of 0, an empty sum), as a local pivot gives.
 */
export function serverPivotResult(
  config: PivotConfig,
  answers: readonly ServerPivotAnswer[],
  registry?: AggregatorRegistry,
): ServerPivotResult {
  const cells = new Map<string, { readonly rowCount: number; readonly aggregates: readonly ServerAggregateEntry[] }>();
  const rowGroups: { readonly path: readonly GroupKey[]; readonly rowCount: number }[] = [];
  const columnGroups: { readonly path: readonly GroupKey[]; readonly rowCount: number }[] = [];
  let hiddenGroups = 0;
  let hiddenRows = 0;
  for (const answer of answers) {
    const { total, truncated } = answer.result;
    if (total !== null) {
      cells.set(cellKey(null, null), total);
    }
    hiddenGroups += truncated?.hiddenGroups ?? 0;
    hiddenRows += truncated?.hiddenRows ?? 0;
    for (const group of answer.result.groups) {
      const paths = pathsOf(answer, group);
      cells.set(cellKey(idOf(paths.row), idOf(paths.column)), group);
      if (answer.columnDepth === 0) {
        rowGroups.push({ path: paths.row, rowCount: group.rowCount });
      } else if (answer.rowDepth === 0) {
        columnGroups.push({ path: paths.column, rowCount: group.rowCount });
      }
    }
  }
  const rows = axisOf(rowGroups, config.rows, new Set(config.collapsed.rows));
  const allColumns = axisOf(columnGroups, config.columns, new Set(config.collapsed.columns));
  const shown = allColumns.leaves.slice(0, config.maxColumns);
  const hidden = allColumns.leaves.slice(config.maxColumns);
  const measures: PivotMeasureColumn[] = config.values.flatMap((value) =>
    value.aggregations.map((aggregator) => ({ value: value.id, aggregator, label: value.label })),
  );

  /** The aggregate of no records, for one value and aggregator. */
  const emptyValue = (valueId: string, aggregator: string): AggregateValue => {
    const value = config.values.find((item) => item.id === valueId);
    return computeAggregate(NO_RECORDS, { aggregator, scale: value?.scale, rounding: value?.rounding }, { registry });
  };
  /** How many records a cell holds. */
  const count = (rowId: string | null, columnId: string | null): number => cells.get(cellKey(rowId, columnId))?.rowCount ?? 0;
  /** A cell's aggregate, from the answer that grouped by exactly its row and column. */
  const cell = (rowId: string | null, columnId: string | null, value: string, aggregator: string): PivotCell => {
    const found = cells.get(cellKey(rowId, columnId));
    const entry = found?.aggregates.find((item) => item.measure === value && item.aggregator === aggregator);
    return { value: entry?.value ?? emptyValue(value, aggregator), rowCount: found?.rowCount ?? 0 };
  };
  const hiddenRecords = hidden.reduce((sum, leaf) => sum + count(null, leaf.id), 0);
  const truncation: PivotTruncation | null =
    hidden.length === 0
      ? null
      : {
          limit: config.maxColumns,
          totalColumns: allColumns.leaves.length,
          shownColumns: shown.length,
          hiddenColumns: hidden.length,
          hiddenRecords,
        };
  const included = count(null, null);
  const truncationWarnings: PivotWarning[] =
    truncation === null
      ? []
      : [
          {
            code: "columns-truncated",
            message: `The pivot has ${String(truncation.totalColumns)} columns; the first ${String(truncation.shownColumns)} are shown.`,
          },
        ];
  return {
    config: { ...config, filters: [], valueFilters: [] },
    rows,
    columns: { nodes: allColumns.nodes, leaves: shown },
    measures,
    cell,
    count,
    overflow: (rowId: string | null): PivotCell => ({
      value: EMPTY_AGGREGATE,
      rowCount: hidden.reduce((sum, leaf) => sum + count(rowId, leaf.id), 0),
    }),
    truncation,
    counts: { input: included, filteredOut: 0, hiddenByValueFilter: 0, included },
    warnings: [...unsupported(config), ...truncationWarnings],
    serverTruncated: hiddenGroups === 0 ? null : { hiddenGroups, hiddenRows },
  };
}

/**
 * Runs the plan through `source` (in parallel), checks every answer, and reads them into a pivot. An answer that does
 * not parse fails the whole load with its issues; an abort rejects with the signal's reason.
 */
export async function loadServerPivot(
  source: ServerPivotSource,
  config: PivotConfig,
  options: {
    readonly signal: AbortSignal;
    readonly lookup: CurrencyMinorUnitLookup;
    readonly maxGroups?: number;
    readonly registry?: AggregatorRegistry;
  },
): Promise<ServerPivotLoadResult> {
  const plan = planServerPivot(config, options.maxGroups);
  const responses = await Promise.all(
    plan.map(async (step) => ({ step, response: await source.aggregate(step.request, { signal: options.signal }) })),
  );
  const answers: ServerPivotAnswer[] = [];
  const issues: string[] = [];
  responses.forEach(({ step, response }, index) => {
    const read = readGridAggregateResponse(response, options.lookup);
    if (read.ok) {
      answers.push({ rowDepth: step.rowDepth, columnDepth: step.columnDepth, result: read.value });
    } else {
      issues.push(...read.issues.map((issue) => `Request ${String(index + 1)}: ${issue}`));
    }
  });
  return issues.length > 0 ? { ok: false, issues } : { ok: true, value: serverPivotResult(config, answers, options.registry) };
}
