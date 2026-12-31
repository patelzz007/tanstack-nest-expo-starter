"use client";
"use no memo";
// The React Compiler leaves this module alone (ADR-0037): TanStack's table changes in place, so a memoised read of it
// would go stale.

// The toolbar's Columns menu (spec §5.4 "column visibility", §5.12). Each data column is a checkbox item in display
// order, ticked when shown; the menu stays open, so several columns can be changed in one visit. A column that cannot
// be hidden is listed but disabled, and so is the last visible column, with the reason read out. "Show all" brings every
// hidden column back. Each change is announced, because the table changes outside the menu.

import { Button } from "@repo/ui/components/button";
import {
  DropdownMenu,
  DropdownMenuCheckboxItem,
  DropdownMenuContent,
  DropdownMenuGroup,
  DropdownMenuItem,
  DropdownMenuLabel,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from "@repo/ui/components/dropdown-menu";
import {
  columnsMenuTriggerId,
  isLastVisibleColumn,
  managedColumns,
} from "@repo/ui/internal/data-grid/features/column-visibility/column-list";
import type { ColumnVisibilityLabels } from "@repo/ui/internal/data-grid/features/column-visibility/column-visibility-labels";
import { gridColumnLabel } from "@repo/ui/internal/data-grid/grid-columns";
import type { GridView } from "@repo/ui/internal/data-grid/grid-runtime";
import type { GridTableFeatures } from "@repo/ui/internal/data-grid/grid-types";
import type { Column, RowData } from "@tanstack/react-table";
import { Columns3Icon } from "lucide-react";
import type * as React from "react";

/** The props of `DataTableColumnsMenu`. */
export interface DataTableColumnsMenuProps<TData extends RowData> {
  readonly view: GridView<TData>;
  readonly labels: ColumnVisibilityLabels;
}

/** A toolbar menu that shows and hides the table's columns. */
export function DataTableColumnsMenu<TData extends RowData>({
  view,
  labels,
}: DataTableColumnsMenuProps<TData>): React.JSX.Element {
  const { table, runtime } = view;
  const columns = managedColumns(table);
  const hintId = `${runtime.id}-columns-last`;
  const guarded = columns.some((column: Column<GridTableFeatures, TData>): boolean => isLastVisibleColumn(table, column));
  const allShown = columns.every(
    (column: Column<GridTableFeatures, TData>): boolean => column.getIsVisible() || !column.getCanHide(),
  );

  /** Shows or hides a column and says so. */
  const toggle = (column: Column<GridTableFeatures, TData>, visible: boolean): void => {
    column.toggleVisibility(visible);
    const label = gridColumnLabel(column);
    runtime.announce(visible ? labels.shown(label) : labels.hidden(label));
  };

  /** Shows every column that can be hidden. */
  const showAll = (): void => {
    table.toggleAllColumnsVisible(true);
    runtime.announce(labels.allShown);
  };

  return (
    <DropdownMenu>
      <DropdownMenuTrigger
        id={columnsMenuTriggerId(runtime.id)}
        data-slot="data-table-columns-menu"
        render={<Button variant="outline" size="sm" />}
      >
        <Columns3Icon aria-hidden />
        {labels.trigger}
      </DropdownMenuTrigger>
      <DropdownMenuContent align="end" className="w-56">
        <DropdownMenuGroup>
          <DropdownMenuLabel>{labels.heading}</DropdownMenuLabel>
          {columns.map((column: Column<GridTableFeatures, TData>): React.JSX.Element => {
            const last = isLastVisibleColumn(table, column);
            return (
              <DropdownMenuCheckboxItem
                key={column.id}
                checked={column.getIsVisible()}
                disabled={!column.getCanHide() || last}
                aria-describedby={last ? hintId : undefined}
                onCheckedChange={(checked: boolean): void => toggle(column, checked)}
              >
                <span className="truncate">{gridColumnLabel(column)}</span>
              </DropdownMenuCheckboxItem>
            );
          })}
        </DropdownMenuGroup>
        {guarded ? (
          <p id={hintId} className="px-2 py-1.5 text-xs text-muted-foreground">
            {labels.lastVisible}
          </p>
        ) : null}
        <DropdownMenuSeparator />
        <DropdownMenuItem disabled={allShown} onClick={showAll}>
          {labels.showAll}
        </DropdownMenuItem>
      </DropdownMenuContent>
    </DropdownMenu>
  );
}
