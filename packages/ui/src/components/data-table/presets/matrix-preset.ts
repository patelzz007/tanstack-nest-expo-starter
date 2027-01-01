// The matrix preset (PRESETS.md, plan 11.1): day, lane or category matrices — a schedule of crews by day, capacity by
// week, lanes by service — whose first columns name the row and whose many repeated columns scroll beside them. It
// pins, windows the columns as well as the rows, and makes the table a grid, so one cell at a time is the tab stop
// (PRESETS.md's "cellSelection (single)"). A detail panel opens under a row when given.
//
// PRESETS.md's row also names `conditionalFormatting`, which draws the analytics view, where pinning, windowing and
// panels do not reach yet; a matrix flags its cells through its renderers' tones instead.

import { columnPinning, type ColumnPinningOptions } from "@repo/ui/internal/data-grid/features/column-pinning/column-pinning";
import { detailPanel, type DetailPanelOptions } from "@repo/ui/internal/data-grid/features/detail-panel/detail-panel";
import {
  keyboardNavigation,
  type KeyboardNavigationOptions,
} from "@repo/ui/internal/data-grid/features/keyboard-navigation/keyboard-navigation";
import { virtualization, type VirtualizationOptions } from "@repo/ui/internal/data-grid/features/virtualization/virtualization";

import type { DataTableFeature } from "../data-table";

/** The options of {@link matrixPreset}. A feature on by default takes its options or `false`; a panel is on when given. */
export interface MatrixPresetOptions {
  readonly columnPinning?: ColumnPinningOptions | false;
  /** The windows; rows and columns both by default. */
  readonly virtualization?: VirtualizationOptions | false;
  readonly keyboardNavigation?: KeyboardNavigationOptions | false;
  /** A panel under a row; off unless given. */
  readonly detailPanel?: DetailPanelOptions;
}

/** Pinned columns, rows and columns windowed, the grid's keys and, when given, a detail panel. */
export function matrixPreset(options: MatrixPresetOptions = {}): DataTableFeature[] {
  const windows = options.virtualization;
  const keys = options.keyboardNavigation;
  const pins = options.columnPinning;
  return [
    ...(options.detailPanel === undefined ? [] : [detailPanel(options.detailPanel)]),
    ...(pins === false ? [] : [columnPinning(pins)]),
    ...(windows === false ? [] : [virtualization({ columns: true, ...windows })]),
    ...(keys === false ? [] : [keyboardNavigation(keys)]),
  ];
}
