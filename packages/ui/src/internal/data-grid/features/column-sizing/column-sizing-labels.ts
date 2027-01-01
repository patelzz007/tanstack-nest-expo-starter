// The column-sizing feature's copy, in English by default; a grid passes its own through `columnSizing({ labels })`.

import { formatRowCount } from "../row-selection/row-selection-labels";

/** The copy of the column-sizing feature. */
export interface ColumnSizingLabels {
  /** The resize handle's accessible name, such as "Resize Name". */
  readonly resizeHandle: (column: string) => string;
  /** What a screen reader hears for the handle's value. */
  readonly width: (pixels: number) => string;
  /** The short width beside the edge while a drag lasts, such as "184 px". */
  readonly readout: (pixels: number) => string;
  readonly autoSize: string;
  readonly autoSizeAll: string;
  readonly widen: string;
  readonly narrow: string;
  readonly reset: string;
  /** The announcement after a column changed width from its menu. */
  readonly resized: (column: string, pixels: number) => string;
  /** The announcement after every column was auto-sized. */
  readonly autoSizedAll: (count: number) => string;
  /** The announcement after a column went back to its default width. */
  readonly wasReset: (column: string, pixels: number) => string;
}

/** The English copy. */
export const DEFAULT_COLUMN_SIZING_LABELS: ColumnSizingLabels = {
  resizeHandle: (column: string): string => `Resize ${column}`,
  width: (pixels: number): string => `${String(pixels)} pixels`,
  readout: (pixels: number): string => `${String(pixels)} px`,
  autoSize: "Auto-size column",
  autoSizeAll: "Auto-size all columns",
  widen: "Widen column",
  narrow: "Narrow column",
  reset: "Reset width",
  resized: (column: string, pixels: number): string => `${column} is ${String(pixels)} pixels wide`,
  autoSizedAll: (count: number): string => `${formatRowCount(count)} ${count === 1 ? "column" : "columns"} auto-sized`,
  wasReset: (column: string, pixels: number): string => `${column} is back to its default width, ${String(pixels)} pixels`,
};
