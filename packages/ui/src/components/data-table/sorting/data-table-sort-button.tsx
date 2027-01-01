"use client";
"use no memo";
// The React Compiler leaves this module alone (ADR-0037): TanStack's table changes in place, so a memoised read of it
// would go stale.

// A sortable column's header button (spec §5.4). A click sorts by this column alone; Shift-click, or Shift with Enter
// or Space, adds it to the sort or moves it along its cycle. The arrow shows the direction, the number the column's
// place among several, and each change is announced politely.

import type { SortingLabels } from "@repo/ui/internal/data-grid/features/sorting/sorting-labels";
import { gridColumnLabel } from "@repo/ui/internal/data-grid/grid-columns";
import type { GridView } from "@repo/ui/internal/data-grid/grid-runtime";
import type { GridTableFeatures } from "@repo/ui/internal/data-grid/grid-types";
import type { Column, RowData } from "@tanstack/react-table";
import { cn } from "cn";
import { ArrowDownIcon, ArrowUpIcon, ChevronsUpDownIcon } from "lucide-react";
import type * as React from "react";

/** The props of `DataTableSortButton`. */
export interface DataTableSortButtonProps<TData extends RowData> {
  readonly column: Column<GridTableFeatures, TData>;
  readonly view: GridView<TData>;
  readonly labels: SortingLabels;
  readonly children: React.ReactNode;
}

/** The column's place after a change, and how many columns are sorted then. */
function placeAfter(sorting: readonly { readonly id: string }[], columnId: string, multi: boolean): readonly [number, number] {
  if (!multi) return [1, 1];
  const at = sorting.findIndex((sort: { readonly id: string }): boolean => sort.id === columnId);
  return at === -1 ? [sorting.length + 1, sorting.length + 1] : [at + 1, sorting.length];
}

/** Sorts its column on click, by itself or, with Shift, among the others. */
export function DataTableSortButton<TData extends RowData>(props: DataTableSortButtonProps<TData>): React.JSX.Element {
  const { column, view, labels, children } = props;
  const { runtime } = view;
  const sorted = column.getIsSorted();
  const { sorting } = runtime.state;
  const priority = column.getSortIndex() + 1;
  const label = gridColumnLabel(column);

  /** Moves the column along its sort cycle and says what happened. */
  const onClick = (event: React.MouseEvent<HTMLButtonElement>): void => {
    const multi = event.shiftKey && column.getCanMultiSort();
    const next = column.getNextSortingOrder(multi);
    column.toggleSorting(undefined, multi);
    if (next === false) {
      runtime.announce(labels.cleared(label));
      return;
    }
    const [place, count] = placeAfter(sorting, column.id, multi);
    runtime.announce(labels.sorted(label, next, place, count));
  };

  return (
    <button
      type="button"
      onClick={onClick}
      data-slot="data-table-sort-button"
      data-sorted={sorted === false ? undefined : sorted}
      className={cn(
        "-mx-1 inline-flex min-w-0 items-center gap-1 rounded-sm px-1 py-0.5 text-start font-medium motion-safe:transition-colors",
        "outline-none hover:bg-accent hover:text-accent-foreground focus-visible:ring-3 focus-visible:ring-ring/50 focus-visible:outline-hidden",
      )}
    >
      <span className="truncate">{children}</span>
      <span className="sr-only">{`, ${labels.sortHint}`}</span>
      {sorted === "asc" ? (
        <ArrowUpIcon aria-hidden className="size-3.5 shrink-0" />
      ) : sorted === "desc" ? (
        <ArrowDownIcon aria-hidden className="size-3.5 shrink-0" />
      ) : (
        <ChevronsUpDownIcon aria-hidden className="size-3.5 shrink-0 text-muted-foreground/70" />
      )}
      {sorted !== false && sorting.length > 1 ? (
        <>
          <span
            aria-hidden
            data-slot="data-table-sort-priority"
            className="inline-flex h-4 min-w-4 shrink-0 items-center justify-center rounded-full bg-muted px-1 text-xs leading-none text-muted-foreground tabular-nums"
          >
            {priority}
          </span>
          <span className="sr-only">{`, ${labels.priority(priority, sorting.length)}`}</span>
        </>
      ) : null}
    </button>
  );
}
