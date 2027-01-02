// The pivot's read model (#51): a cross-tab of row groups by column groups, with any number of values, several
// aggregations per value, row, column and grand totals, collapsed groups and a column limit. The server works every
// cell out (`server-pivot.ts` asks it and reads its answers into this model); nothing is pivoted in the browser.
// Nothing is ever dropped silently: records hidden by a value filter, or in columns past the limit, are counted, and
// the records of the columns past the limit are aggregated, per row, in an explicit overflow cell.

import type { AggregateValue } from "../aggregation/aggregate-value";
import type { GroupKey } from "../grouping/group-key";
import type { PivotConfig } from "./pivot-config";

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
