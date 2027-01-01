"use client";

// The read side of a grouped DataTable: the table's rows, the grouping state and the measures in; the group tree,
// its grand total and the lines to draw out. The tree is the domain's `groupRows` (exact, stable ids, null and empty
// buckets, `having` with counts), never TanStack's grouped row model, whose float aggregation functions would compute
// the same numbers a second time, less exactly.
//
// Performance (spec §13.5): the tree is computed once per (rows, grouping, measures) identity. The rows are TanStack's
// memoised row model, the measures are built once from the features' configuration, and the grouping is compared by
// value; so focus, hover, selection, expand and collapse never recompute an aggregate. Expanding only lists the lines
// again.

import {
  GridDecimal,
  gridWarning,
  groupDisplayLines,
  groupExpansionPredicate,
  groupRows,
  type GridMeasure,
  type GridWarnings,
  type GroupDisplayLine,
  type GroupHavingFilter,
  type GroupingResult,
  type GroupLevel,
  type GroupMeasureSpec,
  type GroupSort,
  type NumericCellInput,
  type CellScalar,
} from "@repo/ui-kit-logic";
import type { Column, ReactTable, Row, RowData } from "@tanstack/react-table";
import * as React from "react";

import type { GridFeatureConfig, GridTableFeatures } from "../../grid-feature";
import type { AnalyticsMeasure } from "../aggregation/aggregation";
import {
  GroupFiltersStateSchema,
  GroupingStateSchema,
  type DataTableAnalyticsState,
  type GroupFilterState,
  type GroupingLevelState,
  type GroupLevelSort,
} from "./analytics-state";
import { numericInput, readCell } from "./cell-values";

/** A TanStack row of the grid. */
export type GridRow<TData extends RowData> = Row<GridTableFeatures, TData>;

/** One grouping level the table applies: its column and that column's name. */
export interface AppliedGroupLevel {
  readonly columnId: string;
  readonly label: string;
}

/** A measure the table applies, with its column's name. */
export interface AppliedMeasure extends AnalyticsMeasure {
  readonly label: string;
}

/** What a grouped table draws. */
export interface GroupedModel<TData extends RowData> {
  readonly levels: readonly AppliedGroupLevel[];
  readonly measures: readonly AppliedMeasure[];
  /** The group tree and the grand total. With no level, there are no groups, only the total. */
  readonly result: GroupingResult<GridRow<TData>>;
  /** The lines to draw, in order. With no level, one per row. */
  readonly lines: readonly GroupDisplayLine<GridRow<TData>>[];
}

/** What the model needs to know. */
export interface GroupedModelInput<TData extends RowData> {
  readonly table: ReactTable<GridTableFeatures, TData>;
  readonly config: Partial<GridFeatureConfig>;
  readonly state: DataTableAnalyticsState;
  /** Whether an open group ends with a subtotal line. */
  readonly subtotalRows: boolean;
  readonly warnings: GridWarnings;
  /** Whether a server groups the rows, so none are grouped here: the levels and measures are still resolved. */
  readonly onServer?: boolean;
}

/** A column's name: its `meta.label`, its header when that is text, or its id. */
export function columnLabel<TData extends RowData>(column: Column<GridTableFeatures, TData>): string {
  const header = column.columnDef.header;
  return column.columnDef.meta?.label ?? (String(header) === header ? header : column.id);
}

/** The domain's sort of a level's sort. */
function groupSortOf(sort: GroupLevelSort | undefined): GroupSort {
  if (sort === undefined) {
    return { by: "key" };
  }
  return sort.by === "key"
    ? { by: "key", direction: sort.direction }
    : { by: "aggregate", measure: sort.column, aggregator: sort.aggregator, direction: sort.direction };
}

/** The domain's measure of an applied measure, reading the row's cells by column id. */
export function domainMeasure<TData extends RowData>(measure: AnalyticsMeasure): GridMeasure<GridRow<TData>> {
  const read = (row: GridRow<TData>): NumericCellInput => numericInput(readCell(row, measure.columnId));
  const weightColumnId = measure.weightColumnId;
  const weight =
    weightColumnId === null ? undefined : (row: GridRow<TData>): NumericCellInput => numericInput(readCell(row, weightColumnId));
  switch (measure.source.kind) {
    case "decimal":
      return { id: measure.columnId, kind: "decimal", read, weight };
    case "money":
      return { id: measure.columnId, kind: "money", unit: measure.source.unit, read, weight };
    case "category":
      return {
        id: measure.columnId,
        kind: "category",
        read: (row: GridRow<TData>): CellScalar => readCell(row, measure.columnId),
      };
  }
}

/** The group filters as the domain's `having`, the ones whose value is not a number left out with a warning. */
function havingOf(filters: readonly GroupFilterState[], warnings: GridWarnings): GroupHavingFilter[] {
  return filters.flatMap((filter: GroupFilterState): GroupHavingFilter[] => {
    const value = GridDecimal.parse(filter.value);
    if (!value.ok) {
      warnings.warn(
        gridWarning(
          "invalid-option",
          "grouping",
          `The group filter "${filter.id}" compares with "${filter.value}", which is not a number; it is ignored.`,
        ),
      );
      return [];
    }
    return [
      {
        depth: filter.depth,
        measure: filter.column,
        aggregator: filter.aggregator,
        operator: filter.operator,
        value: value.value,
      },
    ];
  });
}

/** The levels the table can apply: known columns the grouping feature allows, each once. */
function applicableLevels<TData extends RowData>(
  columns: readonly Column<GridTableFeatures, TData>[],
  allowed: readonly string[] | null,
  grouping: readonly GroupingLevelState[],
  warnings: GridWarnings,
): { readonly state: GroupingLevelState; readonly applied: AppliedGroupLevel }[] {
  const seen = new Set<string>();
  return grouping.flatMap((level: GroupingLevelState) => {
    const column = columns.find((candidate: Column<GridTableFeatures, TData>): boolean => candidate.id === level.column);
    const twice = seen.has(level.column);
    if (column === undefined || twice || (allowed !== null && !allowed.includes(level.column))) {
      warnings.warn(
        gridWarning(
          "invalid-option",
          "grouping",
          `The rows cannot be grouped by "${level.column}" ${twice ? "twice" : "(no such groupable column)"}; that level is ignored.`,
        ),
      );
      return [];
    }
    seen.add(level.column);
    return [{ state: level, applied: { columnId: level.column, label: columnLabel(column) } }];
  });
}

/** The group tree and the lines of a grouped DataTable, memoised so unrelated changes never recompute aggregates. */
export function useGroupedModel<TData extends RowData>(input: GroupedModelInput<TData>): GroupedModel<TData> {
  const { table, config, state, subtotalRows, warnings } = input;
  // Before any page: groups, subtotals and the grand total cover every row the filters keep, not one page of them. A
  // server groups its own records, so the rows it sent are not grouped a second time here.
  const [noRows] = React.useState<readonly GridRow<TData>[]>([]);
  const rows = input.onServer === true ? noRows : table.getPrePaginatedRowModel().rows;
  const allowed = config.grouping?.columns ?? null;
  const groupingOn = config.grouping !== undefined;

  // Compared by value: a consumer that passes a new array of the same levels keeps the same tree.
  const levelsKey = JSON.stringify(groupingOn ? state.grouping : []);
  const filtersKey = JSON.stringify(groupingOn ? state.groupFilters : []);

  // The measures in the table, built once: the configuration is read once, as the features are.
  const [measures] = React.useState((): AppliedMeasure[] =>
    (config.aggregation?.measures ?? []).flatMap((measure: AnalyticsMeasure): AppliedMeasure[] => {
      const column = table.getColumn(measure.columnId);
      if (column === undefined) {
        warnings.warn(
          gridWarning("invalid-option", "aggregation", `There is no column "${measure.columnId}" to aggregate; it is left out.`),
        );
        return [];
      }
      return [{ ...measure, label: columnLabel(column) }];
    }),
  );
  const [specs] = React.useState((): GroupMeasureSpec<GridRow<TData>>[] =>
    measures.map((measure: AppliedMeasure) => ({
      measure: domainMeasure<TData>(measure),
      aggregations: measure.aggregations.map((aggregation) => aggregation.request),
    })),
  );

  // The table object is new on every render; its leaf columns change only with the column definitions.
  const columns = table.getAllLeafColumns();
  const computed = React.useMemo(() => {
    const applicable = applicableLevels(columns, allowed, GroupingStateSchema.parse(JSON.parse(levelsKey)), warnings);
    const levels = applicable.map(({ state: level }): GroupLevel<GridRow<TData>> => ({
      field: level.column,
      key: (row: GridRow<TData>): CellScalar => readCell(row, level.column),
      sort: groupSortOf(level.sort),
    }));
    const result = groupRows(rows, {
      levels,
      measures: specs,
      having: havingOf(GroupFiltersStateSchema.parse(JSON.parse(filtersKey)), warnings),
      registry: config.aggregation?.registry,
    });
    for (const warning of result.warnings) warnings.warn(gridWarning("invalid-option", "grouping", warning.message));
    return { result, levels: applicable.map(({ applied }) => applied) };
  }, [rows, levelsKey, filtersKey, specs, columns, allowed, warnings, config.aggregation?.registry]);

  const expansion = state.groupExpansion;
  const lines = React.useMemo(
    (): GroupDisplayLine<GridRow<TData>>[] =>
      computed.levels.length === 0
        ? rows.map((row: GridRow<TData>, index: number): GroupDisplayLine<GridRow<TData>> => ({
            kind: "row",
            row,
            rowIndex: index,
            depth: 0,
            groupId: "",
          }))
        : groupDisplayLines(computed.result.groups, groupExpansionPredicate(expansion), {
            subtotals: subtotalRows,
            levels: computed.levels.length,
          }),
    [computed, rows, expansion, subtotalRows],
  );

  return { levels: computed.levels, measures, result: computed.result, lines };
}
