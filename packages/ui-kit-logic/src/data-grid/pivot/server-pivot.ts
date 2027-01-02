// A pivot computed on the server (#51, round 2: the only pivot), through the ServerPivotSource port, read into the
// PivotResult the pivot table draws. Every cell is a server aggregate of its own records, never a sum of other cells:
// the plan asks for one grouping per (row depth, column depth), each without subtotals, so a collapsed row by a
// collapsed column is as exact as a leaf. Row dimensions are grouped with their sorts; column dimensions are sorted
// in the column-only requests, whose order then sets the column axis.
//
// Value filters go to the server with every request: it leaves out the rows of the row groups that fail them before
// it groups, so they count in no cell and no total, and says how many rows that was. When there are more columns than
// the pivot shows, a second round asks for the rows of the columns past the limit only, so the column that holds them
// carries their exact aggregates. What the server cannot apply is left out with a warning, never silently: record
// filters (the consumer's query filters the records on the server), a percentage of a row or column total, and a
// first-seen order. With the fields a table offers, a configuration that names an unknown field, an aggregator the
// server does not compute, or an order or filter on an aggregate it does not ask for is trimmed first, with warnings.
//
// A source that can `peek` gives the pivot during a render from what it holds, and one that can `preload` lets a
// server render wait for every answer first, so the HTML carries the pivot.

import {
  GRID_AGGREGATE_LIMITS,
  GRID_ANALYTICS_AGGREGATORS,
  GridAnalyticsAggregatorSchema,
  GridAnalyticsPivotResultSchema,
  type GridGroupFilter,
  type GridAggregateRequest,
  type GridAggregateResponse,
  type GridPivotColumnScope,
  type GridPivotValueFilters,
} from "@repo/contracts";

import { itemAt } from "../../list/item-at";
import { EMPTY_AGGREGATE, type AggregateValue } from "../aggregation/aggregate-value";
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
import type { PivotConfig, PivotDimension, PivotValue, PivotValueFilter } from "./pivot-config";

/** One request of a server pivot: an aggregation, with the pivot's value filters and, for the overflow, its columns. */
export type ServerPivotRequestBody = GridAggregateRequest & {
  readonly valueFilters?: GridPivotValueFilters;
  readonly columnScope?: GridPivotColumnScope;
};

/** One answer of a server pivot: an aggregation, with the rows its value filters hid. */
export type ServerPivotResponse = GridAggregateResponse & { readonly hidden?: { readonly rowCount: number } };

/** The pivot as the server is asked for it. */
export interface ServerPivotSource {
  /** One aggregation request; the consumer binds its query (filters, search) and its access rules. */
  readonly aggregate: (
    request: ServerPivotRequestBody,
    options: { readonly signal: AbortSignal },
  ) => Promise<ServerPivotResponse>;
  /** The answer the source holds for a request, without asking; `null` when it holds none. */
  readonly peek?: (request: ServerPivotRequestBody) => ServerPivotResponse | null;
  /** Starts the read of a request for a server render to wait for; `null` once it is held, or when it failed. */
  readonly preload?: (request: ServerPivotRequestBody) => PromiseLike<void> | null;
}

/** One request of the plan: the depth of each axis it groups by, and the request. */
export interface ServerPivotRequest {
  readonly rowDepth: number;
  readonly columnDepth: number;
  readonly request: ServerPivotRequestBody;
}

/** One answer of the plan, read into the grid's model. */
export interface ServerPivotAnswer {
  readonly rowDepth: number;
  readonly columnDepth: number;
  readonly result: ServerAggregateResult;
  /** The rows the value filters hid, as the answer says. */
  readonly hiddenRows: number;
}

/** A server pivot: the pivot, and how many groups the server left out past its group limit. */
export interface ServerPivotResult extends PivotResult {
  readonly serverTruncated: { readonly hiddenGroups: number; readonly hiddenRows: number } | null;
}

/** The outcome of loading a server pivot. */
export type ServerPivotLoadResult =
  | { readonly ok: true; readonly value: ServerPivotResult }
  | { readonly ok: false; readonly issues: readonly string[] };

/** The fields a table offers a pivot: those it may group by, and those it may aggregate. */
export interface PivotFieldSet {
  readonly dimensions: ReadonlySet<string>;
  readonly measures: ReadonlySet<string>;
}

/** How a server pivot is loaded. */
export interface ServerPivotOptions {
  readonly lookup: CurrencyMinorUnitLookup;
  /** The most groups one request asks for. */
  readonly maxGroups?: number;
  /** The fields the configuration is checked against; unchecked when left out. */
  readonly fields?: PivotFieldSet;
}

/** The aggregators a server computes, by name. */
const SERVER_AGGREGATORS: ReadonlySet<string> = new Set(GRID_ANALYTICS_AGGREGATORS);

/** The aggregators whose aggregate of no records is a count of 0; every other one has no value. */
const COUNTING_AGGREGATORS: ReadonlySet<string> = new Set(["count", "distinctCount"]);

/** The part of a pivot answer that tells of the rows its value filters hid. */
const HiddenSchema = GridAnalyticsPivotResultSchema.pick({ hidden: true });

/** A configuration checked against the fields a table offers, and what was left out of it. */
export interface ResolvedPivotConfig {
  readonly config: PivotConfig;
  readonly warnings: readonly PivotWarning[];
}

/** The dimensions of `list` the fields can group by, warning of the others. */
function knownDimensions(list: readonly PivotDimension[], fields: PivotFieldSet, warnings: PivotWarning[]): PivotDimension[] {
  return list.filter((dimension: PivotDimension): boolean => {
    if (fields.dimensions.has(dimension.field)) return true;
    warnings.push({ code: "unknown-field", message: `The pivot has no field "${dimension.field}"; it is left out.` });
    return false;
  });
}

/** A value with only the aggregators a server computes, or `null` (with a warning) when it cannot be shown. */
function knownValue(value: PivotValue, fields: PivotFieldSet, warnings: PivotWarning[]): PivotValue | null {
  if (!fields.measures.has(value.field)) {
    warnings.push({
      code: "not-a-measure",
      message: `The value "${value.id}" reads "${value.field}", which is not a measure field; it is left out.`,
    });
    return null;
  }
  const aggregations = value.aggregations.filter((aggregator: string): boolean => {
    if (SERVER_AGGREGATORS.has(aggregator)) return true;
    warnings.push({
      code: "unknown-aggregator",
      message: `The value "${value.id}" asks for "${aggregator}", which the server does not compute.`,
    });
    return false;
  });
  return aggregations.length === 0 ? null : { ...value, aggregations };
}

/**
 * Checks a configuration against the fields a table offers, as a pivot applies it: an unknown dimension, a value that
 * reads no measure, an aggregator the server does not compute, an order by an aggregate the pivot does not ask for
 * (it orders by key instead) and a value filter on one (or past the row levels) are left out, each with a warning.
 */
export function resolvePivotConfig(config: PivotConfig, fields: PivotFieldSet): ResolvedPivotConfig {
  const warnings: PivotWarning[] = [];
  const values = config.values.flatMap((value: PivotValue): PivotValue[] => {
    const known = knownValue(value, fields, warnings);
    return known === null ? [] : [known];
  });
  /** Whether the pivot asks for `aggregator` of `valueId`. */
  const computes = (valueId: string, aggregator: string): boolean =>
    values.some((value: PivotValue): boolean => value.id === valueId && value.aggregations.includes(aggregator));
  /** The dimensions, each ordered by an aggregate the pivot computes or by key. */
  const ordered = (list: readonly PivotDimension[]): PivotDimension[] =>
    knownDimensions(list, fields, warnings).map((dimension: PivotDimension): PivotDimension => {
      const { sort } = dimension;
      if (sort.by !== "value" || computes(sort.value, sort.aggregator)) return dimension;
      warnings.push({
        code: "unknown-sort-value",
        message: `The dimension "${dimension.field}" sorts by ${sort.value}.${sort.aggregator}, which the pivot does not compute; it sorts by key instead.`,
      });
      return { ...dimension, sort: { by: "key", direction: "asc", nulls: "last" } };
    });
  const rows = ordered(config.rows);
  const columns = ordered(config.columns);
  const valueFilters = config.valueFilters.filter((filter: PivotValueFilter): boolean => {
    const depth = filter.depth ?? rows.length - 1;
    if (computes(filter.value, filter.aggregator) && depth >= 0 && depth < rows.length) return true;
    warnings.push({
      code: "unknown-value-filter",
      message: `A value filter on ${filter.value}.${filter.aggregator} at row level ${String(depth)} is ignored: the pivot does not compute that aggregate at that level.`,
    });
    return false;
  });
  return { config: { ...config, rows, columns, values, valueFilters }, warnings };
}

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
  for (const value of config.values.filter((item: PivotValue): boolean => item.percentOf !== "grand")) {
    warnings.push({
      code: "unknown-aggregator",
      message: `The value "${value.id}" asks for a percentage of the ${value.percentOf} total, which a server pivot does not compute; it uses the grand total.`,
    });
  }
  const firstSeen = [...config.rows, ...config.columns].filter((item: PivotDimension): boolean => item.sort.by === "first-seen");
  for (const dimension of firstSeen) {
    warnings.push({
      code: "unknown-sort-value",
      message: `The dimension "${dimension.field}" sorts in first-seen order, which a server cannot keep; it sorts by key.`,
    });
  }
  const ensured = [...config.rows, ...config.columns].filter((item: PivotDimension): boolean => item.ensureKeys.length > 0);
  for (const dimension of ensured) {
    warnings.push({
      code: "unknown-field",
      message: `The dimension "${dimension.field}" asks for groups with no records, which a server pivot does not add; only the groups with records are shown.`,
    });
  }
  return warnings;
}

/** A value filter as the server takes it; `null` for an aggregator the server does not compute. */
function wireValueFilter(filter: PivotValueFilter, rowLevels: number): GridGroupFilter | null {
  const aggregator = GridAnalyticsAggregatorSchema.safeParse(filter.aggregator);
  if (!aggregator.success) return null;
  return {
    depth: filter.depth ?? rowLevels - 1,
    measure: filter.value,
    aggregator: aggregator.data,
    operator: filter.operator,
    value: filter.operand.toString(),
  };
}

/** The value filters as the server takes them, on the row levels; none without any. */
function wireValueFilters(config: PivotConfig): GridPivotValueFilters | undefined {
  const filters = config.valueFilters.flatMap((filter: PivotValueFilter): GridGroupFilter[] => {
    const wire = wireValueFilter(filter, config.rows.length);
    return wire === null ? [] : [wire];
  });
  if (filters.length === 0 || config.rows.length === 0) return undefined;
  return { levels: config.rows.map((dimension: PivotDimension) => ({ field: dimension.field })), filters };
}

/** The measures of every request. */
function wireMeasures(config: PivotConfig): GridAggregateRequest["measures"] {
  return config.values.map((value: PivotValue) => ({
    id: value.id,
    field: value.field,
    ...(value.weightField === undefined ? {} : { weightField: value.weightField }),
    aggregations: value.aggregations.map((aggregator: string) => ({ aggregator, scale: value.scale, rounding: value.rounding })),
  }));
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
  const measures = wireMeasures(config);
  const valueFilters = wireValueFilters(config);
  const plan: ServerPivotRequest[] = [];
  for (let rowDepth = 0; rowDepth <= config.rows.length; rowDepth += 1) {
    for (let columnDepth = 0; columnDepth <= config.columns.length; columnDepth += 1) {
      // A column-only request groups by the columns, so their sorts apply; otherwise the columns are pivoted.
      const grouped = rowDepth === 0 ? config.columns.slice(0, columnDepth) : config.rows.slice(0, rowDepth);
      plan.push({
        rowDepth,
        columnDepth,
        request: {
          groupBy: grouped.map((dimension: PivotDimension) => ({ field: dimension.field, sort: wireSort(dimension) })),
          pivotBy:
            rowDepth === 0
              ? []
              : config.columns.slice(0, columnDepth).map((dimension: PivotDimension) => ({ field: dimension.field })),
          measures,
          totals: { subtotals: false, grand: rowDepth === 0 && columnDepth === 0 },
          maxGroups,
          ...(valueFilters === undefined ? {} : { valueFilters }),
        },
      });
    }
  }
  return plan;
}

/**
 * The requests of the column that holds the columns past the limit: one per row depth, over the rows of the hidden
 * column leaves only, the first with the total of them all.
 */
export function planServerPivotOverflow(
  config: PivotConfig,
  hidden: readonly PivotAxisNode[],
  maxGroups: number = GRID_AGGREGATE_LIMITS.maxGroups,
): ServerPivotRequest[] {
  if (hidden.length === 0 || config.values.length === 0) return [];
  const measures = wireMeasures(config);
  const valueFilters = wireValueFilters(config);
  const columnScope: GridPivotColumnScope = {
    fields: config.columns.map((dimension: PivotDimension): string => dimension.field),
    paths: hidden.map((leaf: PivotAxisNode): GroupKey[] => [...leaf.path]),
  };
  return Array.from({ length: config.rows.length + 1 }, (_, rowDepth: number): ServerPivotRequest => ({
    rowDepth,
    columnDepth: 0,
    request: {
      groupBy: config.rows
        .slice(0, rowDepth)
        .map((dimension: PivotDimension) => ({ field: dimension.field, sort: wireSort(dimension) })),
      pivotBy: [],
      measures,
      totals: { subtotals: false, grand: rowDepth === 0 },
      maxGroups,
      columnScope,
      ...(valueFilters === undefined ? {} : { valueFilters }),
    },
  }));
}

/** A group's row path and column path, wherever the request put the columns. */
function pathsOf(
  answer: ServerPivotAnswer,
  group: ServerAggregateGroup,
): { readonly row: readonly GroupKey[]; readonly column: readonly GroupKey[] } {
  return answer.rowDepth === 0 && answer.columnDepth > 0
    ? { row: [], column: group.path }
    : { row: group.path, column: group.columnPath };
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

/** A group on one axis: its path and record count. */
interface AxisGroup {
  readonly path: readonly GroupKey[];
  readonly rowCount: number;
}

/** One axis from the answers that group by that axis alone, in the server's order, marking collapsed groups. */
function axisOf(groups: readonly AxisGroup[], dimensions: readonly PivotDimension[], collapsed: ReadonlySet<string>): PivotAxis {
  /** The nodes under `prefix`, of the first of the `remaining` dimensions, and theirs below. */
  const build = (prefix: readonly GroupKey[], remaining: readonly PivotDimension[]): PivotAxisNode[] =>
    remaining.slice(0, 1).flatMap((dimension: PivotDimension): PivotAxisNode[] => {
      const depth = prefix.length;
      const prefixId = groupPathId(prefix);
      return groups
        .filter(
          (group: AxisGroup): boolean => group.path.length === depth + 1 && groupPathId(group.path.slice(0, depth)) === prefixId,
        )
        .map((group: AxisGroup): PivotAxisNode => ({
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
    list.flatMap((node: PivotAxisNode): PivotAxisNode[] =>
      node.collapsed || node.children.length === 0 ? [node] : leavesOf(node.children),
    );
  return { nodes, leaves: leavesOf(nodes) };
}

/** The aggregate of no records: a count of 0 for a counting aggregator, else no value. */
function emptyAggregate(aggregator: string): AggregateValue {
  return COUNTING_AGGREGATORS.has(aggregator) ? { kind: "count", value: 0 } : EMPTY_AGGREGATE;
}

/** A cell's record count and aggregates, as an answer gave them. */
interface AnsweredCell {
  readonly rowCount: number;
  readonly aggregates: readonly ServerAggregateEntry[];
}

/** The cells of a list of answers, by row and column id, the grand total under (`*`, `*`). */
function cellsOf(answers: readonly ServerPivotAnswer[]): Map<string, AnsweredCell> {
  const cells = new Map<string, AnsweredCell>();
  for (const answer of answers) {
    const { total } = answer.result;
    if (total !== null) cells.set(cellKey(null, null), total);
    for (const group of answer.result.groups) {
      const paths = pathsOf(answer, group);
      cells.set(cellKey(idOf(paths.row), idOf(paths.column)), group);
    }
  }
  return cells;
}

/** A cell's aggregate of one value and aggregator, or that of no records when the answers hold none. */
function cellOf(found: AnsweredCell | undefined, value: string, aggregator: string): PivotCell {
  const entry = found?.aggregates.find(
    (item: ServerAggregateEntry): boolean => item.measure === value && item.aggregator === aggregator,
  );
  return { value: entry?.value ?? emptyAggregate(aggregator), rowCount: found?.rowCount ?? 0 };
}

/**
 * Reads the answers of {@link planServerPivot} into a pivot, and those of {@link planServerPivotOverflow} into its
 * overflow column. A cell the server returned no group for holds no records, so its aggregates are those of no
 * records (a count of 0, no sum).
 */
export function serverPivotResult(
  config: PivotConfig,
  answers: readonly ServerPivotAnswer[],
  overflowAnswers: readonly ServerPivotAnswer[] = [],
  warnings: readonly PivotWarning[] = [],
): ServerPivotResult {
  const cells = cellsOf(answers);
  const overflowCells = cellsOf(overflowAnswers);
  const rowGroups: AxisGroup[] = [];
  const columnGroups: AxisGroup[] = [];
  let hiddenGroups = 0;
  let hiddenRows = 0;
  let filteredRows = 0;
  for (const answer of answers) {
    const { truncated } = answer.result;
    hiddenGroups += truncated?.hiddenGroups ?? 0;
    hiddenRows += truncated?.hiddenRows ?? 0;
    if (answer.rowDepth === 0 && answer.columnDepth === 0) filteredRows = answer.hiddenRows;
    for (const group of answer.result.groups) {
      const paths = pathsOf(answer, group);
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
  const measures: PivotMeasureColumn[] = config.values.flatMap((value: PivotValue): PivotMeasureColumn[] =>
    value.aggregations.map((aggregator: string): PivotMeasureColumn => ({ value: value.id, aggregator, label: value.label })),
  );

  /** How many records a cell holds. */
  const count = (rowId: string | null, columnId: string | null): number => cells.get(cellKey(rowId, columnId))?.rowCount ?? 0;
  const hiddenRecords = hidden.reduce((sum: number, leaf: PivotAxisNode): number => sum + count(null, leaf.id), 0);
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
  const truncationWarnings: PivotWarning[] =
    truncation === null
      ? []
      : [
          {
            code: "columns-truncated",
            message: `The pivot has ${String(truncation.totalColumns)} columns; ${String(truncation.hiddenColumns)} past the limit of ${String(truncation.limit)} are summed in the overflow column (${String(hiddenRecords)} records).`,
          },
        ];
  const included = count(null, null);
  return {
    config: { ...config, filters: [] },
    rows,
    columns: { nodes: allColumns.nodes, leaves: shown },
    measures,
    cell: (rowId: string | null, columnId: string | null, value: string, aggregator: string): PivotCell =>
      cellOf(cells.get(cellKey(rowId, columnId)), value, aggregator),
    count,
    overflow: (rowId: string | null, value: string, aggregator: string): PivotCell => {
      const found = overflowCells.get(cellKey(rowId, null));
      const rowCount = hidden.reduce((sum: number, leaf: PivotAxisNode): number => sum + count(rowId, leaf.id), 0);
      return found === undefined ? { value: EMPTY_AGGREGATE, rowCount } : cellOf(found, value, aggregator);
    },
    truncation,
    counts: { input: included + filteredRows, filteredOut: 0, hiddenByValueFilter: filteredRows, included },
    warnings: [...warnings, ...unsupported(config), ...truncationWarnings],
    serverTruncated: hiddenGroups === 0 ? null : { hiddenGroups, hiddenRows },
  };
}

/** One request of a round, and what the source answered it with. */
interface AnsweredStep {
  readonly step: ServerPivotRequest;
  readonly response: ServerPivotResponse;
}

/** The outcome of reading the answers of one round. */
type RoundRead =
  | { readonly ok: true; readonly answers: readonly ServerPivotAnswer[] }
  | { readonly ok: false; readonly issues: string[] };

/** Reads one round's responses, in the plan's order; an answer that does not parse gives its issues. */
function readRound(responses: readonly AnsweredStep[], lookup: CurrencyMinorUnitLookup, offset: number): RoundRead {
  const answers: ServerPivotAnswer[] = [];
  const issues: string[] = [];
  responses.forEach(({ step, response }: AnsweredStep, index: number): void => {
    const read = readGridAggregateResponse(response, lookup);
    const hidden = HiddenSchema.safeParse({ hidden: response.hidden });
    /** Keeps the issues of the answer, named by its place in the load. */
    const fail = (found: readonly string[]): void => {
      issues.push(...found.map((issue: string): string => `Request ${String(offset + index + 1)}: ${issue}`));
    };
    if (!read.ok) {
      fail(read.issues);
    } else if (!hidden.success) {
      fail(hidden.error.issues.map((issue) => `${issue.path.join(".")}: ${issue.message}`));
    } else {
      answers.push({
        rowDepth: step.rowDepth,
        columnDepth: step.columnDepth,
        result: read.value,
        hiddenRows: hidden.data.hidden?.rowCount ?? 0,
      });
    }
  });
  return issues.length > 0 ? { ok: false, issues } : { ok: true, answers };
}

/** The configuration a load works out, and the warnings of what checking it left out. */
function checked(config: PivotConfig, options: ServerPivotOptions): ResolvedPivotConfig {
  return options.fields === undefined ? { config, warnings: [] } : resolvePivotConfig(config, options.fields);
}

/** The pivot of a round's answers, and the overflow plan it needs (none when every column shows). */
function firstRound(
  resolved: ResolvedPivotConfig,
  answers: readonly ServerPivotAnswer[],
  maxGroups: number | undefined,
): { readonly result: ServerPivotResult; readonly overflow: ServerPivotRequest[] } {
  const result = serverPivotResult(resolved.config, answers, [], resolved.warnings);
  const all = axisOf(
    answers.flatMap((answer: ServerPivotAnswer): AxisGroup[] =>
      answer.rowDepth === 0 && answer.columnDepth > 0
        ? answer.result.groups.map((group: ServerAggregateGroup): AxisGroup => ({ path: group.path, rowCount: group.rowCount }))
        : [],
    ),
    resolved.config.columns,
    new Set(resolved.config.collapsed.columns),
  );
  const hidden = all.leaves.slice(resolved.config.maxColumns);
  return { result, overflow: planServerPivotOverflow(resolved.config, hidden, maxGroups) };
}

/**
 * Runs the plan through `source` (in parallel), checks every answer, and reads them into a pivot; when columns are past
 * the limit, a second round asks for their aggregates. An answer that does not parse fails the whole load with its
 * issues; an abort rejects with the signal's reason.
 */
export async function loadServerPivot(
  source: ServerPivotSource,
  config: PivotConfig,
  options: ServerPivotOptions & { readonly signal: AbortSignal },
): Promise<ServerPivotLoadResult> {
  const resolved = checked(config, options);
  const plan = planServerPivot(resolved.config, options.maxGroups);
  /** The responses of a list of requests, asked together. */
  const ask = (steps: readonly ServerPivotRequest[]): Promise<AnsweredStep[]> =>
    Promise.all(
      steps.map(async (step: ServerPivotRequest): Promise<AnsweredStep> => ({
        step,
        response: await source.aggregate(step.request, { signal: options.signal }),
      })),
    );
  const first = readRound(await ask(plan), options.lookup, 0);
  if (!first.ok) return { ok: false, issues: first.issues };
  const { result, overflow } = firstRound(resolved, first.answers, options.maxGroups);
  if (overflow.length === 0) return { ok: true, value: result };
  const second = readRound(await ask(overflow), options.lookup, plan.length);
  if (!second.ok) return { ok: false, issues: second.issues };
  return { ok: true, value: serverPivotResult(resolved.config, first.answers, second.answers, resolved.warnings) };
}

/** The responses `source` holds for every step, or `null` when it holds one of them not. */
function peekRound(source: ServerPivotSource, steps: readonly ServerPivotRequest[]): AnsweredStep[] | null {
  const held: AnsweredStep[] = [];
  for (const step of steps) {
    const response = source.peek?.(step.request) ?? null;
    if (response === null) return null;
    held.push({ step, response });
  }
  return held;
}

/**
 * The pivot from what `source` holds, without asking: during a render, on the server and in the first render in the
 * browser. `null` when the source cannot peek or does not hold every answer.
 */
export function peekServerPivot(
  source: ServerPivotSource,
  config: PivotConfig,
  options: ServerPivotOptions,
): ServerPivotLoadResult | null {
  const resolved = checked(config, options);
  const plan = planServerPivot(resolved.config, options.maxGroups);
  const responses = peekRound(source, plan);
  if (responses === null) return null;
  const first = readRound(responses, options.lookup, 0);
  if (!first.ok) return { ok: false, issues: first.issues };
  const { result, overflow } = firstRound(resolved, first.answers, options.maxGroups);
  if (overflow.length === 0) return { ok: true, value: result };
  const held = peekRound(source, overflow);
  if (held === null) return null;
  const second = readRound(held, options.lookup, plan.length);
  if (!second.ok) return { ok: false, issues: second.issues };
  return { ok: true, value: serverPivotResult(resolved.config, first.answers, second.answers, resolved.warnings) };
}

/** The preloads on their way, by source and configuration, so a render that asks again waits for the same one. */
const PRELOADING = new WeakMap<ServerPivotSource, Map<string, Promise<void>>>();

/** Waits for every preload of `steps`. */
async function preloadRound(
  preload: NonNullable<ServerPivotSource["preload"]>,
  steps: readonly ServerPivotRequest[],
): Promise<void> {
  await Promise.all(steps.map((step: ServerPivotRequest) => preload(step.request)));
}

/**
 * Starts reading every answer of the pivot for a server render to wait for, the overflow round once the first says
 * which columns are past the limit. `null` when the source cannot preload, holds every answer already, or the pivot
 * needs none.
 */
export function preloadServerPivot(
  source: ServerPivotSource,
  config: PivotConfig,
  options: ServerPivotOptions,
): Promise<void> | null {
  const { preload } = source;
  if (preload === undefined || config.values.length === 0 || peekServerPivot(source, config, options) !== null) {
    return null;
  }
  const key = JSON.stringify(config);
  const started = PRELOADING.get(source) ?? new Map<string, Promise<void>>();
  PRELOADING.set(source, started);
  const held = started.get(key);
  if (held !== undefined) return held;
  const resolved = checked(config, options);
  const plan = planServerPivot(resolved.config, options.maxGroups);
  const loading = (async (): Promise<void> => {
    await preloadRound(preload, plan);
    const responses = peekRound(source, plan);
    const first = responses === null ? null : readRound(responses, options.lookup, 0);
    if (first?.ok === true) await preloadRound(preload, firstRound(resolved, first.answers, options.maxGroups).overflow);
  })().finally((): void => void started.delete(key));
  started.set(key, loading);
  return loading;
}
