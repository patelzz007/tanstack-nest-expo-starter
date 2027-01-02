"use client";
"use no memo";
// The React Compiler leaves this module alone (ADR-0037): TanStack's table changes in place, so a memoised read of it
// would go stale.

// A sortable column's header button (spec §5.4). A click sorts by this column alone; Shift-click, or Shift with Enter
// or Space, adds it to the sort or moves it along its cycle. The arrow shows the direction, the number the column's
// place among several, and each change is announced politely. One arrow turns between ascending and descending (a
// 200 ms rotation, still under reduced motion), and a sorted header's words take the full text colour.

import type { SortingLabels } from "@repo/ui/internal/data-grid/features/sorting/sorting-labels";
import { gridColumnLabel } from "@repo/ui/internal/data-grid/grid-columns";
import type { GridView } from "@repo/ui/internal/data-grid/grid-runtime";
import type { GridTableFeatures } from "@repo/ui/internal/data-grid/grid-types";
import type { Column, RowData } from "@tanstack/react-table";
import { cn } from "cn";
import { ArrowUpIcon, ChevronsUpDownIcon } from "lucide-react";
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
    <DataTableSortToggle
      sorted={sorted}
      labels={labels}
      onClick={onClick}
      priority={sorted !== false && sorting.length > 1 ? { place: priority, count: sorting.length } : null}
    >
      {children}
    </DataTableSortToggle>
  );
}

/** The props of {@link DataTableSortToggle}. */
export interface DataTableSortToggleProps {
  /** The direction it sorts in now, or `false` when it does not. */
  readonly sorted: false | "asc" | "desc";
  readonly labels: SortingLabels;
  readonly onClick: (event: React.MouseEvent<HTMLButtonElement>) => void;
  /** Its place among several sorts, when there are several. */
  readonly priority?: { readonly place: number; readonly count: number } | null;
  readonly children: React.ReactNode;
}

/** A sorting header's button as a person sees it: the words, the arrow and the place; what a press does is the caller's. */
export function DataTableSortToggle({
  sorted,
  labels,
  onClick,
  priority = null,
  children,
}: DataTableSortToggleProps): React.JSX.Element {
  return (
    <button
      type="button"
      onClick={onClick}
      data-slot="data-table-sort-button"
      data-sorted={sorted === false ? undefined : sorted}
      className={cn(
        "-mx-1 inline-flex min-w-0 items-center gap-1 rounded-sm px-1 py-0.5 text-start font-medium data-sorted:text-foreground motion-safe:transition-colors",
        "outline-none hover:bg-accent hover:text-accent-foreground focus-visible:ring-3 focus-visible:ring-ring/50 focus-visible:outline-hidden",
      )}
    >
      <span className="truncate">{children}</span>
      <span className="sr-only">{`, ${labels.sortHint}`}</span>
      {sorted === false ? (
        <ChevronsUpDownIcon aria-hidden className="size-3.5 shrink-0 text-muted-foreground/70" />
      ) : (
        <ArrowUpIcon
          aria-hidden
          data-slot="data-table-sort-arrow"
          className={cn(
            "size-3.5 shrink-0 motion-safe:transition-transform motion-safe:duration-200 motion-safe:ease-(--ease-emphasized-enter)",
            sorted === "desc" ? "rotate-180" : "",
          )}
        />
      )}
      {priority === null ? null : (
        <>
          <span
            aria-hidden
            data-slot="data-table-sort-priority"
            className="inline-flex h-4 min-w-4 shrink-0 items-center justify-center rounded-full bg-muted px-1 text-xs leading-none text-muted-foreground tabular-nums"
          >
            {priority.place}
          </span>
          <span className="sr-only">{`, ${labels.priority(priority.place, priority.count)}`}</span>
        </>
      )}
    </button>
  );
}
