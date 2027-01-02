"use client";
"use no memo";
// The React Compiler leaves this module alone (ADR-0037): TanStack's table changes in place, so a memoised read of it
// would go stale.

// The column-sizing commands in a header's menu (spec §5.4), under a heading that says the width now. For this
// column: fit it to its content, set an exact width (a field that opens beside the header, the single-pointer
// alternative to dragging, WCAG 2.5.7), and reset it to its default width. For every column: fit them all, and reset
// them all, the way back from any width change. The menu closes and focus returns to its trigger, so each change is
// announced.

import { DropdownMenuItem, DropdownMenuLabel, DropdownMenuSeparator } from "@repo/ui/components/dropdown-menu";
import {
  autoSizeGridColumns,
  fitAllGridColumns,
  type GridColumnBounds,
  gridResetWidth,
  gridTableElementOf,
  resetAllGridColumnWidths,
} from "@repo/ui/internal/data-grid/features/column-sizing/column-sizing-actions";
import type { ColumnSizingLabels } from "@repo/ui/internal/data-grid/features/column-sizing/column-sizing-labels";
import type { GridWidthEditorStore } from "@repo/ui/internal/data-grid/features/column-sizing/column-width-editor";
import { gridColumnLabel } from "@repo/ui/internal/data-grid/grid-columns";
import type { GridView } from "@repo/ui/internal/data-grid/grid-runtime";
import type { GridTableFeatures } from "@repo/ui/internal/data-grid/grid-types";
import type { Header, RowData } from "@tanstack/react-table";
import { ChevronsLeftRightIcon, ListRestartIcon, MoveHorizontalIcon, RotateCcwIcon, RulerIcon } from "lucide-react";
import type * as React from "react";

/** The props of `DataTableColumnSizingItems`. */
export interface DataTableColumnSizingItemsProps<TData extends RowData> {
  readonly header: Header<GridTableFeatures, TData>;
  readonly view: GridView<TData>;
  readonly labels: ColumnSizingLabels;
  readonly bounds: GridColumnBounds;
  /** Where "Set width…" asks for the column's width field. */
  readonly widthEditor: GridWidthEditorStore;
}

/** A leaf column's sizing commands, and the commands on every column. */
export function DataTableColumnSizingItems<TData extends RowData>(
  props: DataTableColumnSizingItemsProps<TData>,
): React.JSX.Element {
  const { header, view, labels, bounds, widthEditor } = props;
  const { table, runtime } = view;
  const { column } = header;
  const label = gridColumnLabel(column);
  const resized = Object.hasOwn(runtime.state.columnSizing, column.id);
  const anyResized = Object.keys(runtime.state.columnSizing).length > 0;

  const onAutoSize = (event: React.MouseEvent<HTMLElement>): void => {
    const element = gridTableElementOf(event.currentTarget.ownerDocument, runtime.id, table);
    const width = autoSizeGridColumns(element, [column], bounds).get(column.id);
    if (width !== undefined) runtime.announce(labels.resized(label, Math.round(width)));
  };
  const onAutoSizeAll = (event: React.MouseEvent<HTMLElement>): void => {
    const widths = fitAllGridColumns(event.currentTarget.ownerDocument, runtime.id, table, bounds);
    if (widths.size > 0) runtime.announce(labels.autoSizedAll(widths.size));
  };
  const onReset = (): void => {
    column.resetSize();
    runtime.announce(labels.wasReset(label, Math.round(gridResetWidth(column, bounds))));
  };
  const onResetAll = (): void => {
    resetAllGridColumnWidths(table);
    runtime.announce(labels.allReset);
  };

  return (
    <>
      <DropdownMenuLabel className="tabular-nums">{labels.heading(Math.round(header.getSize()))}</DropdownMenuLabel>
      <DropdownMenuItem onClick={onAutoSize}>
        <ChevronsLeftRightIcon aria-hidden />
        {labels.autoSize}
      </DropdownMenuItem>
      <DropdownMenuItem onClick={(): void => widthEditor.open(runtime.id, column.id)}>
        <RulerIcon aria-hidden />
        {labels.setWidth}
      </DropdownMenuItem>
      <DropdownMenuItem disabled={!resized} onClick={onReset}>
        <RotateCcwIcon aria-hidden />
        {labels.reset}
      </DropdownMenuItem>
      <DropdownMenuSeparator />
      <DropdownMenuItem onClick={onAutoSizeAll}>
        <MoveHorizontalIcon aria-hidden />
        {labels.autoSizeAll}
      </DropdownMenuItem>
      <DropdownMenuItem disabled={!anyResized} onClick={onResetAll}>
        <ListRestartIcon aria-hidden />
        {labels.resetAll}
      </DropdownMenuItem>
    </>
  );
}
