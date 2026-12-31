"use client";
"use no memo";
// The React Compiler leaves this module alone (ADR-0037): TanStack's table changes in place, so a memoised read of it
// would go stale.

// "Select all on this page" and "select all N matching" are two different selections (spec §5.8, answer 56). Once the
// page is fully ticked and more rows match (the total is larger than the page, or a server does not count), this
// banner offers every matching row; once they are selected, it says so and offers to clear. The one button keeps its
// place between the two states, so focus stays on it.

import { Button } from "@repo/ui/components/button";
import type { RowSelectionLabels } from "@repo/ui/internal/data-grid/features/row-selection/row-selection-labels";
import type { GridView } from "@repo/ui/internal/data-grid/grid-runtime";
import type { GridTableFeatures } from "@repo/ui/internal/data-grid/grid-types";
import type { Row, RowData } from "@tanstack/react-table";
import * as React from "react";

import { focusSelectionStart } from "./focus-selection";

/** The props of `DataTableSelectionBanner`. */
export interface DataTableSelectionBannerProps<TData extends RowData> {
  readonly view: GridView<TData>;
  readonly labels: RowSelectionLabels;
}

/** Offers every matching row once the page is selected, and clearing once they are. */
export function DataTableSelectionBanner<TData extends RowData>({
  view,
  labels,
}: DataTableSelectionBannerProps<TData>): React.JSX.Element | null {
  const { table, runtime } = view;
  const { selection, data } = runtime;
  const { rowSelection } = runtime.state;
  const self = React.useRef<HTMLDivElement>(null);
  const page = table.getRowModel().rows;
  const total = data.total;
  const moreMatch = total === null ? data.server : total > page.length;
  const allMatching = rowSelection.kind === "all-matching";
  if (!allMatching && !(moreMatch && table.getIsAllPageRowsSelected())) return null;

  const ticked = page.filter((row: Row<GridTableFeatures, TData>): boolean => selection.isSelected(rowSelection, row.id)).length;
  const message =
    rowSelection.kind === "all-matching"
      ? labels.allMatchingSelected(selection.count(rowSelection), rowSelection.excluded.size)
      : labels.pageSelected(ticked);

  /** Selects every matching row, or clears the selection when they already are. */
  const onClick = (): void => {
    if (allMatching) {
      runtime.update("rowSelection", selection.clear(), "user");
      runtime.announce(labels.cleared);
      focusSelectionStart(self.current);
      return;
    }
    const next = selection.selectAllMatching(rowSelection, { queryKey: runtime.queryKey, total, loadedRowCount: page.length });
    runtime.update("rowSelection", next, "user");
    runtime.announce(labels.selectedCount(selection.count(next)));
  };

  return (
    <div
      ref={self}
      data-slot="data-table-selection-banner"
      className="flex flex-wrap items-center justify-center gap-x-2 gap-y-1 rounded-md bg-muted px-3 py-2 text-center text-sm"
    >
      <span>{message}</span>
      <Button variant="link" size="xs" className="h-auto px-1 text-sm" onClick={onClick}>
        {allMatching ? labels.clearSelection : labels.selectAllMatching(total)}
      </Button>
    </div>
  );
}
