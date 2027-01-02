"use client";
"use no memo";
// The React Compiler leaves this module alone (ADR-0037): TanStack's table changes in place, so a memoised read of it
// would go stale.

// "Move left" and "Move right" in a column's header menu (spec §5.4). The column swaps places with the next visible
// column that way, within its pinned block; only the moves that can happen are listed. Left and right are the screen's,
// so a right-to-left table moves a column towards its start with "Move right". The menu gives focus back to the
// column's menu button, which moves with the column, and the new place is announced.

import { DropdownMenuItem } from "@repo/ui/components/dropdown-menu";
import {
  applyBlockOrder,
  blockOf,
  gridDirection,
  visibleBlockIds,
} from "@repo/ui/internal/data-grid/features/column-ordering/column-blocks";
import { moveBy } from "@repo/ui/internal/data-grid/features/column-ordering/column-order";
import type { ColumnOrderingLabels } from "@repo/ui/internal/data-grid/features/column-ordering/column-ordering-labels";
import { gridColumnLabel } from "@repo/ui/internal/data-grid/grid-columns";
import type { GridView } from "@repo/ui/internal/data-grid/grid-runtime";
import type { GridTableFeatures } from "@repo/ui/internal/data-grid/grid-types";
import type { Column, RowData } from "@tanstack/react-table";
import { ArrowLeftIcon, ArrowRightIcon } from "lucide-react";
import type * as React from "react";

/** The props of `DataTableMoveColumnItems`. */
export interface DataTableMoveColumnItemsProps<TData extends RowData> {
  readonly column: Column<GridTableFeatures, TData>;
  readonly view: GridView<TData>;
  readonly labels: ColumnOrderingLabels;
  /** The reading direction; the grid's surroundings say when it is not given. */
  readonly direction: "ltr" | "rtl" | undefined;
}

/** Whether the column has a visible neighbour in its block to swap with. */
export function canMoveColumn<TData extends RowData>(view: GridView<TData>, column: Column<GridTableFeatures, TData>): boolean {
  const ids = visibleBlockIds(view, blockOf(column));
  return ids.length > 1 && ids.includes(column.id);
}

/** A column's header-menu moves. */
export function DataTableMoveColumnItems<TData extends RowData>(props: DataTableMoveColumnItemsProps<TData>): React.JSX.Element {
  const { column, view, labels } = props;
  const block = blockOf(column);
  const ids = visibleBlockIds(view, block);
  const at = ids.indexOf(column.id);
  const rtl = (props.direction ?? gridDirection(view.runtime.id)) === "rtl";

  /** Moves the column one visible place towards the block's start (-1) or end (1), and says where it went. */
  const move = (step: number): void => {
    applyBlockOrder(view, block, moveBy(ids, column.id, step));
    view.runtime.announce(labels.moved(gridColumnLabel(column), at + step + 1, ids.length));
  };

  // On screen, the start is on the left in a left-to-right table and on the right otherwise.
  const leftStep = rtl ? 1 : -1;
  return (
    <>
      {at + leftStep < 0 || at + leftStep >= ids.length ? null : (
        <DropdownMenuItem onClick={(): void => move(leftStep)}>
          <ArrowLeftIcon aria-hidden />
          {labels.moveLeft}
        </DropdownMenuItem>
      )}
      {at - leftStep < 0 || at - leftStep >= ids.length ? null : (
        <DropdownMenuItem onClick={(): void => move(-leftStep)}>
          <ArrowRightIcon aria-hidden />
          {labels.moveRight}
        </DropdownMenuItem>
      )}
    </>
  );
}
