"use client";

// The levels and measures a grouped DataTable applies (#51, round 2): the grouping state's levels that name a known,
// groupable column, and the aggregation feature's measures that name a column, each with its column's name. A server
// groups and aggregates the records (`use-analytics-data.ts` asks it); this only resolves what the view draws and
// warns once of what it leaves out. Nothing is grouped or aggregated in the browser.

import { gridWarning, type CellScalar, type GridMeasure, type GridWarnings, type NumericCellInput } from "@repo/ui-kit-logic";
import type { Column, ReactTable, Row, RowData } from "@tanstack/react-table";
import * as React from "react";

import type { GridFeatureConfig, GridTableFeatures } from "../../grid-feature";
import type { AnalyticsMeasure } from "../aggregation/aggregation";
import { GroupingStateSchema, type DataTableAnalyticsState, type GroupingLevelState } from "./analytics-state";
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

/** What a grouped table draws its groups with. */
export interface GroupedModel {
  readonly levels: readonly AppliedGroupLevel[];
  readonly measures: readonly AppliedMeasure[];
}

/** What the model needs to know. */
export interface GroupedModelInput<TData extends RowData> {
  readonly table: ReactTable<GridTableFeatures, TData>;
  readonly config: Partial<GridFeatureConfig>;
  readonly state: DataTableAnalyticsState;
  readonly warnings: GridWarnings;
}

/** A column's name: its `meta.label`, its header when that is text, or its id. */
export function columnLabel<TData extends RowData>(column: Column<GridTableFeatures, TData>): string {
  const header = column.columnDef.header;
  return column.columnDef.meta?.label ?? (String(header) === header ? header : column.id);
}

/** The domain's measure of an applied measure, reading the row's cells by column id: the pivot's, over rows in memory. */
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

/** The levels and measures of a grouped DataTable, resolved once per grouping, so unrelated changes keep them. */
export function useGroupedModel<TData extends RowData>(input: GroupedModelInput<TData>): GroupedModel {
  const { table, config, state, warnings } = input;
  const allowed = config.grouping?.columns ?? null;
  // Compared by value: a consumer that passes a new array of the same levels keeps the same levels.
  const levelsKey = JSON.stringify(config.grouping === undefined ? [] : state.grouping);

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

  // The table object is new on every render; its leaf columns change only with the column definitions.
  const columns = table.getAllLeafColumns();
  const levels = React.useMemo(
    (): AppliedGroupLevel[] =>
      applicableLevels(columns, allowed, GroupingStateSchema.parse(JSON.parse(levelsKey)), warnings).map(
        ({ applied }) => applied,
      ),
    [columns, levelsKey, allowed, warnings],
  );
  return { levels, measures };
}
