"use client";
"use no memo";
// The React Compiler leaves this module alone (ADR-0037): TanStack's table changes in place, so a memoised read of it
// would go stale.

// A row's pin menu (spec §5.8 "row pinning"): "Pin to top", "Pin to bottom" and "Unpin", whichever apply. Pinning moves
// the row to the table's top or bottom section (the renderer keeps those in view), so the menu's trigger moves with it:
// focus follows to the moved row's trigger, and the move is announced.

import { Button } from "@repo/ui/components/button";
import { DropdownMenu, DropdownMenuContent, DropdownMenuItem, DropdownMenuTrigger } from "@repo/ui/components/dropdown-menu";
import type {
  GridRowPinPosition,
  RowPinningLabels,
} from "@repo/ui/internal/data-grid/features/row-pinning/row-pinning-labels";
import { useGridRuntime } from "@repo/ui/internal/data-grid/grid-runtime";
import type { GridTableFeatures } from "@repo/ui/internal/data-grid/grid-types";
import type { Row, RowData } from "@tanstack/react-table";
import { cn } from "cn";
import { PinIcon, PinOffIcon } from "lucide-react";
import * as React from "react";

/** The props of `DataTableRowPinMenu`. */
export interface DataTableRowPinMenuProps<TData extends RowData> {
  readonly row: Row<GridTableFeatures, TData>;
  readonly labels: RowPinningLabels;
  /** The row's name. */
  readonly label: string;
}

/** The pin-menu trigger of the row `rowId` in `table`, once the row has moved. */
function triggerOf(table: Element | null | undefined, rowId: string): HTMLElement | undefined {
  return [...document.querySelectorAll<HTMLElement>('[data-slot="data-table-row-pin"]')].find(
    (trigger: HTMLElement): boolean => trigger.dataset.rowId === rowId && trigger.closest("table") === table,
  );
}

/** Pins its row to the top or the bottom, or unpins it. */
export function DataTableRowPinMenu<TData extends RowData>(props: DataTableRowPinMenuProps<TData>): React.JSX.Element {
  const { row, labels, label } = props;
  const runtime = useGridRuntime();
  const trigger = React.useRef<HTMLButtonElement>(null);
  const pinned = row.getIsPinned();

  /** Moves the row, says so, and puts focus on its trigger in its new place. */
  const pin = (position: GridRowPinPosition): void => {
    const table = trigger.current?.closest("table");
    row.pin(position);
    runtime.announce(labels.pinned(label, position));
    // The row is drawn again in another section; its new trigger exists after this render.
    setTimeout((): void => triggerOf(table, row.id)?.focus(), 0);
  };

  return (
    <DropdownMenu>
      <DropdownMenuTrigger
        ref={trigger}
        data-slot="data-table-row-pin"
        data-row-id={row.id}
        render={<Button variant="ghost" size="icon-xs" aria-label={labels.menu(label, pinned)} />}
      >
        <PinIcon aria-hidden className={cn(pinned === false ? "text-muted-foreground" : "fill-current")} />
      </DropdownMenuTrigger>
      <DropdownMenuContent align="end" className="w-44">
        {pinned === "top" ? null : <DropdownMenuItem onClick={(): void => pin("top")}>{labels.pinTop}</DropdownMenuItem>}
        {pinned === "bottom" ? null : (
          <DropdownMenuItem onClick={(): void => pin("bottom")}>{labels.pinBottom}</DropdownMenuItem>
        )}
        {pinned === false ? null : (
          <DropdownMenuItem onClick={(): void => pin(false)}>
            <PinOffIcon aria-hidden />
            {labels.unpin}
          </DropdownMenuItem>
        )}
      </DropdownMenuContent>
    </DropdownMenu>
  );
}
