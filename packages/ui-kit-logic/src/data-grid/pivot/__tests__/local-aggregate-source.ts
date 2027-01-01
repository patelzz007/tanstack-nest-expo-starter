// The in-memory adapter of the server-aggregation port: it answers a GridAggregateRequest by grouping the records
// it holds with the grid's grouping, as a server answers. A test double for the pivot tests only: the kit never
// aggregates in the browser, and a real server implements the same port over its database.

import type { AggregateEntryWire, GridAggregateRequest, GridAggregateResponse } from "@repo/contracts";

import type { AggregateEntry } from "../../aggregation/aggregate-value";
import type { GridMeasureSource } from "../../aggregation/measure";
import type { AggregatorRegistry } from "../../aggregation/registry";
import { toWireAggregateValue, type GridAggregateSource } from "../../aggregation/server";
import type { GroupKeyInput } from "../../grouping/group-key";
import { groupRows, type GroupLevel, type GroupNode, type GroupSort } from "../../grouping/group-rows";

/** A field the local source can group by (`dimension`) or aggregate (`measure`). */
export interface LocalAggregateField<TRow> {
  readonly id: string;
  readonly dimension?: (row: TRow) => GroupKeyInput;
  readonly measure?: GridMeasureSource<TRow>;
}

/** The local source's fields, query filter and aggregators. */
export interface LocalAggregateSourceOptions<TRow, TQuery> {
  readonly fields: readonly LocalAggregateField<TRow>[];
  /** Whether a record matches the query; every record matches when omitted. */
  readonly matches?: (row: TRow, query: TQuery) => boolean;
  readonly registry?: AggregatorRegistry;
}

/** The grouping sort of a wire sort. */
function sortOf(sort: GridAggregateRequest["groupBy"][number]["sort"]): GroupSort {
  return sort.by === "key"
    ? { by: "key", direction: sort.direction, nulls: sort.nulls }
    : { by: "aggregate", measure: sort.measure, aggregator: sort.aggregator, direction: sort.direction };
}

/** The wire entries of a list of aggregates. */
function wireEntries(aggregates: readonly AggregateEntry[]): AggregateEntryWire[] {
  return aggregates.map((entry) => ({
    measure: entry.measure,
    aggregator: entry.aggregator,
    value: toWireAggregateValue(entry.value),
  }));
}

/**
 * The in-memory {@link GridAggregateSource} over `rows`. Grouping levels and pivot columns on fields it does not
 * know are left out; a measure on such a field gives `unsupported-measure` errors (and counts of zero), so the
 * response still answers every measure asked for.
 */
export function createLocalAggregateSource<TRow, TQuery>(
  rows: readonly TRow[],
  options: LocalAggregateSourceOptions<TRow, TQuery>,
): GridAggregateSource<TQuery> {
  const fields = new Map(options.fields.map((field) => [field.id, field]));
  // A measure on a field the source does not know reads nothing, so its aggregates say it does not apply.
  const unknownField: GridMeasureSource<TRow> = { kind: "category", read: (): null => null };
  const levelOf = (field: string, sort: GroupSort): GroupLevel<TRow>[] => {
    const dimension = fields.get(field)?.dimension;
    return dimension === undefined ? [] : [{ field, key: dimension, sort }];
  };
  return {
    aggregate: async (query, request, { signal }): Promise<GridAggregateResponse> => {
      signal.throwIfAborted();
      const { matches } = options;
      const matching = matches === undefined ? rows : rows.filter((row) => matches(row, query));
      const rowLevels = request.groupBy.flatMap((level) => levelOf(level.field, sortOf(level.sort)));
      const columnLevels = request.pivotBy.flatMap((level) => levelOf(level.field, { by: "key" }));
      const result = groupRows(matching, {
        levels: [...rowLevels, ...columnLevels],
        measures: request.measures.map((measure) => ({
          measure: { ...(fields.get(measure.field)?.measure ?? unknownField), id: measure.id },
          aggregations: measure.aggregations,
        })),
        registry: options.registry,
      });
      const flatten = (nodes: readonly GroupNode<TRow>[]): GroupNode<TRow>[] =>
        nodes.flatMap((node) => {
          const below = flatten(node.children);
          return request.totals.subtotals || node.children.length === 0 ? [node, ...below] : below;
        });
      const all = flatten(result.groups);
      const dropped = all.slice(request.maxGroups);
      return {
        groups: all.slice(0, request.maxGroups).map((node) => ({
          path: node.path.slice(0, rowLevels.length),
          columnPath: node.path.slice(rowLevels.length),
          rowCount: node.rowCount,
          aggregates: wireEntries(node.aggregates),
        })),
        total: request.totals.grand
          ? { rowCount: result.total.rowCount, aggregates: wireEntries(result.total.aggregates) }
          : null,
        truncated:
          dropped.length === 0
            ? null
            : { hiddenGroups: dropped.length, hiddenRows: dropped.reduce((sum, node) => sum + node.rowCount, 0) },
      };
    },
  };
}
