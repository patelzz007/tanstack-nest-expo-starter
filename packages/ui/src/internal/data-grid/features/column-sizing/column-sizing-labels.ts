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
  /** The heading of the column menu's width commands, with the width now, such as "Width: 184 px". */
  readonly heading: (pixels: number) => string;
  /** Fits the column to its content. */
  readonly autoSize: string;
  /** Fits every visible column to its content. */
  readonly autoSizeAll: string;
  /** Opens the field that sets an exact width. */
  readonly setWidth: string;
  /** The width field's heading, such as "Width of Name". */
  readonly setWidthTitle: (column: string) => string;
  /** The width field's bounds, such as "Between 60 and 1,000 pixels". */
  readonly setWidthHint: (min: number, max: number) => string;
  /** The width field's label. */
  readonly widthField: string;
  readonly apply: string;
  readonly cancel: string;
  readonly reset: string;
  readonly resetAll: string;
  /** The announcement after a column changed width from its menu. */
  readonly resized: (column: string, pixels: number) => string;
  /** The announcement after every column was auto-sized. */
  readonly autoSizedAll: (count: number) => string;
  /** The announcement after a column went back to its default width. */
  readonly wasReset: (column: string, pixels: number) => string;
  /** The announcement after every column went back to its default width. */
  readonly allReset: string;
}

/** The English copy. */
export const DEFAULT_COLUMN_SIZING_LABELS: ColumnSizingLabels = {
  resizeHandle: (column: string): string => `Resize ${column}`,
  width: (pixels: number): string => `${String(pixels)} pixels`,
  readout: (pixels: number): string => `${String(pixels)} px`,
  heading: (pixels: number): string => `Width: ${String(pixels)} px`,
  autoSize: "Fit to content",
  autoSizeAll: "Fit all columns",
  setWidth: "Set width…",
  setWidthTitle: (column: string): string => `Width of ${column}`,
  setWidthHint: (min: number, max: number): string => `Between ${formatRowCount(min)} and ${formatRowCount(max)} pixels`,
  widthField: "Width in pixels",
  apply: "Apply",
  cancel: "Cancel",
  reset: "Reset width",
  resetAll: "Reset all widths",
  resized: (column: string, pixels: number): string => `${column} is ${String(pixels)} pixels wide`,
  autoSizedAll: (count: number): string =>
    `${formatRowCount(count)} ${count === 1 ? "column" : "columns"} fitted to their content`,
  wasReset: (column: string, pixels: number): string => `${column} is back to its default width, ${String(pixels)} pixels`,
  allReset: "Every column is back to its default width",
};
