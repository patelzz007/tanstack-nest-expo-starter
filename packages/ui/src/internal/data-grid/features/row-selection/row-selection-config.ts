// What the row-selection feature tells its parts and the rest of the grid. Kept apart from the feature function, so
// the selection components and the feature import it without importing each other.

import type { Row, RowData } from "@tanstack/react-table";

import type { GridTableFeatures } from "../../grid-types";
import type { RowSelectionLabels } from "./row-selection-labels";

/** A yes-or-no question about a row, for any row type: `row.id`, `row.getValue("status")` and the like. */
export type GridRowPredicate = <TData extends RowData>(row: Row<GridTableFeatures, TData>) => boolean;

/** A row's name in words, for accessible names and announcements, such as `(row) => row.getValue<string>("name")`. */
export type GridRowLabel = <TData extends RowData>(row: Row<GridTableFeatures, TData>) => string;

/** One row at a time, or several. */
export type RowSelectionMode = "single" | "multiple";

/** What the row-selection feature tells the rest of the grid. */
export interface RowSelectionConfig {
  readonly mode: RowSelectionMode;
  readonly rowLabel: GridRowLabel;
  readonly labels: RowSelectionLabels;
}

/** A row's id as its label, when the grid is given no other. */
export function rowIdLabel<TData extends RowData>(row: Row<GridTableFeatures, TData>): string {
  return row.id;
}
