"use client";
"use no memo";
// The React Compiler leaves this module alone (ADR-0037): TanStack's table changes in place, so a memoised read of it
// would go stale.

// The column-pinning commands in a header's menu (spec §5.4): pin the column (or a group's columns) to the start or the
// end, or unpin it, the way back. Only the commands that change something are listed. The column moves when it is
// pinned, so each change is announced.

import { DropdownMenuItem } from "@repo/ui/components/dropdown-menu";
import type { ColumnPinningLabels } from "@repo/ui/internal/data-grid/features/column-pinning/column-pinning-labels";
import { gridColumnLabel } from "@repo/ui/internal/data-grid/grid-columns";
import type { GridView } from "@repo/ui/internal/data-grid/grid-runtime";
import type { GridTableFeatures } from "@repo/ui/internal/data-grid/grid-types";
import type { Header, RowData } from "@tanstack/react-table";
import { PinIcon, PinOffIcon } from "lucide-react";
import type * as React from "react";

/** The props of `DataTableColumnPinningItems`. */
export interface DataTableColumnPinningItemsProps<TData extends RowData> {
  readonly header: Header<GridTableFeatures, TData>;
  readonly view: GridView<TData>;
  readonly labels: ColumnPinningLabels;
}

/** A column's pinning commands. */
export function DataTableColumnPinningItems<TData extends RowData>(
  props: DataTableColumnPinningItemsProps<TData>,
): React.JSX.Element {
  const { header, view, labels } = props;
  const { column } = header;
  const pinned = column.getIsPinned();
  const label = gridColumnLabel(column);

  /** Pins the column to `side`, or unpins it, and says so. */
  const pin = (side: "start" | "end" | false): void => {
    column.pin(side);
    view.runtime.announce(side === false ? labels.unpinned(label) : labels.pinned(label, side));
  };

  return (
    <>
      {pinned === "start" ? null : (
        <DropdownMenuItem onClick={(): void => pin("start")}>
          <PinIcon aria-hidden className="rtl:-scale-x-100" />
          {labels.pinStart}
        </DropdownMenuItem>
      )}
      {pinned === "end" ? null : (
        <DropdownMenuItem onClick={(): void => pin("end")}>
          <PinIcon aria-hidden className="ltr:-scale-x-100" />
          {labels.pinEnd}
        </DropdownMenuItem>
      )}
      {pinned === false ? null : (
        <DropdownMenuItem onClick={(): void => pin(false)}>
          <PinOffIcon aria-hidden />
          {labels.unpin}
        </DropdownMenuItem>
      )}
    </>
  );
}
