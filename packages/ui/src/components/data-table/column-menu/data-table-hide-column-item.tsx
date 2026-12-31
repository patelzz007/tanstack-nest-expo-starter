"use client";
"use no memo";
// The React Compiler leaves this module alone (ADR-0037): TanStack's table changes in place, so a memoised read of it
// would go stale.

// "Hide column" in a column's header menu (spec §5.4). The column's header goes away with it, menu button included, so
// focus moves to the toolbar's Columns menu button, where the column can be shown again, and the announcement says so.
// The last visible column cannot be hidden: the item is disabled with the reason.

import { DropdownMenuItem } from "@repo/ui/components/dropdown-menu";
import { columnsMenuTriggerId, isLastVisibleColumn } from "@repo/ui/internal/data-grid/features/column-visibility/column-list";
import type { ColumnVisibilityLabels } from "@repo/ui/internal/data-grid/features/column-visibility/column-visibility-labels";
import { gridColumnLabel } from "@repo/ui/internal/data-grid/grid-columns";
import type { GridView } from "@repo/ui/internal/data-grid/grid-runtime";
import type { GridTableFeatures } from "@repo/ui/internal/data-grid/grid-types";
import type { Column, RowData } from "@tanstack/react-table";
import { EyeOffIcon } from "lucide-react";
import type * as React from "react";

/** The props of `DataTableHideColumnItem`. */
export interface DataTableHideColumnItemProps<TData extends RowData> {
  readonly column: Column<GridTableFeatures, TData>;
  readonly view: GridView<TData>;
  readonly labels: ColumnVisibilityLabels;
}

/** Hides its column, moving focus to where it can be shown again. */
export function DataTableHideColumnItem<TData extends RowData>({
  column,
  view,
  labels,
}: DataTableHideColumnItemProps<TData>): React.JSX.Element {
  const { table, runtime } = view;
  const last = isLastVisibleColumn(table, column);

  /** Hides the column, says how to bring it back, and puts focus there once the menu has closed. */
  const hide = (): void => {
    column.toggleVisibility(false);
    runtime.announce(labels.hidden(gridColumnLabel(column)));
    // The menu closes and its button leaves with the header, so focus would fall to the page.
    setTimeout((): void => document.getElementById(columnsMenuTriggerId(runtime.id))?.focus(), 0);
  };

  return (
    <DropdownMenuItem disabled={last} onClick={hide}>
      <EyeOffIcon aria-hidden />
      {labels.hide}
      {last ? <span className="sr-only">{`, ${labels.lastVisible}`}</span> : null}
    </DropdownMenuItem>
  );
}
