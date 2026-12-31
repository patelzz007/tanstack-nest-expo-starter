"use client";
"use no memo";
// The React Compiler leaves this module alone (ADR-0037): TanStack's table changes in place, so a memoised read of it
// would go stale.

// The column-sizing commands in a header's menu (spec §5.4): fit this column or every column to its content, widen or
// narrow it by a step (the single-pointer alternative to dragging, WCAG 2.5.7), and reset it to its default width,
// the way back from any of them. The menu closes and focus returns to its trigger, so each change is announced.

import { DropdownMenuItem } from "@repo/ui/components/dropdown-menu";
import {
  autoSizeGridColumns,
  type GridColumnBounds,
  gridResetWidth,
  gridTableElementOf,
  resizeGridHeader,
} from "@repo/ui/internal/data-grid/features/column-sizing/column-sizing-actions";
import type { ColumnSizingLabels } from "@repo/ui/internal/data-grid/features/column-sizing/column-sizing-labels";
import type { GridResizeSteps } from "@repo/ui/internal/data-grid/features/column-sizing/column-sizing-math";
import { gridColumnLabel, gridVisibleLeafColumns } from "@repo/ui/internal/data-grid/grid-columns";
import type { GridView } from "@repo/ui/internal/data-grid/grid-runtime";
import type { GridTableFeatures } from "@repo/ui/internal/data-grid/grid-types";
import type { Header, RowData } from "@tanstack/react-table";
import { ChevronsLeftRightIcon, FoldHorizontalIcon, MoveHorizontalIcon, RotateCcwIcon, UnfoldHorizontalIcon } from "lucide-react";
import type * as React from "react";

/** The props of `DataTableColumnSizingItems`. */
export interface DataTableColumnSizingItemsProps<TData extends RowData> {
  readonly header: Header<GridTableFeatures, TData>;
  readonly view: GridView<TData>;
  readonly labels: ColumnSizingLabels;
  readonly bounds: GridColumnBounds;
  readonly steps: GridResizeSteps;
}

/** A leaf column's sizing commands. */
export function DataTableColumnSizingItems<TData extends RowData>(
  props: DataTableColumnSizingItemsProps<TData>,
): React.JSX.Element {
  const { header, view, labels, bounds, steps } = props;
  const { table, runtime } = view;
  const { column } = header;
  const label = gridColumnLabel(column);
  const resized = Object.hasOwn(runtime.state.columnSizing, column.id);

  /** The grid's table, found from the menu item, which is rendered in a portal. */
  const tableOf = (event: React.MouseEvent<HTMLElement>): HTMLTableElement | null =>
    gridTableElementOf(event.currentTarget.ownerDocument, runtime.id, table);

  const onAutoSize = (event: React.MouseEvent<HTMLElement>): void => {
    const width = autoSizeGridColumns(tableOf(event), [column], bounds).get(column.id);
    if (width !== undefined) runtime.announce(labels.resized(label, Math.round(width)));
  };
  const onAutoSizeAll = (event: React.MouseEvent<HTMLElement>): void => {
    const widths = autoSizeGridColumns(tableOf(event), gridVisibleLeafColumns(table), bounds);
    if (widths.size > 0) runtime.announce(labels.autoSizedAll(widths.size));
  };
  const onStep = (delta: number): void => {
    runtime.announce(labels.resized(label, Math.round(resizeGridHeader(header, delta, bounds))));
  };
  const onReset = (): void => {
    column.resetSize();
    runtime.announce(labels.wasReset(label, Math.round(gridResetWidth(column, bounds))));
  };

  return (
    <>
      <DropdownMenuItem onClick={onAutoSize}>
        <ChevronsLeftRightIcon aria-hidden />
        {labels.autoSize}
      </DropdownMenuItem>
      <DropdownMenuItem onClick={onAutoSizeAll}>
        <MoveHorizontalIcon aria-hidden />
        {labels.autoSizeAll}
      </DropdownMenuItem>
      <DropdownMenuItem onClick={(): void => onStep(steps.largeStep)}>
        <UnfoldHorizontalIcon aria-hidden />
        {labels.widen}
      </DropdownMenuItem>
      <DropdownMenuItem onClick={(): void => onStep(-steps.largeStep)}>
        <FoldHorizontalIcon aria-hidden />
        {labels.narrow}
      </DropdownMenuItem>
      <DropdownMenuItem disabled={!resized} onClick={onReset}>
        <RotateCcwIcon aria-hidden />
        {labels.reset}
      </DropdownMenuItem>
    </>
  );
}
