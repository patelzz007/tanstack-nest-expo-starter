// The pivot engine: records into a cross-tab of row groups by column groups, with any number of values, several
// aggregations per value, row, column and grand totals, sorting, filtering, collapsed groups and a column limit.
// It is its own module, not a grouping option: it builds the row axis and the column axis with `groupRows`, then
// computes each cell from the records it holds (never from other cells). Nothing is ever dropped silently: records
// removed by a filter, hidden by a value filter, or in columns past the limit are all counted, and the records of
// the columns past the limit are still aggregated, per row, in an explicit overflow cell.

import { itemAt } from "../../list/item-at";
import { mapValue, requireMapValue } from "../../list/map-value";
import { computeAggregate, type AggregationRequest } from "../aggregation/aggregate";
import { EMPTY_AGGREGATE, type AggregateValue } from "../aggregation/aggregate-value";
import { sumOfSample } from "../aggregation/aggregators";
import { classifyMeasure, sampleMeasure, type ClassifiedMeasure, type GridMeasureSource } from "../aggregation/measure";
import { DEFAULT_AGGREGATOR_REGISTRY, type AggregatorRegistry } from "../aggregation/registry";
import { GridDecimal } from "../decimal/decimal";
import { groupKeyToken, toGroupKey, type GroupKey, type GroupKeyInput } from "../grouping/group-key";
import {
  groupRows,
  type GroupHavingFilter,
  type GroupLevel,
  type GroupMeasureSpec,
  type GroupNode,
  type GroupSort,
} from "../grouping/group-rows";
import type { PivotConfig, PivotDimension, PivotFilter, PivotValue, PivotValueFilter } from "./pivot-config";

/**
 * A field a pivot can use: as a dimension (it has `dimension`, the key a record falls under) and as a value (it has
 * `measure`, how its cells are read). The ids are the configuration's field names.
 */
export interface PivotField<TRow> {
  readonly id: string;
  readonly dimension?: (row: TRow) => GroupKeyInput;
  readonly measure?: GridMeasureSource<TRow>;
}

/** The fields of the records, and the aggregators the pivot may use. */
export interface PivotOptions<TRow> {
  readonly fields: readonly PivotField<TRow>[];
  readonly registry?: AggregatorRegistry;
}

/** A group on the row or column axis. A collapsed group is drawn as a leaf, with its subtotals. */
export interface PivotAxisNode {
  readonly id: string;
  readonly field: string;
  readonly key: GroupKey;
  readonly path: readonly GroupKey[];
  readonly depth: number;
  readonly rowCount: number;
  readonly collapsed: boolean;
  readonly children: readonly PivotAxisNode[];
}

/** One axis: its group tree, and its leaves in display order (collapsed groups count as leaves). */
export interface PivotAxis {
  readonly nodes: readonly PivotAxisNode[];
  readonly leaves: readonly PivotAxisNode[];
}

/** One value-and-aggregation pair each cell shows, in configuration order. */
export interface PivotMeasureColumn {
  readonly value: string;
  readonly aggregator: string;
  readonly label?: string;
}

/** A cell: its aggregate, and how many records it holds. */
export interface PivotCell {
  readonly value: AggregateValue;
  readonly rowCount: number;
}

/** The column limit's effect: how many leaf columns there were, how many are shown, and the records past it. */
export interface PivotTruncation {
  readonly limit: number;
  readonly totalColumns: number;
  readonly shownColumns: number;
  readonly hiddenColumns: number;
  readonly hiddenRecords: number;
}

/**
 * Where every input record went. `input` = `filteredOut` + `hiddenByValueFilter` + `included`, and the cells of the
 * row leaves by the shown column leaves hold `included` minus the truncation's `hiddenRecords`.
 */
export interface PivotCounts {
  readonly input: number;
  readonly filteredOut: number;
  readonly hiddenByValueFilter: number;
  readonly included: number;
}

/** Something in the configuration the pivot ignored, rather than failing. */
export interface PivotWarning {
  readonly code:
    | "unknown-field"
    | "not-a-dimension"
    | "not-a-measure"
    | "unknown-aggregator"
    | "unknown-sort-value"
    | "unknown-value-filter"
    | "columns-truncated";
  readonly message: string;
}

/**
 * The pivot. Cells are computed on demand and remembered. A `null` row id means every row (the column totals), and a
 * `null` column id every column (the row totals); `cell(null, null, …)` is the grand total. An unknown id holds no
 * records.
 */
export interface PivotResult {
  /** The configuration as applied: what referred to unknown fields, values or aggregators is left out. */
  readonly config: PivotConfig;
  readonly rows: PivotAxis;
  /** The column axis; `leaves` holds only the columns within the limit. */
  readonly columns: PivotAxis;
  readonly measures: readonly PivotMeasureColumn[];
  readonly cell: (rowId: string | null, columnId: string | null, value: string, aggregator: string) => PivotCell;
  /** How many records a cell holds. */
  readonly count: (rowId: string | null, columnId: string | null) => number;
  /** The aggregate of a row's records in the columns past the limit (an `empty` cell when nothing is past it). */
  readonly overflow: (rowId: string | null, value: string, aggregator: string) => PivotCell;
  readonly truncation: PivotTruncation | null;
  readonly counts: PivotCounts;
  readonly warnings: readonly PivotWarning[];
}

/** Thrown when two fields share an id: a configuration could not tell them apart. */
export class DuplicatePivotFieldError extends Error {
  public readonly fieldId: string;

  /** Names the id that was used twice. */
  public constructor(fieldId: string) {
    super(`Two pivot fields share the id "${fieldId}". Give each field an id of its own.`);
    this.name = "DuplicatePivotFieldError";
    this.fieldId = fieldId;
  }
}

/** A configured value with its measure and its requests. */
interface ResolvedValue<TRow> {
  readonly config: PivotValue;
  readonly measure: GridMeasureSource<TRow>;
  readonly requests: readonly AggregationRequest[];
}

/** A dimension with the key reader of its field. */
interface ResolvedDimension<TRow> {
  readonly config: PivotDimension;
  readonly read: (row: TRow) => GroupKeyInput;
}

/** The configuration checked against the fields and the registry. */
interface ResolvedConfig<TRow> {
  readonly rows: readonly ResolvedDimension<TRow>[];
  readonly columns: readonly ResolvedDimension<TRow>[];
  readonly values: readonly ResolvedValue<TRow>[];
  readonly filters: readonly { readonly config: PivotFilter; readonly read: (row: TRow) => GroupKeyInput }[];
  readonly valueFilters: readonly PivotValueFilter[];
}

/** The fields by id; two with one id throw. */
function indexFields<TRow>(fields: readonly PivotField<TRow>[]): Map<string, PivotField<TRow>> {
  const byId = new Map<string, PivotField<TRow>>();
  for (const field of fields) {
    if (byId.has(field.id)) {
      throw new DuplicatePivotFieldError(field.id);
    }
    byId.set(field.id, field);
  }
  return byId;
}

/** The key reader of a dimension field, or a warning when the field is unknown or cannot be a dimension. */
function dimensionReader<TRow>(
  fields: ReadonlyMap<string, PivotField<TRow>>,
  fieldId: string,
  warnings: PivotWarning[],
): ((row: TRow) => GroupKeyInput) | null {
  const field = fields.get(fieldId);
  if (field === undefined) {
    warnings.push({ code: "unknown-field", message: `The pivot has no field "${fieldId}"; it is left out.` });
    return null;
  }
  if (field.dimension === undefined) {
    warnings.push({ code: "not-a-dimension", message: `The field "${fieldId}" cannot group records; it is left out.` });
    return null;
  }
  return field.dimension;
}

/** The value with only the aggregators the registry knows, or `null` (with a warning) when it cannot be shown. */
function resolveValue<TRow>(
  value: PivotValue,
  fields: ReadonlyMap<string, PivotField<TRow>>,
  registry: AggregatorRegistry,
  warnings: PivotWarning[],
): ResolvedValue<TRow> | null {
  const field = fields.get(value.field);
  const measure = field?.measure;
  if (measure === undefined) {
    const code = field === undefined ? "unknown-field" : "not-a-measure";
    warnings.push({
      code,
      message: `The value "${value.id}" reads "${value.field}", which is not a measure field; it is left out.`,
    });
    return null;
  }
  const aggregations = value.aggregations.filter((aggregator) => {
    const known = registry.get(aggregator) !== undefined;
    if (!known) {
      warnings.push({
        code: "unknown-aggregator",
        message: `The value "${value.id}" asks for "${aggregator}", which is not registered.`,
      });
    }
    return known;
  });
  if (aggregations.length === 0) {
    return null;
  }
  const config = { ...value, aggregations };
  const requests = aggregations.map((aggregator) => ({ aggregator, scale: value.scale, rounding: value.rounding }));
  return { config, measure, requests };
}

/** Checks a configuration against the fields and the registry, leaving out (with a warning) what it cannot use. */
function resolveConfig<TRow>(
  config: PivotConfig,
  fields: ReadonlyMap<string, PivotField<TRow>>,
  registry: AggregatorRegistry,
  warnings: PivotWarning[],
): ResolvedConfig<TRow> {
  const values = config.values.flatMap((value) => {
    const resolved = resolveValue(value, fields, registry, warnings);
    return resolved === null ? [] : [resolved];
  });
  const computes = (valueId: string, aggregator: string): boolean =>
    values.some((value) => value.config.id === valueId && value.config.aggregations.includes(aggregator));
  const dimensions = (list: readonly PivotDimension[]): ResolvedDimension<TRow>[] =>
    list.flatMap((dimension) => {
      const read = dimensionReader(fields, dimension.field, warnings);
      if (read === null) {
        return [];
      }
      if (dimension.sort.by === "value" && !computes(dimension.sort.value, dimension.sort.aggregator)) {
        warnings.push({
          code: "unknown-sort-value",
          message: `The dimension "${dimension.field}" sorts by ${dimension.sort.value}.${dimension.sort.aggregator}, which the pivot does not compute; it sorts by key instead.`,
        });
        return [{ config: { ...dimension, sort: { by: "key", direction: "asc", nulls: "last" } }, read }];
      }
      return [{ config: dimension, read }];
    });
  const rows = dimensions(config.rows);
  const columns = dimensions(config.columns);
  const filters = config.filters.flatMap((filter) => {
    const read = dimensionReader(fields, filter.field, warnings);
    return read === null ? [] : [{ config: filter, read }];
  });
  const valueFilters = config.valueFilters.filter((filter) => {
    const depth = filter.depth ?? rows.length - 1;
    const applies = computes(filter.value, filter.aggregator) && depth >= 0 && depth < rows.length;
    if (!applies) {
      warnings.push({
        code: "unknown-value-filter",
        message: `A value filter on ${filter.value}.${filter.aggregator} at row level ${String(depth)} is ignored: the pivot does not compute that aggregate at that level.`,
      });
    }
    return applies;
  });
  return { rows, columns, values, filters, valueFilters };
}

/** The grouping sort of a dimension's sort. */
function groupSortOf(dimension: PivotDimension): GroupSort {
  const { sort } = dimension;
  switch (sort.by) {
    case "key":
      return { by: "key", direction: sort.direction, nulls: sort.nulls };
    case "value":
      return { by: "aggregate", measure: sort.value, aggregator: sort.aggregator, direction: sort.direction };
    case "first-seen":
      return sort;
  }
}

/** The grouping levels of an axis. */
function levelsOf<TRow>(dimensions: readonly ResolvedDimension<TRow>[]): GroupLevel<TRow>[] {
  return dimensions.map((dimension) => ({
    field: dimension.config.field,
    key: dimension.read,
    sort: groupSortOf(dimension.config),
    ensureKeys: dimension.config.ensureKeys,
  }));
}

/** Whether a record passes every record filter. */
function passesFilters<TRow>(row: TRow, filters: ResolvedConfig<TRow>["filters"]): boolean {
  return filters.every((filter) => {
    const token = groupKeyToken(toGroupKey(filter.read(row)));
    const { include, exclude } = filter.config;
    const included = include === undefined || include.some((key) => groupKeyToken(key) === token);
    return included && !exclude.some((key) => groupKeyToken(key) === token);
  });
}

/** An axis tree from a group tree, marking the collapsed groups. */
function toAxisNodes<TRow>(groups: readonly GroupNode<TRow>[], collapsed: ReadonlySet<string>): PivotAxisNode[] {
  return groups.map((group) => ({
    id: group.id,
    field: group.field,
    key: group.key,
    path: group.path,
    depth: group.depth,
    rowCount: group.rowCount,
    collapsed: collapsed.has(group.id),
    children: toAxisNodes(group.children, collapsed),
  }));
}

/** The leaves of an axis in display order: a collapsed group, or one with no children, is a leaf. */
function leavesOf(nodes: readonly PivotAxisNode[]): PivotAxisNode[] {
  return nodes.flatMap((node) => (node.collapsed || node.children.length === 0 ? [node] : leavesOf(node.children)));
}

/** Every node of a group tree, depth first. */
function everyGroup<TRow>(groups: readonly GroupNode<TRow>[]): GroupNode<TRow>[] {
  return groups.flatMap((group) => [group, ...everyGroup(group.children)]);
}

/** The memo key of a cell's row and column. Group ids are JSON arrays, so `*` (every row or column) cannot clash. */
function cellKey(rowId: string | null, columnId: string | null): string {
  return `${rowId ?? "*"}\u0000${columnId ?? "*"}`;
}

/**
 * Pivots `rows` by `config`. Fields with one id throw {@link DuplicatePivotFieldError}; everything else the pivot
 * cannot use (an unknown field, a field that is not a dimension or a measure, an unregistered aggregator, a sort or
 * value filter on an aggregate it does not compute) is left out with a warning, and the columns past
 * `config.maxColumns` are reported in `truncation`, with their records still counted and aggregated in `overflow`.
 */
export function pivotRows<TRow>(rows: readonly TRow[], config: PivotConfig, options: PivotOptions<TRow>): PivotResult {
  const warnings: PivotWarning[] = [];
  const registry = options.registry ?? DEFAULT_AGGREGATOR_REGISTRY;
  const resolved = resolveConfig(config, indexFields(options.fields), registry, warnings);
  const measures: GroupMeasureSpec<TRow>[] = resolved.values.map((value) => ({
    measure: { ...value.measure, id: value.config.id },
    aggregations: value.requests,
  }));

  const filtered = rows.filter((row) => passesFilters(row, resolved.filters));
  const having: GroupHavingFilter[] = resolved.valueFilters.map((filter) => ({
    depth: filter.depth,
    measure: filter.value,
    aggregator: filter.aggregator,
    operator: filter.operator,
    value: filter.operand,
  }));
  const rowLevels = levelsOf(resolved.rows);
  const screened = having.length === 0 ? null : groupRows(filtered, { levels: rowLevels, measures, having, registry });
  const visible =
    screened === null
      ? filtered
      : everyGroup(screened.groups)
          .filter((group) => group.children.length === 0)
          .flatMap((group) => group.members.map((member) => member.row));

  const classified = new Map<string, ClassifiedMeasure>(
    measures.map((spec) => [spec.measure.id, classifyMeasure(visible, spec.measure)]),
  );
  const visibleMeasures = measures.map((spec) => ({
    ...spec,
    classified: requireMapValue(classified, spec.measure.id, "Value"),
  }));
  const rowTree = groupRows(visible, { levels: rowLevels, measures: visibleMeasures, registry });
  const columnTree = groupRows(visible, { levels: levelsOf(resolved.columns), measures: visibleMeasures, registry });
  const rowNodes = toAxisNodes(rowTree.groups, new Set(config.collapsed.rows));
  const columnNodes = toAxisNodes(columnTree.groups, new Set(config.collapsed.columns));
  const columnLeaves = leavesOf(columnNodes);
  const shownLeaves = columnLeaves.slice(0, config.maxColumns);
  const hiddenLeaves = columnLeaves.slice(config.maxColumns);
  const hiddenRecords = hiddenLeaves.reduce((total, leaf) => total + leaf.rowCount, 0);
  const truncation: PivotTruncation | null =
    hiddenLeaves.length === 0
      ? null
      : {
          limit: config.maxColumns,
          totalColumns: columnLeaves.length,
          shownColumns: shownLeaves.length,
          hiddenColumns: hiddenLeaves.length,
          hiddenRecords,
        };
  if (truncation !== null) {
    warnings.push({
      code: "columns-truncated",
      message: `The pivot has ${String(truncation.totalColumns)} columns; ${String(truncation.hiddenColumns)} past the limit of ${String(truncation.limit)} are summed in the overflow column (${String(hiddenRecords)} records).`,
    });
  }

  const rowMembers = new Map(everyGroup(rowTree.groups).map((group) => [group.id, group.rowIndexes]));
  const columnPaths = new Map<number, string[]>();
  const columnDepths = new Map<string, number>();
  const columnPositions = new Map<string, number>();
  const columnsByDepth = new Map<number, string[]>();
  for (const group of everyGroup(columnTree.groups)) {
    columnDepths.set(group.id, group.depth);
    const peers = columnsByDepth.get(group.depth);
    columnPositions.set(group.id, peers === undefined ? 0 : peers.length);
    if (peers === undefined) {
      columnsByDepth.set(group.depth, [group.id]);
    } else {
      peers.push(group.id);
    }
    for (const index of group.rowIndexes) {
      const path = columnPaths.get(index);
      if (path === undefined) {
        columnPaths.set(index, [group.id]);
      } else {
        path.push(group.id);
      }
    }
  }
  const hiddenColumnIds = new Set(hiddenLeaves.map((leaf) => leaf.id));
  const allIndexes = visible.map((_, index) => index);
  const percentBases = new Map(resolved.values.map((value) => [value.config.id, value.config.percentOf]));

  const indexCache = new Map<string, readonly number[]>();
  /** The records of a row group within a column group. */
  const indexesOf = (rowId: string | null, columnId: string | null): readonly number[] => {
    const key = cellKey(rowId, columnId);
    const cached = indexCache.get(key);
    if (cached !== undefined) {
      return cached;
    }
    const inRow = rowId === null ? allIndexes : mapValue(rowMembers, rowId, []);
    const depth = columnId === null ? -1 : mapValue(columnDepths, columnId, -1);
    const indexes =
      columnId === null
        ? inRow
        : inRow.filter((index) => depth >= 0 && itemAt(mapValue(columnPaths, index, []), depth, "") === columnId);
    indexCache.set(key, indexes);
    return indexes;
  };

  const sumCache = new Map<string, GridDecimal>();
  /** The exact sum of a value over a cell's records (zero for a category value). */
  const sumOf = (rowId: string | null, columnId: string | null, value: string): GridDecimal => {
    const key = `${cellKey(rowId, columnId)}\u0000${value}`;
    const cached = sumCache.get(key);
    if (cached !== undefined) {
      return cached;
    }
    const sample = sampleMeasure(requireMapValue(classified, value, "Value"), indexesOf(rowId, columnId));
    const sum = sample.kind === "category" ? GridDecimal.zero() : sumOfSample(sample);
    sumCache.set(key, sum);
    return sum;
  };

  const prefixCache = new Map<string, readonly GridDecimal[]>();
  /** The total of the cells before this one in its row, at its column depth: what a running total starts from. */
  const precedingOf = (rowId: string | null, columnId: string | null, value: string): GridDecimal | undefined => {
    if (columnId === null) {
      return undefined;
    }
    const depth = mapValue(columnDepths, columnId, -1);
    const key = `${rowId ?? "*"}\u0000${String(depth)}\u0000${value}`;
    let prefix = prefixCache.get(key);
    if (prefix === undefined) {
      let running = GridDecimal.zero();
      prefix = mapValue(columnsByDepth, depth, []).map((peer) => {
        const before = running;
        running = running.plus(sumOf(rowId, peer, value));
        return before;
      });
      prefixCache.set(key, prefix);
    }
    return itemAt(prefix, mapValue(columnPositions, columnId, 0), GridDecimal.zero());
  };

  /** Aggregates `value` with `aggregator` over the records at `indexes`, in the cell's context. */
  const aggregateCell = (
    indexes: readonly number[],
    rowId: string | null,
    columnId: string | null,
    value: string,
    aggregator: string,
  ): PivotCell => {
    const resolvedValue = resolved.values.find((candidate) => candidate.config.id === value);
    const request = resolvedValue?.requests.find((candidate) => candidate.aggregator === aggregator);
    if (request === undefined) {
      return { value: EMPTY_AGGREGATE, rowCount: indexes.length };
    }
    const measure = requireMapValue(classified, value, "Value");
    const base = mapValue(percentBases, value, "grand");
    const baseTotal =
      base === "row" ? sumOf(rowId, null, value) : base === "column" ? sumOf(null, columnId, value) : sumOf(null, null, value);
    const context = { grandTotal: baseTotal, precedingTotal: precedingOf(rowId, columnId, value) };
    return { value: computeAggregate(sampleMeasure(measure, indexes), request, { registry, context }), rowCount: indexes.length };
  };

  const cellCache = new Map<string, PivotCell>();
  const cell = (rowId: string | null, columnId: string | null, value: string, aggregator: string): PivotCell => {
    const key = `${cellKey(rowId, columnId)}\u0000${value}\u0000${aggregator}`;
    const cached = cellCache.get(key);
    if (cached !== undefined) {
      return cached;
    }
    const computed = aggregateCell(indexesOf(rowId, columnId), rowId, columnId, value, aggregator);
    cellCache.set(key, computed);
    return computed;
  };

  const overflow = (rowId: string | null, value: string, aggregator: string): PivotCell => {
    const indexes = indexesOf(rowId, null).filter((index) =>
      mapValue(columnPaths, index, []).some((id) => hiddenColumnIds.has(id)),
    );
    return aggregateCell(indexes, rowId, null, value, aggregator);
  };

  const effectiveConfig: PivotConfig = {
    ...config,
    rows: resolved.rows.map((dimension) => dimension.config),
    columns: resolved.columns.map((dimension) => dimension.config),
    values: resolved.values.map((value) => value.config),
    filters: resolved.filters.map((filter) => filter.config),
    valueFilters: [...resolved.valueFilters],
  };

  return {
    config: effectiveConfig,
    rows: { nodes: rowNodes, leaves: leavesOf(rowNodes) },
    columns: { nodes: columnNodes, leaves: shownLeaves },
    measures: resolved.values.flatMap((value) =>
      value.config.aggregations.map((aggregator) => ({ value: value.config.id, aggregator, label: value.config.label })),
    ),
    cell,
    count: (rowId, columnId): number => indexesOf(rowId, columnId).length,
    overflow,
    truncation,
    counts: {
      input: rows.length,
      filteredOut: rows.length - filtered.length,
      hiddenByValueFilter: filtered.length - visible.length,
      included: visible.length,
    },
    warnings,
  };
}
